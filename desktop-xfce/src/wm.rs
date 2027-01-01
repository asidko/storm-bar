use std::collections::HashMap;

use storm_bar_shared::bar::Bar;
use storm_bar_shared::windows::{Part, Place, Rect, Window as Win, WindowId, Windows};
use tiny_skia::Pixmap;
use x11rb::protocol::xproto::*;
use x11rb::protocol::xtest::ConnectionExt as _;

use crate::paint::icon_from;
use crate::x::{Result, X};

const ALL_DESKTOPS: u32 = u32::MAX;
const FROM_PAGER: u32 = 2;
const STATIC_GRAVITY: u32 = 10;
const ICONIC_STATE: u32 = 3;
const SETTLE_MS: f64 = 400.0;
const CLOSE_MS: f64 = 1000.0;
const MOVE_ANSWER_MS: f64 = 60.0;
const STACK_GAP_MS: f64 = 10.0;

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Struts {
    pub left: f64,
    pub right: f64,
    pub top: f64,
    pub panel: f64,
    pub keyboard: f64,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Area {
    pub x: f64,
    pub y: f64,
    pub scale: f64,
}

impl Area {
    fn to_bar(self, rect: Rect) -> Rect {
        let Self { x, y, scale } = self;
        Rect { x: (rect.x - x) / scale, y: (rect.y - y) / scale, w: rect.w / scale, h: rect.h / scale }
    }

    fn to_screen(self, rect: Rect) -> Rect {
        let Self { x, y, scale } = self;
        let edge = |from: f64, px: f64| (from + px * scale).round();
        let (left, top) = (edge(x, rect.x), edge(y, rect.y));
        Rect { x: left, y: top, w: edge(x, rect.x + rect.w) - left, h: edge(y, rect.y + rect.h) - top }
    }
}

pub struct Client {
    pub app: String,
    pub name: String,
    pub number: usize,
    pub title: String,
    pub icon: Option<Pixmap>,
    borders: Rect,
    settled: Option<Rect>,
    ours: bool,
    target: Option<Rect>,
    quiet_until: f64,
    moving_until: f64,
    stale: bool,
    sticky: bool,
}

struct Seen {
    hidden: bool,
    fullscreen: bool,
    maximized: bool,
    desktop: u32,
    borders: Rect,
    frame: Rect,
}

pub struct Wm {
    pub clients: HashMap<WindowId, Client>,
    pub area: Area,
    pub struts: Struts,
    applied: Windows,
    parents: HashMap<WindowId, WindowId>,
    docks: Vec<WindowId>,
    active_from: f64,
    active_stale: bool,
    top_at: Option<f64>,
}

impl Wm {
    pub fn new(area: Area, applied: Windows) -> Self {
        Self {
            clients: HashMap::new(),
            area,
            struts: Struts::default(),
            applied,
            parents: HashMap::new(),
            docks: Vec::new(),
            active_from: 0.0,
            active_stale: true,
            top_at: None,
        }
    }

    pub fn deadline(&self, bar: &Bar) -> Option<f64> {
        let waits = !bar.is_moving_window();
        let clients = self.clients.values().filter(|client| waits && client.stale).map(|client| client.quiet_until);
        let moves = self.clients.values().map(|client| client.moving_until).filter(|at| *at > 0.0);
        clients
            .chain(moves)
            .chain((waits && self.active_stale).then_some(self.active_from))
            .chain(self.top_at)
            .reduce(f64::min)
    }

    pub fn is_dock(&self, window: WindowId) -> bool {
        self.docks.contains(&window)
    }

    pub fn read_struts(&mut self, x: &X) {
        self.struts = Struts::default();
        for dock in &self.docks {
            if let [left, right, top, bottom, ..] = x.numbers(*dock, x.atoms._NET_WM_STRUT_PARTIAL)[..] {
                self.struts.left = self.struts.left.max(f64::from(left));
                self.struts.right = self.struts.right.max(f64::from(right));
                self.struts.top = self.struts.top.max(f64::from(top));
                let is_panel = x.text(*dock, AtomEnum::WM_CLASS.into()).is_some_and(|class| class.contains("panel"));
                let below = if is_panel { &mut self.struts.panel } else { &mut self.struts.keyboard };
                *below = below.max(f64::from(bottom));
            }
        }
    }

    pub fn read_list(&mut self, x: &X, bar: &mut Bar, holder: WindowId) -> Result<()> {
        let a = &x.atoms;
        let first_time = self.clients.is_empty() && self.docks.is_empty();
        let all = x.numbers(x.root, a._NET_CLIENT_LIST);
        self.parents.clear();
        self.docks.clear();
        let mut listed = Vec::new();
        for &window in all.iter().filter(|window| **window != holder) {
            let kind = x.number(window, a._NET_WM_WINDOW_TYPE);
            if kind == Some(a._NET_WM_WINDOW_TYPE_DOCK) {
                watch(x, window)?;
                self.docks.push(window);
                continue;
            }
            let parent = x.number(window, a.WM_TRANSIENT_FOR);
            let parent = parent.filter(|parent| *parent != window && all.contains(parent));
            if let Some(parent) = parent {
                self.parents.insert(window, parent);
                continue;
            }
            let usual = [a._NET_WM_WINDOW_TYPE_NORMAL, a._NET_WM_WINDOW_TYPE_DIALOG];
            let skipped = x.numbers(window, a._NET_WM_STATE).contains(&a._NET_WM_STATE_SKIP_TASKBAR);
            if kind.is_none_or(|kind| usual.contains(&kind)) && !skipped {
                listed.push(window);
            }
        }
        self.read_struts(x);

        let gone: Vec<WindowId> = self.clients.keys().copied().filter(|id| !listed.contains(id)).collect();
        for id in &gone {
            self.clients.remove(id);
        }
        bar.windows.list.retain(|win| !gone.contains(&win.id));
        for window in listed {
            if !self.clients.contains_key(&window) {
                watch(x, window)?;
                self.add(x, bar, window);
            }
        }
        if first_time {
            let stacked = x.numbers(x.root, a._NET_CLIENT_LIST_STACKING);
            let depth = |win: &Win| stacked.iter().rev().position(|id| *id == win.id);
            bar.windows.list.sort_by_key(depth);
        }
        bar.windows.keep_current_first();
        self.applied = bar.windows.clone();
        self.active_stale = true;
        Ok(())
    }

    fn add(&mut self, x: &X, bar: &mut Bar, window: WindowId) {
        let Some(seen) = self.look(x, window) else { return };
        let class = x.text(window, AtomEnum::WM_CLASS.into()).unwrap_or_default();
        let app = class.split('\0').rfind(|part| !part.is_empty()).unwrap_or("window").to_owned();
        let taken: Vec<usize> = self.clients.values().filter(|other| other.app == app).map(|c| c.number).collect();
        let number = (1..).find(|number| !taken.contains(number)).unwrap_or(1);
        let mut client = Client {
            name: readable(&app),
            app,
            number,
            title: String::new(),
            icon: None,
            borders: seen.borders,
            settled: None,
            ours: false,
            target: None,
            quiet_until: 0.0,
            moving_until: 0.0,
            stale: false,
            sticky: false,
        };
        client.title = read_title(x, window);
        client.icon = icon_from(&x.numbers(window, x.atoms._NET_WM_ICON));
        self.clients.insert(window, client);
        self.settle(bar, window, &seen);
    }

    fn look(&self, x: &X, window: WindowId) -> Option<Seen> {
        let a = &x.atoms;
        let geometry = x.conn.get_geometry(window).ok()?;
        let origin = x.conn.translate_coordinates(window, x.root, 0, 0).ok()?;
        let (geometry, origin) = (geometry.reply().ok()?, origin.reply().ok()?);
        let state = x.numbers(window, a._NET_WM_STATE);
        let has = |atom| state.contains(&atom);
        let client = Rect {
            x: f64::from(origin.dst_x),
            y: f64::from(origin.dst_y),
            w: f64::from(geometry.width),
            h: f64::from(geometry.height),
        };
        let borders = borders(x, window);
        Some(Seen {
            hidden: has(a._NET_WM_STATE_HIDDEN),
            fullscreen: has(a._NET_WM_STATE_FULLSCREEN),
            maximized: has(a._NET_WM_STATE_MAXIMIZED_HORZ) && has(a._NET_WM_STATE_MAXIMIZED_VERT),
            desktop: x.number(window, a._NET_WM_DESKTOP).unwrap_or(0),
            borders,
            frame: grown(client, borders, 1.0),
        })
    }

    pub fn refresh_look(&mut self, x: &X, window: WindowId, property: Atom) -> bool {
        let Some(client) = self.clients.get_mut(&window) else { return false };
        if property == x.atoms._NET_WM_ICON {
            client.icon = icon_from(&x.numbers(window, property));
        } else if property == x.atoms._NET_WM_NAME || property == u32::from(AtomEnum::WM_NAME) {
            client.title = read_title(x, window);
        } else {
            return false;
        }
        true
    }

    pub fn borders_changed(&mut self, x: &X, window: WindowId) -> Result<()> {
        let Some(client) = self.clients.get_mut(&window) else { return Ok(()) };
        client.borders = borders(x, window);
        if let Some(target) = client.target {
            send_rect(x, window, target, client.borders, true)?;
        }
        Ok(())
    }

    pub fn mark_stale(&mut self, window: WindowId) {
        if let Some(client) = self.clients.get_mut(&window) {
            client.stale = true;
            client.moving_until = 0.0;
        }
    }

    pub fn mark_active_stale(&mut self) {
        self.active_stale = true;
    }

    pub fn pull(&mut self, x: &X, bar: &mut Bar, now: f64) {
        if bar.is_moving_window() {
            return;
        }
        let before = bar.windows.ids_by_app();
        let ready = |client: &Client| client.stale && client.quiet_until <= now;
        let ids: Vec<WindowId> = self.clients.iter().filter(|(_, c)| ready(c)).map(|(id, _)| *id).collect();
        for id in ids {
            if let Some(seen) = self.look(x, id) {
                self.settle(bar, id, &seen);
            }
        }
        if self.active_stale && self.active_from <= now {
            self.pull_active(x, bar);
        }
        if bar.windows.ids_by_app() != before {
            bar.windows_changed();
        }
    }

    fn settle(&mut self, bar: &mut Bar, id: WindowId, seen: &Seen) {
        let Some(client) = self.clients.get_mut(&id) else { return };
        let all = bar.windows.part_rect(Part::All);
        let desktop = bar.windows.desktop;
        let rect = self.area.to_bar(seen.frame);
        let list = &mut bar.windows.list;
        let i = list.iter().position(|win| win.id == id).unwrap_or_else(|| {
            self.active_stale = true;
            list.push(Win {
                id,
                app: client.app.clone(),
                desktop,
                hidden: seen.hidden,
                fullscreen: seen.fullscreen,
                place: Place { rect, part: None },
                restore: None,
            });
            list.len() - 1
        });
        let win = &mut list[i];
        let settled = client.settled.replace(rect);
        let moved = settled.is_none_or(|settled| differs(settled, rect)) && !client.ours;

        win.hidden = seen.hidden;
        win.fullscreen = seen.fullscreen;
        client.borders = seen.borders;
        client.sticky = seen.desktop == ALL_DESKTOPS;
        win.desktop = if client.sticky { desktop } else { seen.desktop as usize };
        let was_maximized = win.place.part == Some(Part::All);
        if seen.fullscreen || seen.hidden {
            client.settled = settled;
        } else if seen.maximized && !was_maximized {
            win.restore = win.restore.or(Some(win.place));
            win.place = Place { rect: all, part: Some(Part::All) };
        } else if !seen.maximized && (was_maximized || moved) {
            win.place = Place { rect, part: None };
            win.restore = None;
        } else if !seen.maximized && win.place.part.is_none() {
            win.place.rect = rect;
        }
        client.ours = false;
        client.stale = false;
        client.target = None;
        let win = win.clone();
        match self.applied.list.iter_mut().find(|other| other.id == id) {
            Some(applied) => *applied = win,
            None => self.applied.list.push(win),
        }
    }

    fn pull_active(&mut self, x: &X, bar: &mut Bar) {
        self.active_stale = false;
        if let Some(desktop) = x.number(x.root, x.atoms._NET_CURRENT_DESKTOP) {
            let desktop = desktop as usize;
            let sticky = |win: &&mut Win| self.clients.get(&win.id).is_some_and(|client| client.sticky);
            bar.windows.list.iter_mut().filter(sticky).for_each(|win| win.desktop = desktop);
            if desktop != bar.windows.desktop {
                bar.windows.switch_desktop(desktop);
            }
        }
        let mut active = x.number(x.root, x.atoms._NET_ACTIVE_WINDOW).unwrap_or(x11rb::NONE);
        for _ in 0..self.parents.len() {
            active = *self.parents.get(&active).unwrap_or(&active);
        }
        let known = bar.windows.list.iter().any(|win| win.id == active && !win.hidden);
        if known && bar.windows.current().is_none_or(|win| win.id != active) {
            bar.windows.focus(active);
        } else if known && !bar.is_waiting_for_tap() {
            bar.windows.keep_current_first();
        }
        self.applied.desktop = bar.windows.desktop;
        self.applied.list.clone_from(&bar.windows.list);
    }

    pub fn push(&mut self, x: &X, bar: &Bar, stack: bool, now: f64) -> Result<()> {
        let a = &x.atoms;
        let time = x.time.get();
        let (new, old) = (&bar.windows, &self.applied);
        let tops = self.top_at.take_if(|at| *at <= now).is_some();
        if new == old && !stack && !tops {
            return Ok(());
        }
        for win in old.list.iter().filter(|win| new.list.iter().all(|other| other.id != win.id)) {
            x.ask(win.id, a._NET_CLOSE_WINDOW, [time, FROM_PAGER, 0, 0, 0])?;
            if let Some(client) = self.clients.get_mut(&win.id) {
                client.stale = true;
                client.quiet_until = now + CLOSE_MS;
            }
        }
        if new.desktop != old.desktop {
            x.ask(x.root, a._NET_CURRENT_DESKTOP, [new.desktop as u32, time, 0, 0, 0])?;
        }
        let mut applied = new.clone();
        let mut shown = false;
        for (i, win) in new.list.iter().enumerate() {
            let Some(before) = old.list.iter().find(|other| other.id == win.id) else { continue };
            let Some(client) = self.clients.get_mut(&win.id) else { continue };
            if win == before {
                continue;
            }
            if bar.is_moving_window() && client.moving_until > now {
                applied.list[i].place = before.place;
                continue;
            }
            client.ours = true;
            client.stale = true;
            client.quiet_until = now + SETTLE_MS;
            if win.hidden && !before.hidden {
                x.ask(win.id, a.WM_CHANGE_STATE, [ICONIC_STATE, 0, 0, 0, 0])?;
            }
            shown |= before.hidden && !win.hidden;
            if before.fullscreen && !win.fullscreen {
                set_state(x, win.id, false, [a._NET_WM_STATE_FULLSCREEN, 0])?;
            }
            if win.place != before.place {
                let maximized = [a._NET_WM_STATE_MAXIMIZED_HORZ, a._NET_WM_STATE_MAXIMIZED_VERT];
                let is_all = |place: Place| place.part == Some(Part::All);
                if is_all(win.place) {
                    client.target = None;
                    set_state(x, win.id, true, maximized)?;
                } else {
                    let was_all = is_all(before.place);
                    if was_all {
                        set_state(x, win.id, false, maximized)?;
                    }
                    let (from, to) = (before.place.rect, win.place.rect);
                    let resized = was_all || from.w != to.w || from.h != to.h;
                    let target = self.area.to_screen(to);
                    client.target = Some(target);
                    send_rect(x, win.id, target, client.borders, resized)?;
                    client.moving_until = if bar.is_moving_window() { now + MOVE_ANSWER_MS } else { 0.0 };
                }
            }
        }
        let current = |windows: &Windows| windows.current().map(|win| win.id);
        let activate = |id: WindowId| x.ask(id, a._NET_ACTIVE_WINDOW, [FROM_PAGER, time, 0, 0, 0]);
        let active = current(new);
        let others: Vec<&Win> = new.list.iter().filter(|win| win.desktop == new.desktop && !win.hidden).collect();
        if stack {
            let hidden = |id| old.list.iter().any(|win| win.id == id && win.hidden);
            for win in others.iter().rev().filter(|win| hidden(win.id) && Some(win.id) != active) {
                activate(win.id)?;
            }
            self.top_at = Some(now + STACK_GAP_MS);
        } else if let Some(id) = active
            && (tops || current(old) != active || new.desktop != old.desktop || shown)
        {
            activate(id)?;
        }
        if tops {
            for pair in others.windows(2) {
                put_below(x, pair[1].id, pair[0].id)?;
            }
        }
        if stack || tops || active != current(old) || new.desktop != old.desktop {
            self.active_from = now + SETTLE_MS;
            self.active_stale = true;
        }
        self.applied = applied;
        Ok(())
    }

    pub fn answer_overdue(&mut self, now: f64) {
        for client in self.clients.values_mut().filter(|client| client.moving_until <= now) {
            client.moving_until = 0.0;
        }
    }

    pub fn press_side_button(&self, x: &X, bar: &Bar, button: u8) -> Result<()> {
        let Some(win) = bar.windows.current() else { return Ok(()) };
        let visible = bar.windows.part_rect(Part::All);
        let at = self.area.to_screen(bar.windows.shown_rect(win).clipped(visible).centered(0.0));
        let from = x.conn.query_pointer(x.root)?.reply()?;
        let fake =
            |kind: u8, detail: u8, to: (i16, i16)| x.conn.xtest_fake_input(kind, detail, 0, x.root, to.0, to.1, 0);
        fake(MOTION_NOTIFY_EVENT, 0, (at.x as i16, at.y as i16))?;
        fake(BUTTON_PRESS_EVENT, button, (0, 0))?;
        fake(BUTTON_RELEASE_EVENT, button, (0, 0))?;
        fake(MOTION_NOTIFY_EVENT, 0, (from.root_x, from.root_y))?;
        Ok(())
    }

    pub fn resize(&mut self, bar: &mut Bar, area: Area, w: f64, h: f64, always_show_apps: bool) {
        let (windows, old) = (&mut bar.windows, self.area);
        for win in &mut windows.list {
            for place in std::iter::once(&mut win.place).chain(win.restore.as_mut()) {
                place.rect = area.to_bar(old.to_screen(place.rect));
            }
        }
        (self.applied.w, self.applied.h) = (w, h);
        (windows.w, windows.h, windows.always_show_apps) = (w, h, always_show_apps);
        self.applied.list.clone_from(&windows.list);
        windows.adapt();
        self.area = area;
    }
}

fn watch(x: &X, window: WindowId) -> Result<()> {
    let mask = EventMask::PROPERTY_CHANGE | EventMask::STRUCTURE_NOTIFY;
    x.conn.change_window_attributes(window, &ChangeWindowAttributesAux::new().event_mask(mask))?;
    Ok(())
}

fn set_state(x: &X, window: WindowId, on: bool, states: [Atom; 2]) -> Result<()> {
    x.ask(window, x.atoms._NET_WM_STATE, [u32::from(on), states[0], states[1], FROM_PAGER, 0])
}

fn send_rect(x: &X, window: WindowId, frame: Rect, borders: Rect, resized: bool) -> Result<()> {
    let client = grown(frame, borders, -1.0);
    let fields = if resized { 0xf00 } else { 0x300 };
    let flags = STATIC_GRAVITY | fields | (FROM_PAGER << 12);
    let px = |value: f64| value as i32 as u32;
    let data = [flags, px(client.x), px(client.y), px(client.w.max(1.0)), px(client.h.max(1.0))];
    x.ask(window, x.atoms._NET_MOVERESIZE_WINDOW, data)
}

fn put_below(x: &X, window: WindowId, sibling: WindowId) -> Result<()> {
    let event = ConfigureRequestEvent {
        response_type: CONFIGURE_REQUEST_EVENT,
        stack_mode: StackMode::BELOW,
        sequence: 0,
        parent: x.root,
        window,
        sibling,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        border_width: 0,
        value_mask: ConfigWindow::SIBLING | ConfigWindow::STACK_MODE,
    };
    x.conn.send_event(false, x.root, EventMask::SUBSTRUCTURE_REDIRECT, event)?;
    Ok(())
}

fn borders(x: &X, window: WindowId) -> Rect {
    let sides = |property| match x.numbers(window, property)[..] {
        [left, right, top, bottom, ..] => [left, right, top, bottom].map(f64::from),
        _ => [0.0; 4],
    };
    let frame = sides(x.atoms._NET_FRAME_EXTENTS);
    let shadow = sides(x.atoms._GTK_FRAME_EXTENTS);
    let [left, right, top, bottom] = std::array::from_fn(|i| frame[i] - shadow[i]);
    Rect { x: left, y: top, w: left + right, h: top + bottom }
}

fn grown(rect: Rect, by: Rect, times: f64) -> Rect {
    Rect { x: rect.x - by.x * times, y: rect.y - by.y * times, w: rect.w + by.w * times, h: rect.h + by.h * times }
}

fn differs(a: Rect, b: Rect) -> bool {
    [a.x - b.x, a.y - b.y, a.w - b.w, a.h - b.h].iter().any(|px| px.abs() > 1.0)
}

fn read_title(x: &X, window: WindowId) -> String {
    let title = x.text(window, x.atoms._NET_WM_NAME).or_else(|| x.text(window, AtomEnum::WM_NAME.into()));
    title.unwrap_or_default()
}

fn readable(class: &str) -> String {
    let name = class.rsplit('.').next().unwrap_or(class);
    let name = name.strip_prefix("Xfce4-").or_else(|| name.strip_prefix("xfce4-")).unwrap_or(name);
    let mut letters = name.chars();
    letters.next().map(|first| first.to_uppercase().chain(letters).collect()).unwrap_or_default()
}
