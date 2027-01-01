use std::collections::HashMap;

use storm_bar_shared::bar::Bar;
use storm_bar_shared::layout::{BUTTONS, Cards, Layout};
use storm_bar_shared::taps::Button;
use storm_bar_shared::windows::{Rect, WindowId};

use crate::paint::{BLACK, Canvas, Text, WHITE};
use crate::wm::Client;

type Clients = HashMap<WindowId, Client>;
type Line = &'static [(f32, f32)];

const HOME: &[Line] = &[&[(4., 11.5), (12., 4.), (20., 11.5), (20., 20.), (4., 20.), (4., 11.5)]];
const MULTITASKING: &[Line] =
    &[&[(8., 5.), (16., 5.), (16., 19.), (8., 19.), (8., 5.)], &[(4., 8.), (4., 16.)], &[(20., 8.), (20., 16.)]];
const WINDOW: &[Line] = &[&[(4., 5.), (20., 5.), (20., 19.), (4., 19.), (4., 5.)], &[(4., 9.5), (20., 9.5)]];
const BACK: &[Line] = &[&[(15., 5.), (8., 12.), (15., 19.)]];
const CROSS: &[Line] = &[&[(6., 6.), (18., 18.)], &[(18., 6.), (6., 18.)]];

const TEXT_PX: f64 = 13.0;

fn around(rect: Rect, px: f64) -> Rect {
    Rect { x: rect.x - px, y: rect.y - px, w: rect.w + 2.0 * px, h: rect.h + 2.0 * px }
}

pub fn bar(canvas: &mut Canvas, bar: &Bar, layout: &Layout, width: f64, margin: f64, clients: &Clients) {
    canvas.fill(Rect { x: 0.0, y: 0.0, w: width, h: layout.height + margin }, BLACK);
    canvas.fill(Rect { x: 0.0, y: 0.0, w: width, h: 1.0 }, WHITE);
    for (button, rect) in BUTTONS.into_iter().zip(layout.buttons) {
        let pressed = bar.pressed == Some(button);
        if pressed {
            canvas.fill(rect, WHITE);
        }
        let lines = match button {
            Button::Home => HOME,
            Button::Multitasking => MULTITASKING,
            Button::Window => WINDOW,
            Button::Back => BACK,
        };
        canvas.lines(lines, rect.centered(26.0), 2.0, if pressed { BLACK } else { WHITE });
    }
    titles(canvas, bar, layout, clients);
    let picked = bar.picked().map(|picked| picked.column);
    for column in (0..layout.cells.len()).filter(|column| Some(*column) != picked).chain(picked) {
        app(canvas, bar, layout, column, clients);
    }
}

fn titles(canvas: &mut Canvas, bar: &Bar, layout: &Layout, clients: &Clients) {
    let Some(picked) = bar.picked() else { return };
    let columns = bar.windows.columns_by_app();
    let Some(column) = columns.get(picked.column) else { return };
    for (row, (win, rect)) in column.iter().zip(&layout.titles).enumerate() {
        if row == picked.row && column.len() > 1 && !bar.is_closing() {
            canvas.frame(*rect, 3.0, 8.0, WHITE);
        }
        let Some(client) = clients.get(&win.id) else { continue };
        let middle = rect.y + rect.h / 2.0;
        let icon = Rect { x: rect.x + 9.0, y: middle - 8.0, w: 16.0, h: 16.0 };
        canvas.icon(client.icon.as_ref(), &client.name, icon);
        let right = rect.x + rect.w - 9.0;
        let mut x = icon.x + icon.w + 5.0;
        let number = client.number.to_string();
        let name = if client.number > 1 { format!("{} {number}", client.name) } else { client.name.clone() };
        for (text, bold) in [(name.as_str(), true), (client.title.as_str(), false)] {
            x += canvas.text(&Text { text, px: TEXT_PX, bold, color: WHITE }, x, middle, right - x) + 5.0;
        }
    }
}

fn app(canvas: &mut Canvas, bar: &Bar, layout: &Layout, column: usize, clients: &Clients) {
    let columns = bar.windows.columns_by_app();
    let Some((wins, client)) = columns.get(column).and_then(|wins| Some((wins, clients.get(&wins[0].id)?))) else {
        return;
    };
    let picked = bar.picked().is_some_and(|picked| picked.column == column);
    let mut tile = layout.icon(column);
    if picked {
        tile.y -= bar.carried_px;
        canvas.fill_round(around(tile, 6.0), 14.0, BLACK);
        canvas.frame(around(tile, 6.0), 4.0, 14.0, WHITE);
    }
    if picked && bar.is_closing() {
        canvas.fill_round(tile, 8.0, WHITE);
        canvas.lines(CROSS, tile, 2.0, BLACK);
        return;
    }
    canvas.icon(client.icon.as_ref(), &client.name, tile);
    if wins.len() > 1 {
        let count = wins.len().to_string();
        let text = Text { text: &count, px: 12.0, bold: true, color: BLACK };
        let w = (canvas.measure(&text) + 4.0).max(18.0);
        let badge = Rect { x: tile.x + tile.w + 6.0 - w, y: tile.y - 6.0, w, h: 18.0 };
        canvas.fill_round(badge, 9.0, BLACK);
        canvas.fill_round(around(badge, -2.0), 7.0, WHITE);
        canvas.text_centered(&text, badge);
    }
}

pub fn desktops(canvas: &mut Canvas, bar: &Bar, picked: usize, size: Rect, origin: (f64, f64), clients: &Clients) {
    canvas.fill(size, WHITE);
    let cards = Cards::of(bar, picked);
    let moved = |rect: Rect| Rect { x: rect.x + origin.0, y: rect.y + origin.1, ..rect };
    for card in cards.list.iter().filter(|card| !card.picked).chain(cards.list.iter().filter(|card| card.picked)) {
        let content = moved(card.content);
        let label = moved(card.label);
        let (paper, ink) = if card.picked { (BLACK, WHITE) } else { (WHITE, BLACK) };
        canvas.fill(around(content, card.line), BLACK);
        canvas.fill(content, WHITE);
        canvas.fill(label, BLACK);
        canvas.fill(around(label, -card.line), paper);
        let number = (card.desktop + 1).to_string();
        canvas.text_centered(&Text { text: &number, px: 20.0, bold: true, color: ink }, label);
        let wins = bar.windows.list.iter().rev().filter(|win| win.desktop == card.desktop && !win.hidden);
        for win in wins {
            if let Some(client) = clients.get(&win.id) {
                window(canvas, bar.windows.shown_rect(win), cards.scale, content, client);
            }
        }
    }
}

fn window(canvas: &mut Canvas, place: Rect, scale: f64, inside: Rect, client: &Client) {
    const HEADER: f64 = 20.0;
    let (x, y) = (inside.x + place.x * scale, inside.y + place.y * scale);
    let rect = Rect { x, y, w: place.w * scale, h: place.h * scale }.clipped(inside);
    if rect.w < 4.0 || rect.h < 4.0 {
        return;
    }
    canvas.fill(rect, BLACK);
    canvas.fill(around(rect, -2.0), WHITE);
    if rect.h < HEADER + 2.0 {
        return;
    }
    let middle = rect.y + 1.0 + HEADER / 2.0;
    canvas.fill(Rect { x: rect.x, y: rect.y + HEADER, w: rect.w, h: 2.0 }, BLACK);
    canvas.icon(client.icon.as_ref(), &client.name, Rect { x: rect.x + 5.0, y: middle - 7.0, w: 14.0, h: 14.0 });
    let text = Text { text: &client.name, px: 11.0, bold: true, color: BLACK };
    canvas.text(&text, rect.x + 23.0, middle, rect.w - 28.0);
}
