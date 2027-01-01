use std::os::fd::AsFd;
use std::time::Duration;

use rustix::event::{PollFd, PollFlags, Timespec, poll};
use storm_bar_shared::bar::{Bar, Effect, Target, View};
use storm_bar_shared::config::{EDGE_PX, PULSE_MS, TICK_MS};
use storm_bar_shared::gestures::{Direction, Point};
use storm_bar_shared::layout::Layout;
use storm_bar_shared::settings::Settings;
use storm_bar_shared::taps::Button;
use storm_bar_shared::windows::{Part, WindowId, Windows};
use tiny_skia::Pixmap;
use x11rb::connection::{Connection as _, RequestConnection as _, SequenceNumber};
use x11rb::protocol::Event;
use x11rb::protocol::xinput::{
    self, ButtonPressEvent, ConnectionExt as _, PointerEventFlags, TouchBeginEvent, XIEventMask,
};
use x11rb::protocol::xproto::{ConnectionExt as _, *};
use x11rb::wrapper::ConnectionExt as _;

use crate::draw::{self, Ground, HEADROOM_PX};
use crate::look::Look;
use crate::overlay::{Overlay, Place, introduce};
use crate::paint::{Canvas, Fonts};
use crate::settings::SettingsFile;
use crate::title_drag::TitleDrag;
use crate::vibration::Vibration;
use crate::wm::{Area, Wm};
use crate::x::{Clock, MASTERS, Result, X};

const MOUSE: u32 = 0;
const OWN_PRESS_MS: f64 = 20.0;
const SIDE_BACK: u8 = 8;
const SIDE_FORWARD: u8 = 9;
const DISPLAY_GONE: &str = "the connection to the display is gone";

struct Contact {
    what: &'static str,
    window: WindowId,
    x: i32,
    y: i32,
    time: Timestamp,
}

#[derive(Clone, Copy, PartialEq)]
struct Size {
    scale: f64,
    margin: f64,
}

#[derive(PartialEq)]
struct Scene {
    view: Option<View>,
    pressed: Option<Button>,
    carried_px: f64,
    hidden: bool,
    strip: bool,
    columns: Vec<Vec<WindowId>>,
}

pub struct App {
    x: X,
    clock: Clock,
    file: SettingsFile,
    fonts: Fonts,
    vibration: Vibration,
    bar: Bar,
    wm: Wm,
    screen: (u16, u16),
    size: Size,
    blends: bool,
    holder: WindowId,
    desktops: Overlay,
    panel: Overlay,
    pad: Overlay,
    edge: Overlay,
    ground: Option<(Ground, Pixmap)>,
    scene: Option<Scene>,
    desktops_scene: Option<(usize, Windows)>,
    strut: [u32; 12],
    title_drag: TitleDrag,
    press_elsewhere: Option<f64>,
    log_input: bool,
}

impl App {
    pub fn start(log_input: bool) -> Result<Self> {
        let x = X::connect()?;
        x.conn.extension_information(xinput::X11_EXTENSION_NAME)?.ok_or("the display has no XInput")?;
        x.conn.xinput_xi_query_version(2, 2)?.reply()?;

        let holder = create_holder(&x)?;
        let mut clock = Clock::new();
        clock.event(take_over(&x, holder)?);

        let desktops = Overlay::drawn(&x)?;
        let panel = Overlay::drawn(&x)?;
        let pad = Overlay::invisible(&x)?;
        let edge = Overlay::invisible(&x)?;
        let root_events = EventMask::PROPERTY_CHANGE | EventMask::STRUCTURE_NOTIFY;
        x.conn.change_window_attributes(x.root, &ChangeWindowAttributesAux::new().event_mask(root_events))?;
        let raw = XIEventMask::RAW_TOUCH_BEGIN
            | XIEventMask::RAW_TOUCH_END
            | XIEventMask::RAW_BUTTON_PRESS
            | XIEventMask::RAW_BUTTON_RELEASE;
        x.conn.xinput_xi_select_events(x.root, &[xinput::EventMask { deviceid: MASTERS, mask: vec![raw] }])?;
        x.watch_settings()?;
        x.watch_compositor()?;

        let file = SettingsFile::open();
        let settings = file.read().unwrap_or_default();
        let windows = Windows { w: 1.0, h: 1.0, always_show_apps: false, desktop: 0, list: Vec::new() };
        let area = Area { x: 0.0, y: 0.0, scale: 1.0 };
        let mut app = Self {
            size: Size { scale: 1.0, margin: 0.0 },
            wm: Wm::new(area, windows.clone()),
            bar: Bar::new(windows, 1, settings),
            fonts: Fonts::load(),
            vibration: Vibration::new(),
            screen: x.screen_size()?,
            blends: x.can_blend(),
            x,
            clock,
            file,
            holder,
            desktops,
            panel,
            pad,
            edge,
            ground: None,
            scene: None,
            desktops_scene: None,
            strut: [0; 12],
            title_drag: TitleDrag::default(),
            press_elsewhere: None,
            log_input,
        };
        app.read_desktops();
        app.read_windows()?;
        Ok(app)
    }

    pub fn run(mut self) -> Result<()> {
        loop {
            while let Some((event, after)) = self.x.conn.poll_for_event_with_sequence()? {
                self.handle(event, after)?;
            }
            let now = self.clock.now();
            if self.press_elsewhere.take_if(|until| *until <= now).is_some() {
                self.bar.press_elsewhere();
                self.title_drag.press();
            }
            self.bar.wake(now);
            self.wm.answer_overdue(now);
            if let Some((window, side)) = self.title_drag.take_throw(now) {
                self.bar.windows.throw(window, side);
                self.bar.windows_changed();
                self.tick(TICK_MS);
            }
            self.apply()?;
            self.wm.pull(&self.x, &mut self.bar, now);
            if self.size != self.wanted_size() {
                self.fit()?;
            }
            self.show()?;
            self.x.conn.flush()?;
            match self.x.conn.poll_for_event_with_sequence()? {
                Some((event, after)) => self.handle(event, after)?,
                None => self.sleep()?,
            }
        }
    }

    fn sleep(&mut self) -> Result<()> {
        let deadline =
            [self.press_elsewhere, self.bar.deadline(), self.wm.deadline(&self.bar), self.title_drag.deadline()]
                .into_iter()
                .flatten()
                .reduce(f64::min);
        let wait = deadline.map(|at| Duration::from_secs_f64((at - self.clock.now()).max(0.0) / 1000.0 + 0.0005));
        let wait = wait.and_then(|wait| Timespec::try_from(wait).ok());
        let display = self.x.conn.stream().as_fd();
        let mut ready = vec![PollFd::from_borrowed_fd(display, PollFlags::IN)];
        ready.extend(self.file.watch().map(|fd| PollFd::new(fd, PollFlags::IN)));
        match poll(&mut ready, wait.as_ref()) {
            Ok(_) | Err(rustix::io::Errno::INTR) => {}
            Err(error) => return Err(error.into()),
        }
        if ready[0].revents().intersects(PollFlags::HUP | PollFlags::ERR) {
            return Err(DISPLAY_GONE.into());
        }
        if ready.get(1).is_some_and(|fd| !fd.revents().is_empty()) {
            self.file.forget_changes();
            if let Some(settings) = self.file.read().filter(|settings| *settings != self.bar.settings) {
                self.bar.settings = settings;
                self.fit()?;
            }
        }
        Ok(())
    }

    fn handle(&mut self, event: Event, after: SequenceNumber) -> Result<()> {
        match event {
            Event::XinputTouchBegin(e) => self.press(&touch(&e), e.detail + 1),
            Event::XinputTouchUpdate(e) => self.drag(&touch(&e), e.detail + 1),
            Event::XinputTouchEnd(e) => self.release(&touch(&e), e.detail + 1),
            Event::XinputButtonPress(e) if e.detail == 1 && !is_emulated(&e) => self.press(&mouse(&e), MOUSE),
            Event::XinputMotion(e) if !is_emulated(&e) => {
                let contact = mouse(&e);
                self.hover(&contact);
                self.drag(&contact, MOUSE);
            }
            Event::XinputButtonRelease(e) if e.detail == 1 && !is_emulated(&e) => self.release(&mouse(&e), MOUSE),
            Event::XinputRawTouchBegin(_) => self.press_somewhere(),
            Event::XinputRawButtonPress(e) if !e.flags.contains(PointerEventFlags::POINTER_EMULATED) => {
                self.press_somewhere();
            }
            Event::XinputRawTouchEnd(_) => self.end_title_drag(),
            Event::XinputRawButtonRelease(e) if !e.flags.contains(PointerEventFlags::POINTER_EMULATED) => {
                self.end_title_drag();
            }
            Event::PropertyNotify(e) => self.property_changed(&e)?,
            Event::ConfigureNotify(e) if e.window == self.x.root => {
                self.screen = (e.width, e.height);
                self.fit()?;
            }
            Event::ConfigureNotify(e)
                if self.title_drag.is_pressed()
                    && !self.bar.is_moving_window()
                    && self.wm.clients.contains_key(&e.window) =>
            {
                let scale = self.wm.area.scale;
                let point = Point { x: f64::from(e.x) / scale, y: f64::from(e.y) / scale, t: self.clock.now() };
                self.title_drag.moved(e.window, (e.width, e.height), point);
            }
            Event::ConfigureNotify(e) => self.wm.mark_stale(e.window),
            Event::ClientMessage(e) if e.type_ == self.x.atoms.MANAGER => {
                self.x.watch_settings()?;
                self.fit()?;
            }
            Event::XfixesSelectionNotify(_) => {
                self.blends = self.x.can_blend();
                self.redraw();
            }
            Event::Expose(e) if e.count == 0 => {
                let shown = if e.window == self.desktops.id { &mut self.desktops } else { &mut self.panel };
                if shown.exposed(after) {
                    self.redraw();
                }
            }
            Event::Error(error) if self.log_input => println!("{error:?}"),
            Event::SelectionClear(e) if e.selection == self.x.atoms._STORM_BAR => std::process::exit(0),
            _ => {}
        }
        Ok(())
    }

    fn press_somewhere(&mut self) {
        self.press_elsewhere = Some(self.clock.now() + OWN_PRESS_MS);
    }

    fn end_title_drag(&mut self) {
        if self.press_elsewhere.take().is_some() {
            self.bar.press_elsewhere();
        }
        if let Some(window) = self.title_drag.release(self.clock.now()) {
            self.wm.mark_stale(window);
        }
    }

    fn property_changed(&mut self, event: &PropertyNotifyEvent) -> Result<()> {
        let a = &self.x.atoms;
        let (window, atom) = (event.window, event.atom);
        if window == self.x.root {
            if atom == a._NET_CLIENT_LIST {
                self.read_windows()?;
            } else if atom == a._NET_ACTIVE_WINDOW || atom == a._NET_CURRENT_DESKTOP {
                self.wm.mark_active_stale();
            } else if atom == a._NET_NUMBER_OF_DESKTOPS {
                self.read_desktops();
            } else if atom == a._NET_CLIENT_LIST_STACKING {
                self.raise()?;
            }
        } else if atom == a._XSETTINGS_SETTINGS {
            self.fit()?;
        } else if self.wm.is_dock(window) {
            if atom == a._NET_WM_STRUT_PARTIAL {
                self.wm.read_struts(&self.x);
                self.fit()?;
            }
        } else if atom == a._NET_FRAME_EXTENTS || atom == a._GTK_FRAME_EXTENTS {
            self.wm.borders_changed(&self.x, window)?;
            self.wm.mark_stale(window);
        } else if atom == a._NET_WM_STATE || atom == a._NET_WM_DESKTOP {
            self.wm.mark_stale(window);
        } else if self.wm.refresh_look(&self.x, window, atom) && (atom == a._NET_WM_ICON || self.bar.picked().is_some())
        {
            self.redraw();
        }
        Ok(())
    }

    fn read_desktops(&mut self) {
        let count = self.x.number(self.x.root, self.x.atoms._NET_NUMBER_OF_DESKTOPS).unwrap_or(1);
        self.bar.desktops = count.max(1) as usize;
        self.redraw();
    }

    fn redraw(&mut self) {
        self.scene = None;
        self.desktops_scene = None;
    }

    fn read_windows(&mut self) -> Result<()> {
        self.apply()?;
        self.fit_before_windows()?;
        self.wm.read_list(&self.x, &mut self.bar, self.holder)?;
        self.bar.windows_changed();
        self.fit()
    }

    fn fit_before_windows(&mut self) -> Result<()> {
        if self.wm.clients.is_empty() { self.fit() } else { Ok(()) }
    }

    fn wanted_size(&self) -> Size {
        let Settings { scale, bottom_margin, .. } = self.bar.settings;
        let waits = self.bar.view == Some(View::Settings) || self.bar.is_touched();
        if waits { self.size } else { Size { scale, margin: bottom_margin.max(0.0) } }
    }

    fn scale(&self) -> f64 {
        let asked = Some(self.size.scale).filter(|scale| *scale > 0.0);
        let from_environment = || std::env::var("GDK_SCALE").ok()?.parse().ok();
        asked.or_else(|| self.x.window_scaling()).or_else(from_environment).unwrap_or(1.0).clamp(0.5, 8.0)
    }

    fn lift_px(&self) -> f64 {
        let panel = if self.bar.settings.cover_bottom_panel { 0.0 } else { self.wm.struts.panel };
        panel.max(self.wm.struts.keyboard)
    }

    fn margin_px(&self, scale: f64) -> f64 {
        (self.size.margin * scale).round()
    }

    fn fit(&mut self) -> Result<()> {
        self.apply()?;
        self.size = self.wanted_size();
        let scale = self.scale();
        let struts = self.wm.struts;
        let (w, h) = (f64::from(self.screen.0), f64::from(self.screen.1));
        let area = Area { x: struts.left, y: struts.top, scale };
        let free_w = ((w - struts.left - struts.right) / scale).max(1.0);
        let free_h = ((h - struts.top - self.margin_px(scale) - self.lift_px()) / scale).max(1.0);
        let windows = &self.bar.windows;
        let shown = self.bar.settings.always_show_apps;
        if area != self.wm.area || (free_w, free_h, shown) != (windows.w, windows.h, windows.always_show_apps) {
            self.wm.resize(&mut self.bar, area, free_w, free_h, shown);
        }
        self.redraw();
        self.reserve()
    }

    fn reserve(&mut self) -> Result<()> {
        let scale = self.wm.area.scale;
        let bar = (self.bar.windows.bar_height() * scale).round();
        let bottom = (bar + self.margin_px(scale) + self.lift_px()) as u32;
        let right = u32::from(self.screen.0.saturating_sub(1));
        let strut = [0, 0, 0, bottom, 0, 0, 0, 0, 0, 0, 0, right];
        if strut == self.strut {
            return Ok(());
        }
        self.strut = strut;
        self.x.set_numbers(self.holder, self.x.atoms._NET_WM_STRUT_PARTIAL, AtomEnum::CARDINAL, &strut)
    }

    fn apply(&mut self) -> Result<()> {
        let now = self.clock.now();
        let effects = self.bar.take_effects();
        if effects.contains(&Effect::SaveSettings) {
            if let Err(error) = self.file.save(&self.bar.settings) {
                eprintln!("storm-bar: cannot save the settings: {error}");
            }
            self.fit()?;
        }
        self.wm.push(&self.x, &self.bar, effects.contains(&Effect::Stack), now)?;
        for effect in effects {
            match effect {
                Effect::Tick => self.tick(TICK_MS),
                Effect::Pulse => self.tick(PULSE_MS),
                Effect::Back => self.wm.press_side_button(&self.x, &self.bar, SIDE_BACK)?,
                Effect::Forward => self.wm.press_side_button(&self.x, &self.bar, SIDE_FORWARD)?,
                Effect::Stack | Effect::SaveSettings => {}
            }
        }
        Ok(())
    }

    fn tick(&self, ms: u32) {
        if self.bar.settings.vibration {
            self.vibration.play(ms);
        }
    }

    fn point(&mut self, event: &Contact) -> Point {
        self.x.time.set(event.time);
        let scale = self.wm.area.scale * 65536.0;
        let t = self.clock.event(event.time);
        let point = Point { x: f64::from(event.x) / scale, y: f64::from(event.y) / scale, t };
        if self.log_input {
            println!("{} {:.1} {:.1} {:.0}", event.what, point.x, point.y, point.t);
        }
        point
    }

    fn press(&mut self, event: &Contact, finger: u32) {
        self.press_elsewhere = None;
        let point = self.point(event);
        let hit = || {
            let layout = self.layout();
            let top = self.panel_top(layout.height) / self.wm.area.scale;
            layout.hit(point.x, point.y - top).or(self.bar.view.is_some().then_some(Target::Outside))
        };
        let target = if event.window == self.edge.id { Some(Target::Edge) } else { hit() };
        match target {
            Some(target) => self.bar.down(finger, point, target),
            None => self.bar.press_elsewhere(),
        }
    }

    fn drag(&mut self, event: &Contact, finger: u32) {
        let point = self.point(event);
        self.bar.moved(finger, point);
    }

    fn release(&mut self, event: &Contact, finger: u32) {
        let point = self.point(event);
        self.bar.up(finger, point);
    }

    fn hover(&mut self, event: &Contact) {
        let t = self.clock.event(event.time);
        let bottom = f64::from(self.screen.1) - f64::from(event.y) / 65536.0;
        let pushed = event.window == self.edge.id && bottom <= 2.0 * self.wm.area.scale;
        if pushed || (event.window == self.pad.id && self.bar.is_peeking()) {
            self.bar.peek(t);
        }
    }

    fn layout(&self) -> Layout {
        Layout::of(&self.bar, f64::from(self.screen.0) / self.wm.area.scale)
    }

    fn panel_top(&self, height: f64) -> f64 {
        let scale = self.wm.area.scale;
        f64::from(self.screen.1) - self.lift_px() - self.margin_px(scale) - (height * scale).round()
    }

    fn raise(&self) -> Result<()> {
        for overlay in [&self.desktops, &self.panel, &self.pad, &self.edge].into_iter().filter(|each| each.is_shown()) {
            let above = ConfigureWindowAux::new().stack_mode(StackMode::ABOVE);
            self.x.conn.configure_window(overlay.id, &above)?;
        }
        Ok(())
    }

    fn has_strip(&self) -> bool {
        let filled = |win: &storm_bar_shared::windows::Window| match win.place.part {
            Some(Part::Side(side)) => side != Direction::Up,
            part => part.is_some(),
        };
        let shows_desktops = matches!(self.bar.view, Some(View::Desktops { .. }));
        !shows_desktops && self.bar.windows.current().is_some_and(|win| !win.fullscreen && filled(win))
    }

    fn show(&mut self) -> Result<()> {
        let scene = Scene {
            view: self.bar.view.map(|view| match view {
                View::Desktops { .. } => View::Desktops { picked: 0 },
                view => view,
            }),
            pressed: self.bar.pressed,
            carried_px: self.bar.carried_px,
            hidden: self.bar.is_hidden(),
            strip: self.has_strip(),
            columns: self.bar.windows.ids_by_app(),
        };
        if self.scene.as_ref() != Some(&scene) {
            self.show_panel(&scene)?;
            self.scene = Some(scene);
        }
        let Some(View::Desktops { picked }) = self.bar.view else {
            self.desktops_scene = None;
            self.desktops.put(&self.x, None)?;
            return Ok(());
        };
        if self.desktops_scene.as_ref().is_none_or(|(shown, windows)| (*shown, windows) != (picked, &self.bar.windows))
        {
            self.show_desktops(picked)?;
            self.desktops_scene = Some((picked, self.bar.windows.clone()));
        }
        Ok(())
    }

    fn show_panel(&mut self, scene: &Scene) -> Result<()> {
        let (w, h) = self.screen;
        let scale = self.wm.area.scale;
        let margin = self.margin_px(scale);
        let layout = self.layout();
        let top = self.panel_top(layout.height).clamp(0.0, f64::from(h) - 1.0);
        let bottom = f64::from(h) - self.lift_px();
        let place = |top: f64, bottom: f64| Place { x: 0, y: top as i16, w, h: (bottom - top).max(1.0) as u16 };

        let edge_px = (EDGE_PX * scale + margin).min(f64::from(h) - 1.0);
        let edge = scene.hidden.then(|| place(f64::from(h) - edge_px, f64::from(h)));
        let touched = if self.bar.view.is_some() { place(0.0, f64::from(h)) } else { place(top, bottom) };
        let pad = (!scene.hidden).then_some(touched);
        let highest = layout.popup.as_ref().map_or(0.0, |popup| popup.rect.y) - HEADROOM_PX;
        let highest = (top + (highest * scale).floor()).max(0.0);
        let panel = (!scene.hidden).then(|| place(highest, bottom));
        let moved = self.edge.put(&self.x, edge)? | self.pad.put(&self.x, pad)? | self.panel.put(&self.x, panel)?;
        if moved {
            if self.bar.view.is_some() {
                self.raise()?;
            }
            self.x.conn.flush()?;
        }
        if scene.hidden {
            return Ok(());
        }
        let panel = draw::Panel {
            bar: &self.bar,
            layout: &layout,
            look: Look::of(&self.bar.settings, self.blends),
            clients: &self.wm.clients,
            width: f64::from(w) / scale,
            margin: margin / scale,
            strip: scene.strip,
        };
        let size = (w, place(highest, bottom).h);
        let corner = (0.0, highest - top);
        let ground = panel.ground(size, scale);
        if self.ground.as_ref().is_none_or(|(known, _)| *known != ground) {
            let Some(mut canvas) = Canvas::new(size, corner, scale, &mut self.fonts) else { return Ok(()) };
            panel.draw_ground(&mut canvas);
            self.ground = Some((ground, canvas.into_map()));
        }
        if let (Some((_, ground)), Some(mut map)) = (&self.ground, self.panel.spare(size)) {
            map.data_mut().copy_from_slice(ground.data());
            let mut canvas = Canvas::over(map, corner, scale, &mut self.fonts);
            panel.draw(&mut canvas);
            self.panel.paint(&self.x, canvas.into_map(), self.blends)?;
        }
        Ok(())
    }

    fn show_desktops(&mut self, picked: usize) -> Result<()> {
        let scale = self.wm.area.scale;
        let (w, h) = (self.screen.0, (f64::from(self.screen.1) - self.lift_px()).max(1.0) as u16);
        if self.desktops.put(&self.x, Some(Place { x: 0, y: 0, w, h }))? {
            self.raise()?;
        }
        if let Some(map) = self.desktops.spare((w, h)) {
            let mut canvas = Canvas::over(map, (0.0, 0.0), scale, &mut self.fonts);
            let origin = (self.wm.area.x / scale, self.wm.area.y / scale);
            let look = Look::of_desktops(&self.bar.settings, self.blends);
            draw::desktops(&mut canvas, &self.bar, picked, look, origin, &self.wm.clients);
            self.desktops.paint(&self.x, canvas.into_map(), self.blends)?;
        }
        Ok(())
    }
}

fn create_holder(x: &X) -> Result<WindowId> {
    let id = x.conn.generate_id()?;
    let (w, h) = x.screen_size()?;
    let (left, top) = ((w - 1) as i16, (h - 1) as i16);
    let look = CreateWindowAux::new().event_mask(EventMask::PROPERTY_CHANGE);
    x.conn.create_window(0, id, x.root, left, top, 1, 1, 0, WindowClass::INPUT_OUTPUT, 0, &look)?;
    introduce(x, id)?;
    x.set_numbers(id, x.atoms._NET_WM_DESKTOP, AtomEnum::CARDINAL, &[u32::MAX])?;
    Ok(id)
}

fn take_over(x: &X, holder: WindowId) -> Result<Timestamp> {
    x.conn.change_property8(PropMode::APPEND, holder, AtomEnum::WM_NAME, AtomEnum::STRING, b"")?;
    x.conn.flush()?;
    let time = loop {
        if let Event::PropertyNotify(event) = x.conn.wait_for_event()? {
            break event.time;
        }
    };
    x.time.set(time);
    x.conn.set_selection_owner(holder, x.atoms._STORM_BAR, time)?;
    x.conn.map_window(holder)?;
    Ok(time)
}

fn mouse(event: &ButtonPressEvent) -> Contact {
    let what = match event.event_type {
        xinput::BUTTON_PRESS_EVENT => "mouse down",
        xinput::BUTTON_RELEASE_EVENT => "mouse up",
        _ => "mouse move",
    };
    Contact { what, window: event.event, x: event.root_x, y: event.root_y, time: event.time }
}

fn touch(event: &TouchBeginEvent) -> Contact {
    let what = match event.event_type {
        xinput::TOUCH_BEGIN_EVENT => "touch down",
        xinput::TOUCH_END_EVENT => "touch up",
        _ => "touch move",
    };
    Contact { what, window: event.event, x: event.root_x, y: event.root_y, time: event.time }
}

fn is_emulated(event: &ButtonPressEvent) -> bool {
    event.flags.contains(PointerEventFlags::POINTER_EMULATED)
}
