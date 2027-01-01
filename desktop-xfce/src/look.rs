use storm_bar_shared::settings::{Screen, Settings, Style};
use tiny_skia::Color;

use crate::paint::rgb;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Look {
    pub floats: bool,
    pub eink: bool,
    pub blends: bool,
    pub sheet: Color,
    pub edge: Color,
    pub key: Color,
    pub ink: Color,
    pub icon_fill: Color,
    pub accent: Color,
    pub on_accent: Color,
    pub knob: Color,
    pub desktop: Color,
    pub window: Color,
}

impl Look {
    pub fn of(settings: &Settings, blends: bool) -> Self {
        let eink = settings.screen == Screen::Eink;
        let (black, white) = (rgb(0x000000, 1.0), rgb(0xffffff, 1.0));
        let paper = Self {
            floats: settings.style == Style::Transparent,
            eink,
            blends,
            sheet: white,
            edge: black,
            key: rgb(0xcfcfcf, 1.0),
            ink: black,
            icon_fill: white,
            accent: black,
            on_accent: white,
            knob: black,
            desktop: white,
            window: white,
        };
        match (settings.style, eink) {
            (Style::Transparent, true) => Self { key: white, ..paper },
            (Style::Transparent, false) => Self {
                sheet: rgb(0xeef1f6, 1.0),
                edge: if blends { rgb(0xffffff, 0.35) } else { rgb(0xbcc5d3, 1.0) },
                key: rgb(0x161b26, 0.08),
                ink: rgb(0x161b26, 1.0),
                accent: rgb(0xe4264a, 1.0),
                knob: white,
                desktop: rgb(0xc3cfdf, 1.0),
                ..paper
            },
            (Style::Light, true) => paper,
            (Style::Light, false) => Self {
                sheet: rgb(0xfff7f6, 1.0),
                edge: if blends { rgb(0xfff7f6, 1.0) } else { rgb(0xefc4c9, 1.0) },
                key: rgb(0xfbdcde, 1.0),
                ink: rgb(0x47101d, 1.0),
                icon_fill: rgb(0xffffff, 0.6),
                accent: rgb(0xff4264, 1.0),
                on_accent: rgb(0x2b0010, 1.0),
                knob: white,
                desktop: rgb(0xf3cfd3, 1.0),
                ..paper
            },
            (Style::Dark, true) => Self {
                sheet: black,
                edge: white,
                key: rgb(0x484848, 1.0),
                ink: white,
                icon_fill: black,
                accent: white,
                on_accent: black,
                knob: white,
                ..paper
            },
            (Style::Dark, false) => Self {
                sheet: rgb(0x18222c, 1.0),
                edge: rgb(0x343d46, 1.0),
                key: rgb(0x2d3b49, 1.0),
                ink: rgb(0xe4ebf1, 1.0),
                icon_fill: rgb(0xffffff, 0.16),
                accent: rgb(0xff5c78, 1.0),
                on_accent: rgb(0x2b0010, 1.0),
                knob: white,
                desktop: rgb(0x2d3b49, 1.0),
                window: rgb(0x4a5c6d, 1.0),
                ..paper
            },
        }
    }

    pub fn of_desktops(settings: &Settings, blends: bool) -> Self {
        let on_white = settings.style == Style::Dark && settings.screen == Screen::Eink;
        let style = if on_white { Style::Light } else { settings.style };
        Self::of(&Settings { style, ..settings.clone() }, blends)
    }

    pub fn contour(&self) -> Option<Color> {
        self.eink.then_some(self.ink)
    }

    pub fn on_pick(&self) -> Color {
        match (self.floats, self.eink) {
            (true, _) => self.accent,
            (false, true) => self.ink,
            (false, false) => self.on_accent,
        }
    }
}
