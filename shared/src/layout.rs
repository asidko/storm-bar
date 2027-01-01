use crate::bar::{Bar, Target, View};
use crate::config::{DESKTOP_SCALE, ROW_PX};
use crate::settings::{Control, Setting, Settings};
use crate::taps::Button;
use crate::windows::Rect;

pub const BUTTONS: [Button; 4] = [Button::Home, Button::Multitasking, Button::Window, Button::Back];

const TITLE_MAX_PX: f64 = 32.0;
const TITLES_PADDING_PX: f64 = 4.0;
const ICON_MAX_PX: f64 = 32.0;
const ICON_GAP_PX: f64 = 4.0;
const ROW_END_PX: f64 = 8.0;
const BUTTON_REACH_PX: f64 = 8.0;

const POPUP_MAX_PX: f64 = 372.0;
const POPUP_SIDE_PX: f64 = 5.0;
const POPUP_GAP_PX: f64 = 6.0;
const POPUP_PADDING_PX: f64 = 8.0;
const LINE_MAX_PX: f64 = 44.0;
const LINE_LEFT_PX: f64 = 8.0;
const LINE_RIGHT_PX: f64 = 4.0;
const SWITCH_PX: f64 = 58.0;
const STEP_PX: f64 = 40.0;
const STEP_TEXT_PX: f64 = 52.0;
const OPTION_PX: f64 = 20.0;
const LETTER_PX: f64 = 7.0;
pub const OPTIONS_SIDE_PX: f64 = 3.0;

pub struct Layout {
    pub height: f64,
    pub buttons: [Rect; 4],
    pub cells: Vec<Rect>,
    pub gear: Option<Rect>,
    pub titles: Vec<Rect>,
    pub popup: Option<Popup>,
}

pub struct Popup {
    pub rect: Rect,
    pub lines: Vec<Line>,
}

pub struct Line {
    pub setting: Setting,
    pub control: Control,
    pub rect: Rect,
    pub parts: Vec<Rect>,
}

impl Layout {
    pub fn of(bar: &Bar, width: f64) -> Self {
        let columns = bar.windows.columns_by_app();
        let titles = bar.picked().and_then(|picked| columns.get(picked.column)).map_or(0, Vec::len);
        let row_shown = bar.is_row_shown();

        let free = bar.windows.h - 3.0 * ROW_PX;
        let title_px = line_height(free, titles.max(1), TITLE_MAX_PX);
        let row_top = if titles > 0 { TITLES_PADDING_PX + titles as f64 * title_px } else { 0.0 };
        let buttons_top = if row_shown { row_top + ROW_PX } else { 0.0 };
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
        let cell = |index: usize| {
            let (x, w) = cell(index, above, columns.len(), button_w);
            Rect { x, y: row_top, w, h: ROW_PX }
        };
        let shown = if row_shown { columns.len() } else { 0 };
        Self {
            height: buttons_top + ROW_PX,
            buttons: std::array::from_fn(|i| Rect { x: i as f64 * button_w, y: buttons_top, w: button_w, h: ROW_PX }),
            cells: (0..shown).map(cell).collect(),
            gear: row_shown.then(|| cell(columns.len().max(above + 2))),
            titles,
            popup: (bar.view == Some(View::Settings)).then(|| Popup::of(&bar.settings, width, free)),
        }
    }

    pub fn hit(&self, x: f64, y: f64) -> Option<Target> {
        let reach = if self.gear.is_some() { BUTTON_REACH_PX } else { 0.0 };
        let index = |rects: &[Rect]| rects.iter().position(|rect| rect.contains(x, y));
        let button = index(&self.buttons.map(|rect| Rect { y: rect.y - reach, h: rect.h + reach, ..rect }));
        let popup = || {
            let popup = self.popup.as_ref().filter(|popup| popup.rect.contains(x, y))?;
            let setting = |line: &Line| Some(Target::Setting(line.setting, index(&line.parts)?));
            Some(popup.lines.iter().find_map(setting).unwrap_or(Target::Popup))
        };
        button
            .map(|i| Target::Button(BUTTONS[i]))
            .or_else(|| index(&self.cells).map(Target::Icon))
            .or_else(|| self.gear.filter(|rect| rect.contains(x, y)).map(|_| Target::Gear))
            .or_else(|| index(&self.titles).map(Target::Title))
            .or_else(popup)
    }
}

fn line_height(free: f64, count: usize, max: f64) -> f64 {
    max.min((free / count as f64).floor())
}

pub fn tile(cell: Rect) -> Rect {
    cell.centered(ICON_MAX_PX.min(cell.w - ICON_GAP_PX))
}

fn cell(index: usize, above: usize, apps: usize, button_w: f64) -> (f64, f64) {
    if index < above {
        return (0.0, button_w);
    }
    let cells = apps + 1 - above;
    let w = if cells > 3 { (2.5 * button_w - ROW_END_PX) / (cells as f64 - 0.5) } else { button_w };
    (1.5 * button_w + ((index - above) as f64 - 0.5) * w, w)
}

impl Popup {
    fn of(settings: &Settings, width: f64, free: f64) -> Self {
        let line_px = line_height(free - 2.0 * POPUP_PADDING_PX, Setting::ALL.len(), LINE_MAX_PX);
        let w = POPUP_MAX_PX.min(width - 2.0 * POPUP_SIDE_PX);
        let h = Setting::ALL.len() as f64 * line_px + 2.0 * POPUP_PADDING_PX;
        let rect = Rect { x: width - POPUP_SIDE_PX - w, y: -POPUP_GAP_PX - h, w, h };
        let left = rect.x + POPUP_PADDING_PX + LINE_LEFT_PX;
        let right = rect.x + w - POPUP_PADDING_PX - LINE_RIGHT_PX;
        let line = |(i, setting): (usize, Setting)| {
            let y = rect.y + POPUP_PADDING_PX + i as f64 * line_px;
            let control = settings.control(setting);
            let (sizes, end) = match &control {
                Control::Options { texts, .. } => {
                    let wide = |text: &&str| OPTION_PX + LETTER_PX * text.len() as f64;
                    (texts.iter().map(wide).collect(), right - OPTIONS_SIDE_PX)
                }
                Control::Switch(_) => (vec![SWITCH_PX], right),
                Control::Steps { .. } => (vec![STEP_PX, STEP_TEXT_PX, STEP_PX], right),
            };
            let mut x = end - sizes.iter().sum::<f64>();
            let mut parts = Vec::new();
            for w in sizes {
                parts.push(Rect { x, y, w, h: line_px });
                x += w;
            }
            if matches!(control, Control::Steps { .. }) {
                parts.remove(1);
            }
            Line { setting, control, rect: Rect { x: left, y, w: right - left, h: line_px }, parts }
        };
        Self { rect, lines: Setting::ALL.into_iter().enumerate().map(line).collect() }
    }
}

pub struct Card {
    pub desktop: usize,
    pub picked: bool,
    pub rect: Rect,
}

pub struct Cards {
    pub scale: f64,
    pub height: f64,
    pub list: Vec<Card>,
}

impl Cards {
    pub fn of(bar: &Bar, picked: usize) -> Self {
        const GAP: f64 = 16.0;
        const LINE: f64 = 2.0;
        const PICKED_LINE: f64 = 5.0;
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
                let picked = desktop == picked;
                let h = if picked { height } else { strip };
                let rect = Rect { x, y: bottom - h, w: width, h };
                bottom = rect.y - LINE;
                Card { desktop, picked, rect }
            })
            .collect();
        Self { scale: width / w, height, list }
    }
}
