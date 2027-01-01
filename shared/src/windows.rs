use crate::config::*;
use crate::gestures::{Direction, Position, QuickSlides, Travel};

pub type WindowId = u32;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Rect {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

impl Rect {
    pub fn contains(&self, x: f64, y: f64) -> bool {
        x >= self.x && x < self.x + self.w && y >= self.y && y < self.y + self.h
    }

    pub fn centered(&self, px: f64) -> Self {
        Self { x: self.x + (self.w - px) / 2.0, y: self.y + (self.h - px) / 2.0, w: px, h: px }
    }

    pub fn clipped(&self, outer: Self) -> Self {
        let (x, y) = (self.x.max(outer.x), self.y.max(outer.y));
        let (right, bottom) = ((self.x + self.w).min(outer.x + outer.w), (self.y + self.h).min(outer.y + outer.h));
        Self { x, y, w: right - x, h: bottom - y }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Part {
    All,
    Side(Direction),
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Place {
    pub rect: Rect,
    pub part: Option<Part>,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Window {
    pub id: WindowId,
    pub app: String,
    pub desktop: usize,
    pub hidden: bool,
    pub fullscreen: bool,
    pub place: Place,
    pub restore: Option<Place>,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Windows {
    pub w: f64,
    pub h: f64,
    pub always_show_apps: bool,
    pub desktop: usize,
    pub list: Vec<Window>,
}

impl Windows {
    pub fn bar_height(&self) -> f64 {
        ROW_PX * if self.always_show_apps { 2.0 } else { 1.0 }
    }

    pub fn area_height(&self) -> f64 {
        self.h - self.bar_height()
    }

    pub fn current(&self) -> Option<&Window> {
        self.current_index().map(|i| &self.list[i])
    }

    fn current_index(&self) -> Option<usize> {
        self.list.iter().position(|win| win.desktop == self.desktop && !win.hidden)
    }

    fn current_mut(&mut self) -> Option<&mut Window> {
        self.current_index().map(|i| &mut self.list[i])
    }

    fn get_mut(&mut self, id: WindowId) -> Option<&mut Window> {
        self.list.iter_mut().find(|win| win.id == id)
    }

    pub fn columns_by_app(&self) -> Vec<Vec<&Window>> {
        let current = self.current_index();
        let first = current.map(|i| &self.list[i]);
        let others = self.list.iter().enumerate().filter(|(i, _)| Some(*i) != current).map(|(_, win)| win);
        let mut columns: Vec<Vec<&Window>> = Vec::new();
        for win in first.into_iter().chain(others) {
            match columns.iter_mut().find(|column| column[0].app == win.app) {
                Some(column) => column.push(win),
                None => columns.push(vec![win]),
            }
        }
        if current.is_some() && columns.len() > 1 {
            columns.swap(0, 1);
        }
        columns
    }

    pub fn ids_by_app(&self) -> Vec<Vec<WindowId>> {
        self.columns_by_app().iter().map(|column| column.iter().map(|win| win.id).collect()).collect()
    }

    pub fn column_above_button(&self) -> usize {
        usize::from(self.current().is_some() && self.columns_by_app().len() > 1)
    }

    pub fn quick_slides(&self) -> Option<QuickSlides> {
        let columns = self.columns_by_app();
        let current = self.current().map(|win| win.id);
        let last_used_in = |column: usize| {
            let row = columns.get(column)?.iter().position(|win| Some(win.id) != current);
            Some(Position { column, row: row.unwrap_or(0) })
        };
        let button = self.column_above_button();
        Some(QuickSlides { up: last_used_in(button)?, left: last_used_in(button.saturating_sub(1))? })
    }

    pub fn id_at(&self, Position { column, row }: Position) -> Option<WindowId> {
        Some(self.columns_by_app().get(column)?.get(row)?.id)
    }

    pub fn focus(&mut self, id: WindowId) {
        let Some(i) = self.list.iter().position(|win| win.id == id) else { return };
        self.desktop = self.list[i].desktop;
        self.list[i].hidden = false;
        self.bring_to_front(i);
    }

    fn bring_to_front(&mut self, index: usize) {
        self.list[..=index].rotate_right(1);
    }

    pub fn keep_current_first(&mut self) {
        if let Some(i) = self.current_index() {
            self.bring_to_front(i);
        }
    }

    pub fn open_previous_app(&mut self) {
        let previous = self.quick_slides().and_then(|slides| self.id_at(slides.left));
        if let Some(id) = previous {
            self.focus(id);
        }
    }

    pub fn close(&mut self, id: WindowId) {
        self.list.retain(|win| win.id != id);
        self.keep_current_first();
    }

    pub fn close_app(&mut self, app: &str) {
        self.list.retain(|win| win.app != app);
        self.keep_current_first();
    }

    pub fn switch_desktop(&mut self, desktop: usize) {
        self.desktop = desktop;
        self.keep_current_first();
    }

    pub fn hide_current(&mut self) {
        if let Some(win) = self.current_mut() {
            win.hidden = true;
        }
    }

    pub fn show_desktop(&mut self) {
        let desktop = self.desktop;
        for win in self.list.iter_mut().filter(|win| win.desktop == desktop) {
            win.hidden = true;
        }
    }

    pub fn part_rect(&self, part: Part) -> Rect {
        let w = self.w;
        let h = self.area_height();
        let all = Rect { x: 0.0, y: 0.0, w, h };
        match part {
            Part::All => all,
            Part::Side(Direction::Up) => Rect { h: h / 2.0, ..all },
            Part::Side(Direction::Down) => Rect { y: h / 2.0, h: h / 2.0, ..all },
            Part::Side(Direction::Left) => Rect { w: w / 2.0, ..all },
            Part::Side(Direction::Right) => Rect { x: w / 2.0, w: w / 2.0, ..all },
        }
    }

    pub fn shown_rect(&self, win: &Window) -> Rect {
        if win.fullscreen { self.part_rect(Part::All) } else { win.place.rect }
    }

    fn lowest_top(&self) -> f64 {
        self.area_height() - KEEP_VISIBLE_PX
    }

    pub fn throw(&mut self, id: WindowId, side: Direction) {
        let part = Part::Side(side);
        let rect = self.part_rect(part);
        if let Some(win) = self.get_mut(id) {
            win.put(Place { rect, part: Some(part) }, None);
        }
    }

    pub fn toggle_maximize(&mut self) {
        let all = Place { rect: self.part_rect(Part::All), part: Some(Part::All) };
        let Some(win) = self.current_mut() else { return };
        if win.fullscreen {
            win.fullscreen = false;
        } else if win.place.part == Some(Part::All) {
            let before = win.restore.unwrap_or(Place { part: None, ..win.place });
            win.put(before, None);
        } else {
            let restore = win.restore.unwrap_or(win.place);
            win.put(all, Some(restore));
        }
    }

    fn tall_height(&self) -> f64 {
        (self.area_height() + ROW_PX) * TALL_PART
    }

    pub fn make_tall(&mut self) {
        let h = self.tall_height();
        let rect = Rect { x: 0.0, y: (self.area_height() - h) / 2.0, w: self.w, h };
        if let Some(win) = self.current_mut() {
            win.put(Place { rect, part: None }, None);
        }
    }

    pub fn cascade(&mut self) {
        let (w, h, desktop) = (self.w, self.tall_height(), self.desktop);
        let free = self.area_height() - h;
        let here = self.list.iter().filter(|win| win.desktop == desktop).count();
        let steps = here.min(CASCADE_MAX).saturating_sub(1).max(1);
        let step = free / steps as f64;
        for (i, win) in self.list.iter_mut().filter(|win| win.desktop == desktop).enumerate() {
            win.hidden = i >= CASCADE_MAX;
            if !win.hidden {
                let i = i as f64;
                let rect = Rect { x: i * CASCADE_SHIFT_PX, y: free - i * step, w, h };
                win.put(Place { rect, part: None }, None);
            }
        }
        self.keep_current_first();
    }

    pub fn move_by(&mut self, id: WindowId, by: Travel) {
        let (w, lowest_top) = (self.w, self.lowest_top());
        let Some(win) = self.get_mut(id) else { return };
        let from = win.place.rect;
        let rect = Rect {
            x: clamp(from.x + by.x, KEEP_VISIBLE_PX - from.w, w - KEEP_VISIBLE_PX),
            y: clamp(from.y + by.y, 0.0, lowest_top),
            ..from
        };
        win.put(Place { rect, part: None }, win.restore);
    }

    fn adapted(&self, place: Place) -> Place {
        let rect = match place.part {
            Some(part) => self.part_rect(part),
            None => Rect { y: place.rect.y.min(self.lowest_top()), ..place.rect },
        };
        Place { rect, ..place }
    }

    pub fn adapt(&mut self) {
        for i in 0..self.list.len() {
            self.list[i].place = self.adapted(self.list[i].place);
            self.list[i].restore = self.list[i].restore.map(|place| self.adapted(place));
        }
    }

    pub fn toggle_app_row(&mut self) {
        self.always_show_apps = !self.always_show_apps;
        self.adapt();
    }

    pub fn set_fullscreen(&mut self, id: WindowId, fullscreen: bool) {
        if let Some(win) = self.get_mut(id) {
            win.fullscreen = fullscreen;
        }
    }
}

impl Window {
    fn put(&mut self, place: Place, restore: Option<Place>) {
        self.place = place;
        self.restore = restore;
        self.fullscreen = false;
    }
}

fn clamp(value: f64, min: f64, max: f64) -> f64 {
    value.max(min).min(max)
}
