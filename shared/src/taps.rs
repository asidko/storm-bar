use crate::config::TAP_WAIT_MS;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Button {
    Home,
    Multitasking,
    Window,
    Back,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Action {
    CloseViewOrHide,
    KeepCurrentFirst,
    ShowDesktop,
    CloseAppsIfTheyWereOpen,
    OpenPreviousApp,
    SwitchAppRow,
    CloseView,
    ToggleMaximize,
    MakeTall,
    Cascade,
    Back,
    Forward,
}

struct Tap {
    now: Option<Action>,
    later: Option<Action>,
}

const fn tap(now: Option<Action>, later: Option<Action>) -> Tap {
    Tap { now, later }
}

const fn after_wait(action: Action) -> Tap {
    tap(Some(Action::CloseView), Some(action))
}

const HOME: [Tap; 2] =
    [tap(Some(Action::CloseViewOrHide), Some(Action::KeepCurrentFirst)), tap(Some(Action::ShowDesktop), None)];
const MULTITASKING: [Tap; 3] = [
    tap(Some(Action::CloseAppsIfTheyWereOpen), None),
    tap(None, Some(Action::OpenPreviousApp)),
    tap(Some(Action::SwitchAppRow), None),
];
const WINDOW: [Tap; 3] =
    [after_wait(Action::ToggleMaximize), after_wait(Action::MakeTall), after_wait(Action::Cascade)];
const BACK: [Tap; 2] = [after_wait(Action::Back), after_wait(Action::Forward)];

impl Button {
    fn taps(self) -> &'static [Tap] {
        match self {
            Self::Home => &HOME,
            Self::Multitasking => &MULTITASKING,
            Self::Window => &WINDOW,
            Self::Back => &BACK,
        }
    }
}

#[derive(Default)]
pub struct TapCounter {
    button: Option<Button>,
    count: usize,
    later: Option<Action>,
    deadline: Option<f64>,
}

impl TapCounter {
    pub fn deadline(&self) -> Option<f64> {
        self.deadline
    }

    #[must_use]
    pub fn press(&mut self, button: Button) -> Option<Action> {
        let ended = if self.button == Some(button) { None } else { self.end_wait() };
        self.deadline = None;
        self.button = Some(button);
        ended
    }

    #[must_use]
    pub fn tap(&mut self, now: f64) -> [Option<Action>; 2] {
        let Some(button) = self.button else { return [None, None] };
        let taps = button.taps();
        let tap = &taps[self.count];
        self.count += 1;
        self.later = tap.later;
        if self.count == taps.len() {
            return [tap.now, self.end_wait()];
        }
        self.deadline = Some(now + TAP_WAIT_MS);
        [tap.now, None]
    }

    #[must_use]
    pub fn end_wait(&mut self) -> Option<Action> {
        self.deadline = None;
        self.count = 0;
        self.later.take()
    }
}
