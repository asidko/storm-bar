use serde::{Deserialize, Serialize};

const SCALES: [f64; 9] = [0.0, 1.0, 1.25, 1.5, 1.75, 2.0, 2.5, 3.0, 4.0];
const MARGINS: [f64; 7] = [0.0, 8.0, 16.0, 24.0, 32.0, 40.0, 48.0];

#[derive(Clone, Copy, Debug, Default, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Style {
    #[default]
    Transparent,
    Light,
    Dark,
}

#[derive(Clone, Copy, Debug, Default, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Screen {
    #[default]
    Normal,
    Eink,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(default)]
pub struct Settings {
    pub style: Style,
    pub screen: Screen,
    pub always_show_apps: bool,
    pub vibration: bool,
    pub cover_bottom_panel: bool,
    pub scale: f64,
    pub bottom_margin: f64,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            style: Style::default(),
            screen: Screen::default(),
            always_show_apps: false,
            vibration: true,
            cover_bottom_panel: false,
            scale: 0.0,
            bottom_margin: 0.0,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Setting {
    Style,
    Screen,
    AlwaysShowApps,
    Vibration,
    CoverBottomPanel,
    Size,
    BottomMargin,
}

#[derive(Clone, Debug, PartialEq)]
pub enum Control {
    Options { texts: &'static [&'static str], chosen: usize },
    Switch(bool),
    Steps { text: String, less: Option<f64>, more: Option<f64> },
}

impl Setting {
    pub const ALL: [Self; 7] = [
        Self::Style,
        Self::Screen,
        Self::AlwaysShowApps,
        Self::Vibration,
        Self::CoverBottomPanel,
        Self::Size,
        Self::BottomMargin,
    ];

    pub fn label(self) -> &'static str {
        match self {
            Self::Style => "Style",
            Self::Screen => "Screen",
            Self::AlwaysShowApps => "Always show apps",
            Self::Vibration => "Vibration",
            Self::CoverBottomPanel => "Cover the bottom panel",
            Self::Size => "Size",
            Self::BottomMargin => "Bottom margin",
        }
    }
}

impl Settings {
    pub fn control(&self, setting: Setting) -> Control {
        match setting {
            Setting::Style => {
                Control::Options { texts: &["Transparent", "Light", "Dark"], chosen: self.style as usize }
            }
            Setting::Screen => Control::Options { texts: &["Normal", "E-ink"], chosen: self.screen as usize },
            Setting::AlwaysShowApps => Control::Switch(self.always_show_apps),
            Setting::Vibration => Control::Switch(self.vibration),
            Setting::CoverBottomPanel => Control::Switch(self.cover_bottom_panel),
            Setting::Size => {
                let text = if self.scale > 0.0 { format!("{}x", self.scale) } else { "Auto".into() };
                steps(&SCALES, self.scale, text)
            }
            Setting::BottomMargin => steps(&MARGINS, self.bottom_margin, format!("{} px", self.bottom_margin)),
        }
    }

    pub fn press(&mut self, setting: Setting, part: usize) {
        let step = |value: &mut f64, control| {
            if let Control::Steps { less, more, .. } = control {
                *value = [less, more][part].unwrap_or(*value);
            }
        };
        let control = self.control(setting);
        match setting {
            Setting::Style => self.style = [Style::Transparent, Style::Light, Style::Dark][part],
            Setting::Screen => self.screen = [Screen::Normal, Screen::Eink][part],
            Setting::AlwaysShowApps => self.always_show_apps = !self.always_show_apps,
            Setting::Vibration => self.vibration = !self.vibration,
            Setting::CoverBottomPanel => self.cover_bottom_panel = !self.cover_bottom_panel,
            Setting::Size => step(&mut self.scale, control),
            Setting::BottomMargin => step(&mut self.bottom_margin, control),
        }
    }
}

fn steps(all: &[f64], value: f64, text: String) -> Control {
    let less = all.iter().copied().rfind(|step| *step < value);
    let more = all.iter().copied().find(|step| *step > value);
    Control::Steps { text, less, more }
}
