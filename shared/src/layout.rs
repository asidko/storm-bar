use crate::bar::{Bar, Target};
use crate::config::{DESKTOP_SCALE, ROW_PX};
use crate::taps::Button;
use crate::windows::Rect;

pub const BUTTONS: [Button; 4] = [Button::Home, Button::Multitasking, Button::Window, Button::Back];

const LINE_PX: f64 = 1.0;
const TITLE_MAX_PX: f64 = 32.0;
const TITLES_PADDING_PX: f64 = 4.0;
const ICON_MAX_PX: f64 = 32.0;
const ICON_GAP_PX: f64 = 4.0;
const BUTTON_REACH_PX: f64 = 8.0;

pub struct Layout {
    pub height: f64,
    pub buttons: [Rect; 4],
    pub cells: Vec<Rect>,
    pub titles: Vec<Rect>,
}

impl Layout {
    pub fn of(bar: &Bar, width: f64) -> Self {
        let columns = bar.windows.columns_by_app();
        let titles = bar.picked().and_then(|picked| columns.get(picked.column)).map_or(0, Vec::len);
        let row_shown = bar.row_shown();

        let title_px = TITLE_MAX_PX.min(((bar.windows.h - 3.0 * ROW_PX) / titles.max(1) as f64).floor());
        let titles_px = if titles > 0 { TITLES_PADDING_PX + titles as f64 * title_px } else { 0.0 };
        let row_top = titles_px + LINE_PX;
        let buttons_top = if row_shown { row_top + ROW_PX } else { LINE_PX };
        let button_w = width / 4.0;

        let titles = (0..titles)
            .map(|row| Rect {
                x: TITLES_PADDING_PX,
                y: row_top - (row + 1) as f64 * title_px,
                w: width - 2.0 * TITLES_PADDING_PX,
                h: title_px,
            })
            .collect();
        let above = bar.windows.column_above_button();
        let cells = if row_shown { columns.len() } else { 0 };
        let cells = (0..cells)
            .map(|i| {
                let (x, w) = cell(i, above, columns.len(), button_w);
                Rect { x, y: row_top, w, h: ROW_PX }
            })
            .collect();
        Self {
            height: buttons_top - LINE_PX + ROW_PX,
            buttons: std::array::from_fn(|i| Rect {
                x: i as f64 * button_w,
                y: buttons_top,
                w: button_w,
                h: ROW_PX - LINE_PX,
            }),
            cells,
            titles,
        }
    }

    pub fn icon(&self, column: usize) -> Rect {
        let cell = self.cells[column];
        let size = ICON_MAX_PX.min(cell.w - ICON_GAP_PX);
        cell.centered(size)
    }

    pub fn hit(&self, x: f64, y: f64) -> Option<Target> {
        let reach = if self.cells.is_empty() { 0.0 } else { BUTTON_REACH_PX };
        let index = |rects: &[Rect]| rects.iter().position(|rect| rect.contains(x, y));
        let button = index(&self.buttons.map(|rect| Rect { y: rect.y - reach, h: rect.h + reach, ..rect }));
        button
            .map(|i| Target::Button(BUTTONS[i]))
            .or_else(|| index(&self.cells).map(Target::Icon))
            .or_else(|| index(&self.titles).map(Target::Title))
    }
}

fn cell(index: usize, above: usize, count: usize, button_w: f64) -> (f64, f64) {
    if index < above {
        return (0.0, button_w);
    }
    let w = button_w.min(2.5 * button_w / ((count - above) as f64 - 0.5));
    (1.5 * button_w + ((index - above) as f64 - 0.5) * w, w)
}

pub struct Card {
    pub desktop: usize,
    pub picked: bool,
    pub line: f64,
    pub content: Rect,
    pub label: Rect,
}

pub struct Cards {
    pub scale: f64,
    pub list: Vec<Card>,
}

impl Cards {
    pub fn of(bar: &Bar, picked: usize) -> Self {
        const GAP: f64 = 16.0;
        const LINE: f64 = 2.0;
        const PICKED_LINE: f64 = 5.0;
        const LABEL_W: f64 = 40.0;
        const LABEL_H: f64 = 36.0;
        const LEFT: f64 = 38.0;

        let (w, area) = (bar.windows.w, bar.windows.area_height());
        let width = (w * DESKTOP_SCALE).ceil();
        let height = (area * DESKTOP_SCALE).floor();
        let others = bar.desktops.saturating_sub(1).max(1) as f64;
        let free = (area - 2.0 * (GAP + PICKED_LINE) - height) / others;
        let strip = free.min(height).floor() - LINE;
        let x = LEFT + (w - LEFT - width) / 2.0;

        let mut bottom = area - GAP;
        let list = (0..bar.desktops)
            .map(|desktop| {
                let is_picked = desktop == picked;
                let line = if is_picked { PICKED_LINE } else { LINE };
                let h = if is_picked { height } else { strip };
                let y = bottom - (line - LINE) - h;
                bottom = y - (line - LINE) - LINE;
                let content = Rect { x, y, w: width, h };
                let label = Rect { x: x - line - LABEL_W, y: y - line, w: LABEL_W + line, h: LABEL_H + 2.0 * line };
                Card { desktop, picked: is_picked, line, content, label }
            })
            .collect();
        Self { scale: width / w, list }
    }
}
