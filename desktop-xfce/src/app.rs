use std::os::fd::AsFd;
use std::time::Duration;

use rustix::event::{PollFd, PollFlags, Timespec, poll};
use storm_bar_shared::bar::{Bar, Effect, Target, View};
use storm_bar_shared::config::{EDGE_PX, PULSE_MS, TICK_MS};
use storm_bar_shared::gestures::Point;
use storm_bar_shared::layout::Layout;
use storm_bar_shared::taps::Button;
use storm_bar_shared::windows::{Rect, WindowId, Windows};
use x11rb::connection::{Connection as _, RequestConnection as _};
use x11rb::protocol::Event;
use x11rb::protocol::shape::{self, ConnectionExt as _};
use x11rb::protocol::xinput::{
    self, ButtonPressEvent, ConnectionExt as _, PointerEventFlags, TouchBeginEvent, XIEventMask,
};
use x11rb::protocol::xproto::{ConnectionExt as _, *};
use x11rb::wrapper::ConnectionExt as _;

use crate::draw;
use crate::paint::{Canvas, Fonts};
use crate::settings::{Settings, SettingsFile};
use crate::title_drag::TitleDrag;
use crate::vibration::Vibration;
use crate::wm::{Area, Wm};
use crate::x::{Clock, Result, X};

const MASTERS: u16 = 1;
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

struct Overlay {
    id: WindowId,
    place: Option<(u16, u16, u16)>,
}

#[derive(PartialEq)]
struct Scene {
    view: Option<View>,
    pressed: Option<Button>,
    carried_px: f64,
    hidden: bool,
    columns: Vec<Vec<WindowId>>,
    windows: Option<Windows>,
    height: f64,
}

pub struct App {
    x: X,
    clock: Clock,
    file: SettingsFile,
    settings: Settings,
    fonts: Fonts,
    vibration: Vibration,
    bar: Bar,
    wm: Wm,
    screen: (u16, u16),
    pen: Gcontext,
    holder: WindowId,
    panel: Overlay,
    desktops: Overlay,
    outside: Overlay,
    edge: Overlay,
    scene: Option<Scene>,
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

        let pen = x.conn.generate_id()?;
        x.conn.create_gc(pen, x.root, &CreateGCAux::new())?;
        let holder = create_holder(&x)?;
        let mut clock = Clock::new();
        clock.event(take_over(&x, holder)?);

        let panel = Overlay::drawn(&x)?;
        let desktops = Overlay::drawn(&x)?;
        let outside = Overlay::invisible(&x)?;
        let edge = Overlay::invisible(&x)?;
        let root_events = EventMask::PROPERTY_CHANGE | EventMask::STRUCTURE_NOTIFY;
        x.conn.change_window_attributes(x.root, &ChangeWindowAttributesAux::new().event_mask(root_events))?;
        let raw = XIEventMask::RAW_TOUCH_BEGIN
            | XIEventMask::RAW_TOUCH_END
            | XIEventMask::RAW_BUTTON_PRESS
            | XIEventMask::RAW_BUTTON_RELEASE;
        x.conn.xinput_xi_select_events(x.root, &[xinput::EventMask { deviceid: MASTERS, mask: vec![raw] }])?;
        x.watch_settings()?;

        let file = SettingsFile::open();
        let settings = file.read().unwrap_or_default();
        let screen = x.screen_size()?;
        let windows = Windows { w: 1.0, h: 1.0, always_show_apps: false, desktop: 0, list: Vec::new() };
        let area = Area { x: 0.0, y: 0.0, scale: 1.0 };
        let mut app = Self {
            bar: Bar::new(windows.clone(), 1),
            wm: Wm::new(area, windows),
            fonts: Fonts::load(),
            vibration: Vibration::new(),
            x,
            clock,
            file,
            settings,
            screen,
            pen,
            holder,
            panel,
            desktops,
            outside,
            edge,
            scene: None,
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
            while let Some(event) = self.x.conn.poll_for_event()? {
                self.handle(event)?;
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
            self.show()?;
            self.x.conn.flush()?;
            match self.x.conn.poll_for_event()? {
                Some(event) => self.handle(event)?,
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
            if let Some(settings) = self.file.read().filter(|settings| *settings != self.settings) {
                self.settings = settings;
                self.fit()?;
            }
        }
        Ok(())
    }

    fn handle(&mut self, event: Event) -> Result<()> {
        match event {
            Event::XinputTouchBegin(e) => self.press(&touch(&e), e.detail + 1)?,
            Event::XinputTouchUpdate(e) => self.drag(&touch(&e), e.detail + 1),
            Event::XinputTouchEnd(e) => self.release(&touch(&e), e.detail + 1),
            Event::XinputButtonPress(e) if e.detail == 1 && !is_emulated(&e) => self.press(&mouse(&e), MOUSE)?,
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
            Event::Expose(e) if e.count == 0 && e.window != self.holder => self.scene = None,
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
            self.scene = None;
        }
        Ok(())
    }

    fn read_desktops(&mut self) {
        let count = self.x.number(self.x.root, self.x.atoms._NET_NUMBER_OF_DESKTOPS).unwrap_or(1);
        self.bar.desktops = count.max(1) as usize;
        self.scene = None;
    }

    fn read_windows(&mut self) -> Result<()> {
        self.apply()?;
        self.fit_before_windows()?;
        self.wm.read_list(&self.x, &mut self.bar, self.holder)?;
        self.bar.windows_changed();
        self.scene = None;
        self.fit()
    }

    fn fit_before_windows(&mut self) -> Result<()> {
        if self.wm.clients.is_empty() { self.fit() } else { Ok(()) }
    }

    fn scale(&self) -> f64 {
        let asked = Some(self.settings.scale).filter(|scale| *scale > 0.0);
        let from_environment = || std::env::var("GDK_SCALE").ok()?.parse().ok();
        asked.or_else(|| self.x.window_scaling()).or_else(from_environment).unwrap_or(1.0).clamp(0.5, 8.0)
    }

    fn lift_px(&self) -> f64 {
        let panel = if self.settings.hide_bottom_panel { 0.0 } else { self.wm.struts.panel };
        panel.max(self.wm.struts.keyboard)
    }

    fn margin_px(&self, scale: f64) -> f64 {
        (self.settings.bottom_margin.max(0.0) * scale).round()
    }

    fn fit(&mut self) -> Result<()> {
        self.apply()?;
        let scale = self.scale();
        let struts = self.wm.struts;
        let (w, h) = (f64::from(self.screen.0), f64::from(self.screen.1));
        let area = Area { x: struts.left, y: struts.top, scale };
        let free_w = ((w - struts.left - struts.right) / scale).max(1.0);
        let free_h = ((h - struts.top - self.margin_px(scale) - self.lift_px()) / scale).max(1.0);
        let windows = &self.bar.windows;
        let shown = self.settings.always_show_apps;
        if area != self.wm.area || (free_w, free_h, shown) != (windows.w, windows.h, windows.always_show_apps) {
            self.wm.resize(&mut self.bar, area, free_w, free_h, shown);
        }
        self.scene = None;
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
        if effects.contains(&Effect::SaveAppRow) {
            self.settings.always_show_apps = self.bar.windows.always_show_apps;
            if let Err(error) = self.file.save_app_row(self.settings.always_show_apps) {
                eprintln!("storm-bar: cannot save the settings: {error}");
            }
            self.reserve()?;
        }
        self.wm.push(&self.x, &self.bar, effects.contains(&Effect::Stack), now)?;
        for effect in effects {
            match effect {
                Effect::Tick => self.tick(TICK_MS),
                Effect::Pulse => self.tick(PULSE_MS),
                Effect::Back => self.wm.press_side_button(&self.x, &self.bar, SIDE_BACK)?,
                Effect::Forward => self.wm.press_side_button(&self.x, &self.bar, SIDE_FORWARD)?,
                Effect::Stack | Effect::SaveAppRow => {}
            }
        }
        Ok(())
    }

    fn tick(&self, ms: u32) {
        if self.settings.vibration {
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

    fn press(&mut self, event: &Contact, finger: u32) -> Result<()> {
        self.press_elsewhere = None;
        let point = self.point(event);
        let target = if event.window == self.outside.id {
            Some(Target::Outside)
        } else if event.window == self.edge.id {
            Some(Target::Edge)
        } else if event.window == self.panel.id {
            let layout = self.layout();
            let top = self.panel_top(layout.height) / self.wm.area.scale;
            layout.hit(point.x, point.y - top)
        } else {
            None
        };
        match target {
            Some(target) => self.bar.down(finger, point, target),
            None => self.bar.press_elsewhere(),
        }
        Ok(())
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
        if pushed || (event.window == self.panel.id && self.bar.is_peeking()) {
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

    fn raise(&mut self) -> Result<()> {
        for overlay in [&self.outside, &self.desktops, &self.panel, &self.edge] {
            if overlay.place.is_some() {
                let above = ConfigureWindowAux::new().stack_mode(StackMode::ABOVE);
                self.x.conn.configure_window(overlay.id, &above)?;
            }
        }
        Ok(())
    }

    fn show(&mut self) -> Result<()> {
        let layout = self.layout();
        let shows_desktops = matches!(self.bar.view, Some(View::Desktops { .. }));
        let scene = Scene {
            view: self.bar.view,
            pressed: self.bar.pressed,
            carried_px: self.bar.carried_px,
            hidden: self.bar.is_hidden(),
            columns: self.bar.windows.ids_by_app(),
            windows: shows_desktops.then(|| self.bar.windows.clone()),
            height: layout.height,
        };
        if self.scene.as_ref() == Some(&scene) {
            return Ok(());
        }
        let (w, h) = self.screen;
        let scale = self.wm.area.scale;
        let top = self.panel_top(layout.height).clamp(0.0, f64::from(h) - 1.0) as u16;
        let panel_h = h - top - self.lift_px() as u16;

        let margin = self.margin_px(scale);
        let edge_px = (EDGE_PX * scale + margin) as u16;
        self.edge.put(&self.x, scene.hidden.then_some((h - edge_px.min(h - 1), w, edge_px)))?;
        let open = matches!(self.bar.view, Some(View::Apps { .. }));
        self.outside.put(&self.x, open.then_some((0, w, h)))?;
        self.desktops.put(&self.x, shows_desktops.then_some((0, w, top.max(1))))?;
        self.panel.put(&self.x, (!scene.hidden).then_some((top, w, panel_h)))?;
        if open || shows_desktops {
            self.raise()?;
        }
        if let Some(View::Desktops { picked }) = self.bar.view
            && let Some(mut canvas) = Canvas::new(w, top.max(1), scale, &mut self.fonts)
        {
            let size = Rect { x: 0.0, y: 0.0, w: f64::from(w) / scale, h: f64::from(top) / scale };
            let origin = (self.wm.area.x / scale, self.wm.area.y / scale);
            draw::desktops(&mut canvas, &self.bar, picked, size, origin, &self.wm.clients);
            self.desktops.paint(&self.x, self.pen, canvas)?;
        }
        if !scene.hidden
            && let Some(mut canvas) = Canvas::new(w, panel_h, scale, &mut self.fonts)
        {
            draw::bar(&mut canvas, &self.bar, &layout, f64::from(w) / scale, margin / scale, &self.wm.clients);
            self.panel.paint(&self.x, self.pen, canvas)?;
        }
        self.scene = Some(scene);
        Ok(())
    }
}

impl Overlay {
    fn drawn(x: &X) -> Result<Self> {
        let screen = &x.conn.setup().roots[0];
        let look = CreateWindowAux::new()
            .background_pixel(screen.black_pixel)
            .bit_gravity(Gravity::SOUTH_WEST)
            .event_mask(EventMask::EXPOSURE);
        let overlay = Self::create(x, WindowClass::INPUT_OUTPUT, x.depth, look)?;
        x.set_numbers(overlay.id, x.atoms._NET_WM_WINDOW_OPACITY, AtomEnum::CARDINAL, &[u32::MAX])?;
        let whole = Rectangle { x: 0, y: 0, width: u16::MAX, height: u16::MAX };
        let order = ClipOrdering::UNSORTED;
        x.conn.shape_rectangles(shape::SO::SET, shape::SK::BOUNDING, order, overlay.id, 0, 0, &[whole])?;
        Ok(overlay)
    }

    fn invisible(x: &X) -> Result<Self> {
        Self::create(x, WindowClass::INPUT_ONLY, 0, CreateWindowAux::new())
    }

    fn create(x: &X, class: WindowClass, depth: u8, look: CreateWindowAux) -> Result<Self> {
        let id = x.conn.generate_id()?;
        x.conn.create_window(depth, id, x.root, 0, 0, 1, 1, 0, class, 0, &look.override_redirect(1))?;
        introduce(x, id)?;
        let fingers = XIEventMask::TOUCH_BEGIN | XIEventMask::TOUCH_UPDATE | XIEventMask::TOUCH_END;
        let mouse = XIEventMask::BUTTON_PRESS | XIEventMask::BUTTON_RELEASE | XIEventMask::MOTION;
        let events = xinput::EventMask { deviceid: MASTERS, mask: vec![fingers | mouse] };
        x.conn.xinput_xi_select_events(id, &[events])?;
        Ok(Self { id, place: None })
    }

    fn put(&mut self, x: &X, place: Option<(u16, u16, u16)>) -> Result<()> {
        if place == self.place {
            return Ok(());
        }
        match place {
            Some((top, w, h)) => {
                let place = ConfigureWindowAux::new().x(0).y(i32::from(top)).width(u32::from(w)).height(u32::from(h));
                x.conn.configure_window(self.id, &place.stack_mode(StackMode::ABOVE))?;
                if self.place.is_none() {
                    x.conn.map_window(self.id)?;
                }
            }
            None => {
                x.conn.unmap_window(self.id)?;
            }
        }
        self.place = place;
        Ok(())
    }

    fn paint(&self, x: &X, pen: Gcontext, canvas: Canvas) -> Result<()> {
        let (w, h) = (canvas.map.width() as u16, canvas.map.height() as usize);
        let bytes = canvas.into_bytes();
        let line = usize::from(w) * 4;
        let lines = ((x.conn.maximum_request_bytes() - 64) / line).clamp(1, h);
        for (i, part) in bytes.chunks(lines * line).enumerate() {
            let (top, height) = ((i * lines) as i16, (part.len() / line) as u16);
            x.conn.put_image(ImageFormat::Z_PIXMAP, self.id, pen, w, height, 0, top, 0, x.depth, part)?;
        }
        Ok(())
    }
}

fn introduce(x: &X, window: WindowId) -> Result<()> {
    x.conn.change_property8(
        PropMode::REPLACE,
        window,
        AtomEnum::WM_CLASS,
        AtomEnum::STRING,
        b"storm-bar\0Storm-bar\0",
    )?;
    x.conn.change_property8(PropMode::REPLACE, window, x.atoms._NET_WM_NAME, x.atoms.UTF8_STRING, b"storm-bar")?;
    x.set_numbers(window, x.atoms._NET_WM_WINDOW_TYPE, AtomEnum::ATOM, &[x.atoms._NET_WM_WINDOW_TYPE_DOCK])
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
