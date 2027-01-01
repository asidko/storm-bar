use std::collections::HashMap;

use storm_bar_shared::bar::{Bar, View};
use storm_bar_shared::layout::{BUTTONS, Cards, Layout, Line, OPTIONS_SIDE_PX, tile};
use storm_bar_shared::settings::Control;
use storm_bar_shared::taps::Button;
use storm_bar_shared::windows::{Rect, WindowId};

use crate::look::Look;
use crate::paint::{Canvas, Radii, Shadow, Text, around, faded, rgb};
use crate::wm::Client;

type Clients = HashMap<WindowId, Client>;

const HOME: &str = "M4 10.9 Q4 10 4.7 9.4 L10.7 4.3 Q12 3.2 13.3 4.3 L19.3 9.4 Q20 10 20 10.9 L20 17.5 Q20 20 17.5 20 L6.5 20 Q4 20 4 17.5 Z M9.5 16 L14.5 16";
const MULTITASKING: &str = "M9.5 4.5 L14.5 4.5 Q16.5 4.5 16.5 6.5 L16.5 17.5 Q16.5 19.5 14.5 19.5 L9.5 19.5 Q7.5 19.5 7.5 17.5 L7.5 6.5 Q7.5 4.5 9.5 4.5 Z M3.5 8.5 L3.5 15.5 M20.5 8.5 L20.5 15.5";
const WINDOW: &str = "M6.5 4.5 L17.5 4.5 Q20.5 4.5 20.5 7.5 L20.5 16.5 Q20.5 19.5 17.5 19.5 L6.5 19.5 Q3.5 19.5 3.5 16.5 L3.5 7.5 Q3.5 4.5 6.5 4.5 Z M3.5 9.5 L20.5 9.5";
const BACK: &str = "M14.5 5.5 L8 12 L14.5 18.5";
const GEAR: &str = "M10.2 5.3 L10.4 2.9 L13.6 2.9 L13.8 5.3 L15.4 6 L17.3 4.5 L19.5 6.7 L18 8.6 L18.7 10.2 L21.1 10.4 L21.1 13.6 L18.7 13.8 L18 15.4 L19.5 17.3 L17.3 19.5 L15.4 18 L13.8 18.7 L13.6 21.1 L10.4 21.1 L10.2 18.7 L8.6 18 L6.7 19.5 L4.5 17.3 L6 15.4 L5.3 13.8 L2.9 13.6 L2.9 10.4 L5.3 10.2 L6 8.6 L4.5 6.7 L6.7 4.5 L8.6 6 Z M15 12 Q15 13.2 14.1 14.1 Q13.2 15 12 15 Q10.8 15 9.9 14.1 Q9 13.2 9 12 Q9 10.8 9.9 9.9 Q10.8 9 12 9 Q13.2 9 14.1 9.9 Q15 10.8 15 12 Z";
const CROSS: &str = "M6 6 L18 18 M18 6 L6 18";
const LESS: &str = "M6 12 L18 12";
const MORE: &str = "M6 12 L18 12 M12 6 L12 18";

pub const HEADROOM_PX: f64 = 28.0;
const CAPSULE_SIDE_PX: f64 = 5.0;
const CAPSULE_RADIUS: f64 = 21.0;
const SHEET_RADIUS: f64 = 24.0;
const GAP_PX: f64 = 7.0;

const FLOAT: Shadow = Shadow { down: 8.0, blur: 24.0, hex: 0x0a1028, alpha: 0.22 };
const LENS: Shadow = Shadow { down: 2.0, blur: 8.0, hex: 0x0a1028, alpha: 0.18 };
const KNOB: Shadow = Shadow { down: 1.0, blur: 4.0, hex: 0x0a1028, alpha: 0.3 };
const SHEET: Shadow = Shadow { down: -6.0, blur: 22.0, hex: 0x1e0a1a, alpha: 0.24 };
const POPUP: Shadow = Shadow { down: 8.0, blur: 30.0, hex: 0x0a0814, alpha: 0.3 };
const CARD: Shadow = Shadow { down: -2.0, blur: 16.0, hex: 0x0a1028, alpha: 0.28 };
const PICKED_CARD: Shadow = Shadow { down: 14.0, blur: 36.0, hex: 0x0a1028, alpha: 0.35 };
const SMALL_WINDOW: Shadow = Shadow { down: 3.0, blur: 9.0, hex: 0x0a1028, alpha: 0.2 };

const PAPER: u32 = 0xffffff;

pub struct Panel<'a> {
    pub bar: &'a Bar,
    pub layout: &'a Layout,
    pub look: Look,
    pub clients: &'a Clients,
    pub width: f64,
    pub margin: f64,
    pub strip: bool,
}

#[derive(PartialEq)]
pub struct Ground {
    picture: (u16, u16),
    scale: f64,
    look: Look,
    size: (f64, f64),
    margin: f64,
    strip: bool,
    over_desktops: bool,
    buttons: Rect,
    gear: Option<Rect>,
    popup: Option<Rect>,
}

impl Panel<'_> {
    pub fn ground(&self, picture: (u16, u16), scale: f64) -> Ground {
        Ground {
            picture,
            scale,
            look: self.look,
            size: (self.width, self.layout.height),
            margin: self.margin,
            strip: self.strip,
            over_desktops: self.is_over_desktops(),
            buttons: self.layout.buttons[0],
            gear: self.layout.gear,
            popup: self.layout.popup.as_ref().map(|popup| popup.rect),
        }
    }

    fn is_over_desktops(&self) -> bool {
        matches!(self.bar.view, Some(View::Desktops { .. }))
    }

    pub fn draw_ground(&self, canvas: &mut Canvas) {
        if self.look.floats {
            self.capsules(canvas);
        } else {
            let rect = Rect { x: 0.0, y: 0.0, w: self.width, h: self.layout.height + self.margin };
            self.sheet(
                canvas,
                rect,
                [SHEET_RADIUS, SHEET_RADIUS, 0.0, 0.0],
                (!self.is_over_desktops()).then_some(&SHEET),
            );
        }
        match &self.layout.popup {
            Some(popup) if self.look.floats => self.glass(canvas, popup.rect),
            Some(popup) => self.sheet(canvas, popup.rect, [SHEET_RADIUS; 4], Some(&POPUP)),
            None => {}
        }
    }

    pub fn draw(&self, canvas: &mut Canvas) {
        for line in self.layout.popup.iter().flat_map(|popup| &popup.lines) {
            self.setting(canvas, line);
        }
        self.buttons(canvas);
        self.titles(canvas);
        let picked = self.bar.picked().map(|picked| picked.column);
        for column in (0..self.layout.cells.len()).filter(|column| Some(*column) != picked).chain(picked) {
            self.app(canvas, column);
        }
        self.gear(canvas);
    }

    fn capsules(&self, canvas: &mut Canvas) {
        let layout = self.layout;
        if self.strip {
            let h = self.bar.windows.bar_height();
            let strip = Rect { x: 0.0, y: layout.height - h, w: self.width, h: h + self.margin };
            canvas.fill(strip, 0.0, self.look.sheet);
        }
        let capsule = |y: f64, h: f64| Rect { x: CAPSULE_SIDE_PX, y, w: self.width - 2.0 * CAPSULE_SIDE_PX, h };
        self.glass(canvas, capsule(layout.buttons[0].y + 2.0, 41.0));
        if let Some(gear) = layout.gear {
            if gear.y > 0.0 {
                self.glass(canvas, capsule(0.0, gear.y + 1.0));
            }
            self.glass(canvas, capsule(gear.y + 3.0, gear.h - 6.0));
        }
    }

    fn glass(&self, canvas: &mut Canvas, rect: Rect) {
        let look = self.look;
        if look.eink {
            canvas.fill(around(rect, 2.0), CAPSULE_RADIUS + 2.0, look.sheet);
            canvas.frame(rect, 1.5, CAPSULE_RADIUS, look.edge);
        } else if look.blends {
            canvas.shadow(rect, CAPSULE_RADIUS, &FLOAT);
            canvas.replace(rect, CAPSULE_RADIUS, rgb(0xf6f9fe, 0.92), rgb(0xdee6f2, 0.88));
            canvas.shine(rect, CAPSULE_RADIUS, rgb(0xffffff, 0.93), look.edge);
        } else {
            canvas.replace(rect, CAPSULE_RADIUS, rgb(0xfafbfe, 1.0), rgb(0xe2e8f1, 1.0));
            canvas.frame(rect, 1.0, CAPSULE_RADIUS, look.edge);
        }
    }

    fn sheet(&self, canvas: &mut Canvas, rect: Rect, radii: [f64; 4], shadow: Option<&Shadow>) {
        let look = self.look;
        if look.eink {
            canvas.fill(
                around(rect, 2.0),
                Radii(radii.map(|radius| if radius > 0.0 { radius + 2.0 } else { 0.0 })),
                look.edge,
            );
        } else {
            if let Some(shadow) = shadow.filter(|_| look.blends) {
                canvas.shadow(rect, SHEET_RADIUS, shadow);
            }
            canvas.fill(rect, Radii(radii), look.edge);
        }
        let top = if look.eink { 0.0 } else { 1.0 };
        canvas.fill(Rect { y: rect.y + top, h: rect.h - top, ..rect }, Radii(radii), look.sheet);
    }

    fn buttons(&self, canvas: &mut Canvas) {
        let look = self.look;
        let pressed = self.bar.pressed.and_then(|pressed| BUTTONS.iter().position(|button| *button == pressed));
        for (i, rect) in self.layout.buttons.into_iter().enumerate() {
            let is_pressed = pressed == Some(i);
            if !look.floats {
                self.key(canvas, i, rect, pressed);
            } else if is_pressed {
                let half = if look.eink { 17.5 } else { (rect.w / 2.0 - 9.0).min(32.0) };
                let lens = Rect { x: rect.x + rect.w / 2.0 - half, y: rect.y + 5.0, w: 2.0 * half, h: 35.0 };
                if look.eink {
                    canvas.fill(lens, 18.0, look.ink);
                } else {
                    pick(canvas, look, lens, 18.0);
                }
            }
            let color = match (is_pressed, look.floats && !look.eink) {
                (false, _) => look.ink,
                (true, true) => look.accent,
                (true, false) => look.on_accent,
            };
            let filled = !look.floats && BUTTONS[i] != Button::Back && !(look.eink && is_pressed);
            let line = if look.floats { 1.9 } else { 2.3 };
            let picture = match BUTTONS[i] {
                Button::Home => HOME,
                Button::Multitasking => MULTITASKING,
                Button::Window => WINDOW,
                Button::Back => BACK,
            };
            let middle = Rect { h: rect.h - if look.floats { 3.0 } else { 0.0 }, ..rect };
            canvas.picture(picture, middle.centered(24.0), line, color, filled.then_some(look.icon_fill));
        }
    }

    fn key(&self, canvas: &mut Canvas, i: usize, rect: Rect, pressed: Option<usize>) {
        let (first, last) = (i == 0, i + 1 == BUTTONS.len());
        let is_pressed = pressed == Some(i);
        let side = |at_edge: bool, neighbor: Option<usize>| match (is_pressed, at_edge) {
            (true, _) if first || last => 6.0,
            (true, _) => -4.0,
            (false, true) => 8.0,
            (false, false) if neighbor.is_some() && neighbor == pressed => 8.0,
            (false, false) => 2.0,
        };
        let (left, right) = (side(first, i.checked_sub(1)), side(last, Some(i + 1)));
        let tile = Rect { x: rect.x + left, y: rect.y + 4.0, w: rect.w - left - right, h: rect.h - 9.0 };
        let corner = |outer: bool| if outer { 19.0 } else { 9.0 };
        let (radii, color) = if is_pressed {
            (Radii::from(20.0), self.look.accent)
        } else {
            (Radii([corner(first), corner(last), corner(last), corner(first)]), self.look.key)
        };
        canvas.fill(tile, radii, color);
    }

    fn titles(&self, canvas: &mut Canvas) {
        let look = self.look;
        let Some(picked) = self.bar.picked() else { return };
        let columns = self.bar.windows.columns_by_app();
        let Some(column) = columns.get(picked.column) else { return };
        let count = column.len();
        let opacity = if self.bar.is_closing() { 0.45 } else { 1.0 };
        for (row, (win, rect)) in column.iter().zip(&self.layout.titles).enumerate() {
            let is_picked = row == picked.row;
            let stands_out = is_picked && count > 1 && !self.bar.is_closing();
            let line = Rect { x: rect.x + 4.0, w: rect.w - 8.0, ..*rect };
            let lower = Rect { y: line.y + 2.0, h: line.h - 4.0, ..line };
            if stands_out {
                pick(canvas, look, if look.floats { line } else { lower }, 17.0);
            } else if !look.floats {
                let top = if row + 1 == count { 17.0 } else { 7.0 };
                let bottom = if count == 1 { 17.0 } else { 7.0 };
                canvas.fill(lower, Radii([top, top, bottom, bottom]), faded(look.key, opacity));
            }
            let Some(client) = self.clients.get(&win.id) else { continue };
            let color = faded(if stands_out { look.on_pick() } else { look.ink }, opacity);
            let middle = rect.y + rect.h / 2.0;
            let icon = Rect { x: rect.x + 10.0, y: middle - 9.0, w: 18.0, h: 18.0 };
            canvas.icon(client.icon.as_ref(), &client.name, icon, look.contour(), opacity);
            if stands_out && look.floats && look.eink {
                let dot = Rect { x: rect.x + rect.w - 23.0, y: middle - 4.0, w: 8.0, h: 8.0 };
                canvas.fill(dot, 4.0, look.ink);
            }
            let number = client.number.to_string();
            let number = if client.number > 1 { number.as_str() } else { "" };
            let (weight, soft) = if look.eink { (500, 1.0) } else { (400, if is_picked { 1.0 } else { 0.75 }) };
            let right = rect.x + rect.w - 10.0 - if look.floats && look.eink { 20.0 } else { 0.0 };
            let mut x = icon.x + icon.w + GAP_PX;
            for (text, weight, color) in
                [(client.name.as_str(), 600, color), (number, 600, color), (&client.title, weight, faded(color, soft))]
            {
                let w = canvas.text(&Text { text, px: 13.0, weight, color }, x, middle, right - x);
                x += if w > 0.0 { w + GAP_PX } else { 0.0 };
            }
        }
    }

    fn app(&self, canvas: &mut Canvas, column: usize) {
        let look = self.look;
        let columns = self.bar.windows.columns_by_app();
        let (Some(wins), Some(cell)) = (columns.get(column), self.layout.cells.get(column)) else { return };
        let Some(client) = self.clients.get(&wins[0].id) else { return };
        let is_picked = self.bar.picked().is_some_and(|picked| picked.column == column);
        let closing = is_picked && self.bar.is_closing();
        self.app_tile(canvas, *cell, is_picked && !closing);

        let mut tile = tile(*cell);
        if is_picked {
            tile.y = (tile.y - self.bar.carried_px).max(4.0 - HEADROOM_PX);
        }
        if closing {
            canvas.fill(tile, if look.floats { tile.w / 2.0 } else { 11.0 }, look.accent);
            canvas.picture(CROSS, tile.centered((tile.w * 0.7).min(22.0)), 3.0, look.on_accent, None);
            return;
        }
        let size = match (look.floats, look.eink) {
            (false, _) => 0.82,
            (true, true) if !is_picked => 0.84,
            _ => 1.0,
        };
        canvas.icon(client.icon.as_ref(), &client.name, tile.centered(tile.w * size), look.contour(), 1.0);
        if wins.len() > 1 {
            let count = wins.len().to_string();
            let on_badge = if look.floats { rgb(PAPER, 1.0) } else { look.sheet };
            let text = Text { text: &count, px: 11.0, weight: 700, color: on_badge };
            let w = canvas.measure(&text).max(17.0);
            let up = if look.floats { 4.0 } else { 6.0 };
            let badge = Rect { x: tile.x + tile.w + 6.0 - w, y: tile.y - up, w, h: 17.0 };
            if look.eink || !look.floats {
                canvas.fill(around(badge, 2.0), 11.0, on_badge);
            }
            canvas.fill(badge, 9.0, look.ink);
            canvas.text_centered(&text, badge);
        }
    }

    fn app_tile(&self, canvas: &mut Canvas, cell: Rect, picked: bool) {
        if self.look.floats {
            if picked {
                let wide = cell.centered((cell.w + 4.0).min(40.0));
                let h = wide.w / 1.05;
                let lens = Rect { y: wide.y + (wide.h - h) / 2.0, h, ..wide };
                pick(canvas, self.look, lens, 0.32 * lens.w);
            }
            return;
        }
        let tile = cell.centered((cell.w - 2.0).min(40.0));
        if picked {
            pick(canvas, self.look, tile, 0.32 * tile.w);
        } else {
            canvas.fill(tile, 0.32 * tile.w, self.look.key);
        }
    }

    fn gear(&self, canvas: &mut Canvas) {
        let look = self.look;
        let Some(cell) = self.layout.gear else { return };
        let picked = self.layout.popup.is_some();
        if !look.floats {
            self.app_tile(canvas, cell, picked);
        } else if picked {
            let w = cell.w.min(34.0);
            pick(canvas, look, cell.centered(w), w / 2.0);
        }
        let color = if picked && !look.floats { look.on_pick() } else { look.ink };
        canvas.picture(GEAR, cell.centered(tile(cell).w * 0.75), 2.0, color, None);
    }

    fn setting(&self, canvas: &mut Canvas, line: &Line) {
        let look = self.look;
        let Rect { x, y, h, .. } = line.rect;
        let middle = y + h / 2.0;
        canvas.text(
            &Text { text: line.setting.label(), px: 14.0, weight: 500, color: look.ink },
            x,
            middle,
            line.rect.w,
        );
        let (Some(first), Some(last)) = (line.parts.first(), line.parts.last()) else { return };
        match &line.control {
            Control::Options { texts, chosen } => {
                let left = first.x - OPTIONS_SIDE_PX;
                let all = Rect { x: left, y: y + 5.0, w: last.x + last.w + OPTIONS_SIDE_PX - left, h: h - 10.0 };
                self.groove(canvas, all, 17.0, look.key, 1.0);
                for (i, (text, part)) in texts.iter().zip(&line.parts).enumerate() {
                    let is_chosen = i == *chosen;
                    if is_chosen {
                        canvas.fill(Rect { y: y + 8.0, h: h - 16.0, ..*part }, 14.0, look.accent);
                    }
                    let color = if is_chosen { look.on_accent } else { look.ink };
                    canvas.text_centered(&Text { text, px: 13.0, weight: 600, color }, *part);
                }
            }
            Control::Switch(on) => {
                let track = Rect { x: first.x + 5.0, y: middle - 14.0, w: 48.0, h: 28.0 };
                self.groove(canvas, track, 14.0, if *on { look.accent } else { look.key }, 1.0);
                let knob = Rect { x: first.x + if *on { 29.0 } else { 9.0 }, y: middle - 10.0, w: 20.0, h: 20.0 };
                if !look.eink {
                    canvas.shadow(knob, 10.0, &KNOB);
                }
                canvas.fill(knob, 10.0, if look.eink && *on { look.on_accent } else { look.knob });
            }
            Control::Steps { text, less, more } => {
                for (part, picture, works) in [(first, LESS, less.is_some()), (last, MORE, more.is_some())] {
                    let opacity = if works { 1.0 } else { 0.35 };
                    self.groove(canvas, part.centered(32.0), 16.0, look.key, opacity);
                    canvas.picture(picture, part.centered(18.0), 2.5, faded(look.ink, opacity), None);
                }
                let between = Rect { x: first.x + first.w, w: last.x - first.x - first.w, ..line.rect };
                canvas.text_centered(&Text { text, px: 14.0, weight: 600, color: look.ink }, between);
            }
        }
    }

    fn groove(&self, canvas: &mut Canvas, rect: Rect, radius: f64, color: tiny_skia::Color, opacity: f32) {
        canvas.fill(rect, radius, faded(color, opacity));
        if self.look.eink {
            canvas.frame(rect, 1.5, radius, faded(self.look.ink, opacity));
        }
    }
}

fn pick(canvas: &mut Canvas, look: Look, rect: Rect, radius: f64) {
    match (look.floats, look.eink) {
        (true, false) => {
            canvas.shadow(rect, radius, &LENS);
            canvas.fill(rect, radius, rgb(PAPER, 1.0));
        }
        (true, true) => canvas.fill(rect, radius, rgb(0xd4d4d4, 1.0)),
        (false, false) => canvas.fill(rect, radius, look.accent),
        (false, true) => {
            canvas.fill(rect, radius, look.sheet);
            canvas.frame(rect, 3.0, radius, look.ink);
        }
    }
}

pub fn desktops(canvas: &mut Canvas, bar: &Bar, picked: usize, look: Look, origin: (f64, f64), clients: &Clients) {
    canvas.fill_all(look.sheet);
    let cards = Cards::of(bar, picked);
    for card in cards.list.iter().rev().filter(|card| !card.picked).chain(cards.list.iter().filter(|card| card.picked))
    {
        let strip = Rect { x: card.rect.x + origin.0, y: card.rect.y + origin.1, ..card.rect };
        number(canvas, look, card.desktop + 1, card.picked, strip);
        let small = if look.floats && !card.picked { 0.88 } else { 1.0 };
        let (w, h) = if look.floats { (strip.w * small, cards.height * small) } else { (strip.w, strip.h) };
        let rect = Rect { x: strip.x + (strip.w - w) / 2.0, y: strip.y, w, h };
        let radius = match (look.floats, card.picked) {
            (true, _) => 18.0 * small,
            (false, true) => 26.0,
            (false, false) => 9.0,
        };
        if look.eink && card.picked {
            canvas.fill(around(rect, 6.0), radius + 6.0, look.ink);
            canvas.fill(around(rect, 3.0), radius + 3.0, look.sheet);
        } else if look.floats && !look.eink {
            canvas.shadow(rect, radius, if card.picked { &PICKED_CARD } else { &CARD });
            if card.picked {
                canvas.fill(around(rect, 4.0), radius + 4.0, rgb(PAPER, 1.0));
            }
        }
        let is_front = card.picked || card.desktop == 0;
        let visible = Rect { h: if is_front { h } else { h.min(strip.h + 2.0 * radius) }, ..rect };
        canvas.inside(visible, radius, |canvas| {
            canvas.fill_all(look.desktop);
            let wins = bar.windows.list.iter().rev().filter(|win| win.desktop == card.desktop && !win.hidden);
            for win in wins {
                if let Some(client) = clients.get(&win.id) {
                    small_window(canvas, look, bar.windows.shown_rect(win), cards.scale * small, rect, client);
                }
            }
        });
        if look.eink {
            canvas.frame(rect, 2.0, radius, look.ink);
        }
    }
    canvas.fill_below(origin.1 + bar.windows.area_height(), look.sheet);
}

fn number(canvas: &mut Canvas, look: Look, number: usize, picked: bool, card: Rect) {
    let (gap, size, radius, px) = if look.floats { (12.0, 32.0, 16.0, 15.0) } else { (8.0, 36.0, 12.0, 16.0) };
    let rect = Rect { x: card.x - gap - size, y: card.y, w: size, h: size };
    let mut color = look.ink;
    if !look.floats || (picked && look.eink) {
        canvas.fill(rect, radius, if picked { look.accent } else { look.key });
        color = if picked { look.on_accent } else { look.ink };
    } else if picked {
        pick(canvas, look, rect, radius);
        color = look.on_pick();
    }
    canvas.text_centered(&Text { text: &number.to_string(), px, weight: 600, color }, rect);
}

fn small_window(canvas: &mut Canvas, look: Look, place: Rect, scale: f64, card: Rect, client: &Client) {
    const HEADER_PX: f64 = 22.0;
    let (x, y) = (card.x + place.x * scale, card.y + place.y * scale);
    let rect = Rect { x, y, w: place.w * scale, h: place.h * scale };
    if rect.w < 4.0 || rect.h < 4.0 {
        return;
    }
    let radius = 6.0;
    if !look.eink {
        canvas.shadow(rect, radius, &SMALL_WINDOW);
    }
    canvas.fill(rect, radius, look.window);
    let (line, color) = if look.eink { (2.0, look.ink) } else { (0.5, faded(look.ink, 0.2)) };
    canvas.frame(rect, line, radius, color);
    if rect.h < HEADER_PX {
        return;
    }
    let middle = rect.y + 1.0 + HEADER_PX / 2.0;
    let icon = Rect { x: rect.x + 7.0, y: middle - 7.0, w: 14.0, h: 14.0 };
    canvas.icon(client.icon.as_ref(), &client.name, icon, look.contour(), 1.0);
    let text = Text { text: &client.name, px: 11.0, weight: 600, color: look.ink };
    canvas.text(&text, rect.x + 26.0, middle, rect.w - 32.0);
}
