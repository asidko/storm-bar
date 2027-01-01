use crate::config::*;
use crate::gestures::{Direction, Picker, Point, Position, Stroke};
use crate::settings::{Setting, Settings};
use crate::taps::{Action, Button, TapCounter};
use crate::windows::{WindowId, Windows};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum View {
    Desktops { picked: usize },
    Apps { was_open: bool, picked: Option<Position> },
    Settings,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Target {
    Button(Button),
    Icon(usize),
    Title(usize),
    Gear,
    Popup,
    Setting(Setting, usize),
    Edge,
    Outside,
}

impl Target {
    fn priority(self) -> u8 {
        match self {
            Self::Button(_) | Self::Edge => 2,
            Self::Icon(_) | Self::Title(_) | Self::Gear | Self::Setting(..) => 1,
            Self::Popup | Self::Outside => 0,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Effect {
    Tick,
    Pulse,
    Back,
    Forward,
    Stack,
    SaveSettings,
}

enum Drag {
    Desktops(Picker),
    Apps(Picker, Vec<Vec<WindowId>>),
    Move(WindowId),
    Carry(String),
    Edge,
}

struct Touch {
    finger: u32,
    target: Target,
    stroke: Stroke,
    window: Option<WindowId>,
    offers_titles: bool,
    drag: Option<Drag>,
}

pub struct Bar {
    pub windows: Windows,
    pub settings: Settings,
    pub desktops: usize,
    pub view: Option<View>,
    pub pressed: Option<Button>,
    pub carried_px: f64,
    peeking: bool,
    hide_at: Option<f64>,
    taps: TapCounter,
    touch: Option<Touch>,
    effects: Vec<Effect>,
}

impl Bar {
    pub fn new(windows: Windows, desktops: usize, settings: Settings) -> Self {
        Self {
            windows,
            settings,
            desktops,
            view: None,
            pressed: None,
            carried_px: 0.0,
            peeking: false,
            hide_at: None,
            taps: TapCounter::default(),
            touch: None,
            effects: Vec::new(),
        }
    }

    pub fn take_effects(&mut self) -> Vec<Effect> {
        std::mem::take(&mut self.effects)
    }

    pub fn is_hidden(&self) -> bool {
        self.is_fullscreen() && self.view.is_none() && self.pressed.is_none() && !self.peeking
    }

    pub fn is_peeking(&self) -> bool {
        self.peeking
    }

    pub fn is_moving_window(&self) -> bool {
        matches!(self.touch, Some(Touch { drag: Some(Drag::Move(_)), .. }))
    }

    pub fn is_waiting_for_tap(&self) -> bool {
        self.taps.deadline().is_some()
    }

    pub fn is_touched(&self) -> bool {
        self.touch.is_some()
    }

    pub fn is_row_open(&self) -> bool {
        matches!(self.view, Some(View::Apps { .. } | View::Settings))
    }

    pub fn is_row_shown(&self) -> bool {
        self.windows.always_show_apps || self.is_row_open()
    }

    pub fn picked(&self) -> Option<Position> {
        match self.view {
            Some(View::Apps { picked, .. }) => picked,
            _ => None,
        }
    }

    pub fn is_closing(&self) -> bool {
        self.carried_px >= CLOSE_PX
    }

    pub fn deadline(&self) -> Option<f64> {
        [self.taps.deadline(), self.hide_at].into_iter().flatten().reduce(f64::min)
    }

    pub fn wake(&mut self, now: f64) {
        if self.taps.deadline().is_some_and(|at| at <= now) {
            self.end_wait();
        }
        if self.hide_at.is_some_and(|at| at <= now) {
            self.hide_at = None;
            self.peeking = false;
        }
    }

    pub fn press_elsewhere(&mut self) {
        if self.pressed.is_none() {
            self.end_wait();
        }
    }

    pub fn peek(&mut self, now: f64) {
        self.hide_at = Some(now + PEEK_MS);
        self.peeking = true;
    }

    fn keep(&mut self, now: f64) {
        if self.is_fullscreen() {
            self.peek(now);
        }
    }

    pub fn windows_changed(&mut self) {
        let uses_windows = self.touch.as_ref().is_some_and(|touch| {
            matches!(touch.target, Target::Icon(_) | Target::Title(_)) || matches!(touch.drag, Some(Drag::Apps(..)))
        });
        if uses_windows {
            self.stop();
        }
        if self.picked().is_some() {
            self.show_apps();
        }
    }

    pub fn down(&mut self, finger: u32, point: Point, target: Target) {
        if !matches!(target, Target::Button(_)) {
            self.press_elsewhere();
        }
        let taken = self
            .touch
            .as_ref()
            .is_some_and(|other| other.finger != finger && other.target.priority() >= target.priority());
        if taken || target == Target::Popup {
            return;
        }
        self.stop();
        let mut touch =
            Touch { finger, target, stroke: Stroke::new(point), window: None, offers_titles: false, drag: None };
        match target {
            Target::Button(button) => {
                self.effects.push(Effect::Tick);
                if let Some(action) = self.taps.press(button) {
                    self.run(action);
                }
                if button == Button::Multitasking {
                    self.show_apps();
                }
                self.pressed = Some(button);
            }
            Target::Icon(column) => {
                let columns = self.windows.columns_by_app();
                let Some(wins) = columns.get(column) else { return };
                let is_current = self.windows.current().map(|win| win.id) == Some(wins[0].id);
                touch.window = Some(wins[0].id);
                touch.offers_titles = self.picked().is_none() && wins.len() > 1 && is_current;
                self.show_picked(Position { column, row: 0 });
            }
            Target::Title(row) => {
                let Some(picked) = self.picked() else { return };
                let picked = Position { row, ..picked };
                touch.window = self.windows.id_at(picked);
                self.show_picked(picked);
            }
            Target::Gear => self.keep(point.t),
            _ => {}
        }
        self.touch = Some(touch);
    }

    pub fn moved(&mut self, finger: u32, point: Point) {
        let Some(mut touch) = self.touch.take_if(|touch| touch.finger == finger) else { return };
        touch.stroke.add(point);
        if touch.drag.is_some() {
            self.follow(&mut touch);
        } else if touch.stroke.reach() >= SWIPE_START_PX {
            touch.drag = self.start_drag(&touch, point.t);
        }
        self.touch = Some(touch);
    }

    pub fn up(&mut self, finger: u32, point: Point) {
        let moved = self.touch.as_ref().is_some_and(|touch| {
            let last = touch.stroke.last();
            touch.finger == finger && (last.x != point.x || last.y != point.y)
        });
        if moved {
            self.moved(finger, point);
        }
        let Some(mut touch) = self.touch.take_if(|touch| touch.finger == finger) else { return };
        let keeps_titles = touch.drag.is_none() && touch.stroke.reach() < SWIPE_START_PX && {
            self.tap(&touch, point.t);
            touch.offers_titles
        };
        if touch.drag.is_some() {
            self.lift(&mut touch, point.t);
        }
        self.end(&touch, keeps_titles, point.t);
    }

    fn stop(&mut self) {
        let Some(touch) = self.touch.take() else { return };
        self.carried_px = 0.0;
        if matches!(touch.target, Target::Button(_)) {
            self.end_wait();
            self.view = None;
        }
        self.end(&touch, false, touch.stroke.last().t);
    }

    fn end(&mut self, touch: &Touch, keeps_titles: bool, now: f64) {
        match touch.target {
            Target::Button(_) => {
                self.keep(now);
                self.pressed = None;
            }
            Target::Icon(_) | Target::Title(_) if !keeps_titles && self.view.is_some() => self.show_apps(),
            _ => {}
        }
    }

    fn tap(&mut self, touch: &Touch, now: f64) {
        match touch.target {
            Target::Button(Button::Back) if self.view.is_some() => self.view = None,
            Target::Button(_) => {
                for action in self.taps.tap(now).into_iter().flatten() {
                    self.run(action);
                }
            }
            Target::Icon(_) | Target::Title(_) if !touch.offers_titles => self.open(touch.window),
            Target::Gear if self.view == Some(View::Settings) => self.show_apps(),
            Target::Gear => self.view = Some(View::Settings),
            Target::Setting(setting, part) => self.change(setting, part),
            Target::Outside => self.view = None,
            _ => {}
        }
    }

    fn change(&mut self, setting: Setting, part: usize) {
        let before = self.settings.clone();
        self.settings.press(setting, part);
        if self.settings == before {
            return;
        }
        if setting == Setting::AlwaysShowApps {
            self.windows.toggle_app_row();
        }
        self.effects.extend([Effect::Tick, Effect::SaveSettings]);
    }

    fn start_drag(&mut self, touch: &Touch, now: f64) -> Option<Drag> {
        let stroke = &touch.stroke;
        match touch.target {
            Target::Button(button) => {
                self.end_wait();
                match button {
                    Button::Home => {
                        let picker = Picker::desktops(stroke, self.desktops, self.windows.desktop)?;
                        self.show_desktops(&picker);
                        Some(Drag::Desktops(picker))
                    }
                    Button::Multitasking => {
                        let ids = self.windows.ids_by_app();
                        let sizes = ids.iter().map(Vec::len).collect();
                        let button = self.windows.column_above_button();
                        let picker = Picker::apps(stroke, sizes, button, self.windows.quick_slides()?)?;
                        self.effects.push(Effect::Tick);
                        self.show_picked(picker.position());
                        Some(Drag::Apps(picker, ids))
                    }
                    Button::Window => {
                        let id = self.windows.current()?.id;
                        self.effects.push(Effect::Pulse);
                        self.view = None;
                        Some(Drag::Move(id))
                    }
                    Button::Back => None,
                }
            }
            Target::Icon(_) if stroke.total().direction() == Direction::Up => {
                let win = self.windows.list.iter().find(|win| Some(win.id) == touch.window)?;
                Some(Drag::Carry(win.app.clone()))
            }
            Target::Edge if stroke.is_swipe_up() => {
                self.peek(now);
                Some(Drag::Edge)
            }
            _ => None,
        }
    }

    fn follow(&mut self, touch: &mut Touch) {
        let stroke = &touch.stroke;
        match touch.drag.as_mut() {
            Some(Drag::Desktops(picker)) => {
                if picker.follow(stroke) {
                    self.show_desktops(picker);
                }
            }
            Some(Drag::Apps(picker, _)) => {
                if picker.follow(stroke) {
                    self.effects.push(Effect::Tick);
                    self.show_picked(picker.position());
                }
            }
            Some(Drag::Move(id)) => self.windows.move_by(*id, stroke.delta()),
            Some(Drag::Carry(_)) => self.carried_px = rise(stroke),
            Some(Drag::Edge) | None => {}
        }
    }

    fn lift(&mut self, touch: &mut Touch, now: f64) {
        let stroke = &touch.stroke;
        match touch.drag.as_mut() {
            Some(Drag::Desktops(picker)) => {
                picker.settle(stroke, now);
                self.windows.switch_desktop(picker.position().row);
                self.view = None;
            }
            Some(Drag::Apps(picker, ids)) => {
                picker.settle(stroke, now);
                let Position { column, row } = picker.position();
                self.open(Some(ids[column][row]));
            }
            Some(Drag::Move(id)) => {
                if let Some(side) = stroke.flick(now) {
                    self.effects.push(Effect::Tick);
                    self.windows.throw(*id, side);
                }
            }
            Some(Drag::Carry(app)) => {
                self.carried_px = 0.0;
                if rise(stroke) >= CLOSE_PX {
                    self.effects.push(Effect::Tick);
                    self.windows.close_app(app);
                    if self.windows.list.is_empty() {
                        self.view = None;
                    }
                }
            }
            Some(Drag::Edge) => self.peek(now),
            None => {}
        }
    }

    fn open(&mut self, id: Option<WindowId>) {
        if let Some(id) = id {
            self.windows.focus(id);
        }
        self.view = None;
    }

    fn show_desktops(&mut self, picker: &Picker) {
        self.effects.push(Effect::Tick);
        self.view = Some(View::Desktops { picked: picker.position().row });
    }

    fn show_picked(&mut self, picked: Position) {
        self.view = Some(View::Apps { was_open: false, picked: Some(picked) });
    }

    fn show_apps(&mut self) {
        let opens = !self.windows.always_show_apps;
        self.view = opens.then_some(View::Apps { was_open: self.view.is_some(), picked: None });
    }

    fn is_fullscreen(&self) -> bool {
        self.windows.current().is_some_and(|win| win.fullscreen)
    }

    fn end_wait(&mut self) {
        if let Some(action) = self.taps.end_wait() {
            self.run(action);
        }
    }

    fn run(&mut self, action: Action) {
        match action {
            Action::CloseViewOrHide if self.view.is_none() => self.windows.hide_current(),
            Action::CloseViewOrHide | Action::CloseView => self.view = None,
            Action::KeepCurrentFirst => self.windows.keep_current_first(),
            Action::ShowDesktop => self.windows.show_desktop(),
            Action::CloseAppsIfTheyWereOpen => {
                if matches!(self.view, Some(View::Apps { was_open: true, .. })) {
                    self.view = None;
                }
            }
            Action::OpenPreviousApp => {
                self.windows.open_previous_app();
                self.view = None;
            }
            Action::SwitchAppRow => {
                self.view = None;
                self.windows.toggle_app_row();
                self.settings.always_show_apps = self.windows.always_show_apps;
                self.effects.push(Effect::SaveSettings);
            }
            Action::ToggleMaximize => self.windows.toggle_maximize(),
            Action::MakeTall => self.windows.make_tall(),
            Action::Cascade => {
                self.windows.cascade();
                self.effects.push(Effect::Stack);
            }
            Action::Back => self.effects.push(Effect::Back),
            Action::Forward => self.effects.push(Effect::Forward),
        }
    }
}

fn rise(stroke: &Stroke) -> f64 {
    (stroke.origin().y - SWIPE_START_PX - stroke.last().y).max(0.0)
}
