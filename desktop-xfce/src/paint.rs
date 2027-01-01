use std::path::PathBuf;

use cosmic_text::{
    Attrs, Buffer, Color as TextColor, Ellipsize, EllipsizeHeightLimit, Family, FontSystem, Metrics, Shaping,
    SwashCache, Weight, Wrap, fontdb,
};
use storm_bar_shared::windows::Rect;
use tiny_skia::{
    Color, FillRule, FilterQuality, LineCap, LineJoin, Paint, Path, PathBuilder, Pixmap, PixmapPaint,
    PremultipliedColorU8, Stroke, Transform,
};

pub const BLACK: Color = Color::BLACK;
pub const WHITE: Color = Color::WHITE;

const FAMILIES: [&str; 8] =
    ["Noto Sans", "Roboto", "Open Sans", "Cantarell", "Liberation Sans", "DejaVu Sans", "Arimo", "Droid Sans"];

pub struct Fonts {
    system: FontSystem,
    cache: SwashCache,
}

impl Fonts {
    pub fn load() -> Self {
        let under = |variable: &str, path: &str| std::env::var_os(variable).map(|root| PathBuf::from(root).join(path));
        let folders = [
            under("PREFIX", "share/fonts"),
            Some("/usr/share/fonts".into()),
            Some("/usr/local/share/fonts".into()),
            under("HOME", ".fonts"),
            under("HOME", ".local/share/fonts"),
            Some("/system/fonts".into()),
        ];
        let mut db = fontdb::Database::new();
        for folder in folders.into_iter().flatten() {
            db.load_fonts_dir(folder);
        }
        let has = |name: &&&str| db.faces().any(|face| face.families.iter().any(|(family, _)| family == **name));
        let any = db.faces().next().and_then(|face| face.families.first()).map(|(family, _)| family.clone());
        let family = FAMILIES.iter().find(has).map(|name| (*name).to_owned()).or(any);
        if let Some(family) = family {
            db.set_sans_serif_family(family);
        }
        Self { system: FontSystem::new_with_locale_and_db("en-US".into(), db), cache: SwashCache::new() }
    }
}

pub struct Canvas<'a> {
    pub map: Pixmap,
    pub scale: f64,
    fonts: &'a mut Fonts,
}

pub struct Text<'a> {
    pub text: &'a str,
    pub px: f64,
    pub bold: bool,
    pub color: Color,
}

impl<'a> Canvas<'a> {
    pub fn new(w: u16, h: u16, scale: f64, fonts: &'a mut Fonts) -> Option<Self> {
        Some(Self { map: Pixmap::new(u32::from(w), u32::from(h))?, scale, fonts })
    }

    fn at(&self) -> Transform {
        Transform::from_scale(self.scale as f32, self.scale as f32)
    }

    pub fn fill(&mut self, rect: Rect, color: Color) {
        self.fill_round(rect, 0.0, color);
    }

    pub fn fill_round(&mut self, rect: Rect, radius: f64, color: Color) {
        if let Some(path) = rounded(self.snapped(rect), radius) {
            let transform = self.at();
            self.map.fill_path(&path, &solid(color), FillRule::Winding, transform, None);
        }
    }

    fn snapped(&self, rect: Rect) -> Rect {
        let snap = |px: f64| (px * self.scale).round() / self.scale;
        let (x, y) = (snap(rect.x), snap(rect.y));
        Rect { x, y, w: snap(rect.x + rect.w) - x, h: snap(rect.y + rect.h) - y }
    }

    pub fn frame(&mut self, outer: Rect, line: f64, radius: f64, color: Color) {
        let half = line / 2.0;
        let outer = self.snapped(outer);
        let middle = Rect { x: outer.x + half, y: outer.y + half, w: outer.w - line, h: outer.h - line };
        if let Some(path) = rounded(middle, (radius - half).max(0.0)) {
            let stroke = Stroke { width: line as f32, line_join: LineJoin::Miter, ..Stroke::default() };
            let transform = self.at();
            self.map.stroke_path(&path, &solid(color), &stroke, transform, None);
        }
    }

    pub fn lines(&mut self, points: &[&[(f32, f32)]], rect: Rect, line: f64, color: Color) {
        let mut builder = PathBuilder::new();
        for line in points {
            let closed = line.first() == line.last();
            for (i, (x, y)) in line.iter().enumerate().take(line.len() - usize::from(closed)) {
                if i == 0 { builder.move_to(*x, *y) } else { builder.line_to(*x, *y) }
            }
            if closed {
                builder.close();
            }
        }
        let Some(path) = builder.finish() else { return };
        let size = (rect.w / 24.0) as f32;
        let transform = self.at().pre_translate(rect.x as f32, rect.y as f32).pre_scale(size, size);
        let stroke =
            Stroke { width: line as f32, line_cap: LineCap::Butt, line_join: LineJoin::Miter, ..Stroke::default() };
        self.map.stroke_path(&path, &solid(color), &stroke, transform, None);
    }

    pub fn icon(&mut self, icon: Option<&Pixmap>, name: &str, rect: Rect) {
        let Some(icon) = icon else {
            self.fill_round(rect, rect.w / 4.0, Color::from_rgba8(0x2c, 0x5c, 0x8f, 0xff));
            let letter: String = name.chars().next().into_iter().collect();
            let text = Text { text: &letter, px: rect.w * 0.6, bold: true, color: WHITE };
            self.text_centered(&text, rect);
            return;
        };
        let (w, h) = (f64::from(icon.width()), f64::from(icon.height()));
        let size = rect.w * self.scale / w.max(h);
        let x = (rect.x + rect.w / 2.0) * self.scale - w * size / 2.0;
        let y = (rect.y + rect.h / 2.0) * self.scale - h * size / 2.0;
        let quality = if size == 1.0 { FilterQuality::Nearest } else { FilterQuality::Bicubic };
        let paint = PixmapPaint { quality, ..PixmapPaint::default() };
        let transform = Transform::from_row(size as f32, 0.0, 0.0, size as f32, x.round() as f32, y.round() as f32);
        self.map.draw_pixmap(0, 0, icon.as_ref(), &paint, transform, None);
    }

    fn shaped(&mut self, text: &Text, max_w: Option<f64>) -> Buffer {
        let px = (text.px * self.scale) as f32;
        let mut buffer = Buffer::new(&mut self.fonts.system, Metrics::new(px, px * 1.3));
        buffer.set_wrap(Wrap::None);
        buffer.set_ellipsize(Ellipsize::End(EllipsizeHeightLimit::Lines(1)));
        buffer.set_size(max_w.map(|w| (w * self.scale) as f32), None);
        let weight = if text.bold { Weight::SEMIBOLD } else { Weight::NORMAL };
        buffer.set_text(text.text, &Attrs::new().family(Family::SansSerif).weight(weight), Shaping::Advanced, None);
        buffer.shape_until_scroll(&mut self.fonts.system, false);
        buffer
    }

    fn width_of(&self, buffer: &Buffer) -> f64 {
        buffer.layout_runs().map(|run| f64::from(run.line_w)).fold(0.0, f64::max) / self.scale
    }

    pub fn measure(&mut self, text: &Text) -> f64 {
        let buffer = self.shaped(text, None);
        self.width_of(&buffer)
    }

    pub fn text(&mut self, text: &Text, x: f64, middle: f64, max_w: f64) -> f64 {
        if text.text.is_empty() || max_w <= 0.0 {
            return 0.0;
        }
        let mut buffer = self.shaped(text, Some(max_w));
        let width = self.width_of(&buffer);
        let left = (x * self.scale).round() as i32;
        let top = ((middle - text.px * 0.65) * self.scale).round() as i32;
        let (map_w, map_h) = (self.map.width() as i32, self.map.height() as i32);
        let ink = text.color.to_color_u8();
        let pixels = self.map.pixels_mut();
        let color = TextColor::rgba(ink.red(), ink.green(), ink.blue(), ink.alpha());
        buffer.draw(&mut self.fonts.system, &mut self.fonts.cache, color, |px, py, w, h, color| {
            for (px, py) in (0..h as i32).flat_map(|dy| (0..w as i32).map(move |dx| (px + dx, py + dy))) {
                let (px, py) = (px + left, py + top);
                if (0..map_w).contains(&px) && (0..map_h).contains(&py) {
                    let pixel = &mut pixels[(py * map_w + px) as usize];
                    *pixel = blended(*pixel, color);
                }
            }
        });
        width
    }

    pub fn text_centered(&mut self, text: &Text, rect: Rect) {
        let w = self.measure(text);
        self.text(text, rect.x + (rect.w - w) / 2.0, rect.y + rect.h / 2.0, rect.w);
    }

    pub fn into_bytes(self) -> Vec<u8> {
        let mut bytes = self.map.take();
        for pixel in bytes.chunks_exact_mut(4) {
            pixel.swap(0, 2);
        }
        bytes
    }
}

fn blended(under: PremultipliedColorU8, over: TextColor) -> PremultipliedColorU8 {
    let alpha = u16::from(over.a());
    let mix = |over: u8, under: u8| ((u16::from(over) * alpha + u16::from(under) * (255 - alpha) + 127) / 255) as u8;
    let (r, g, b) = (mix(over.r(), under.red()), mix(over.g(), under.green()), mix(over.b(), under.blue()));
    PremultipliedColorU8::from_rgba(r, g, b, 255).unwrap_or(under)
}

fn solid(color: Color) -> Paint<'static> {
    let mut paint = Paint { anti_alias: true, ..Paint::default() };
    paint.set_color(color);
    paint
}

fn rounded(rect: Rect, radius: f64) -> Option<Path> {
    let Rect { x, y, w, h } = rect;
    let r = radius.min(w / 2.0).min(h / 2.0) as f32;
    let (x, y, w, h) = (x as f32, y as f32, w as f32, h as f32);
    let plain = tiny_skia::Rect::from_xywh(x, y, w, h)?;
    if r <= 0.0 {
        return Some(PathBuilder::from_rect(plain));
    }
    let k = r * 0.447_715;
    let (right, bottom) = (x + w, y + h);
    let mut path = PathBuilder::new();
    path.move_to(x + r, y);
    path.line_to(right - r, y);
    path.cubic_to(right - k, y, right, y + k, right, y + r);
    path.line_to(right, bottom - r);
    path.cubic_to(right, bottom - k, right - k, bottom, right - r, bottom);
    path.line_to(x + r, bottom);
    path.cubic_to(x + k, bottom, x, bottom - k, x, bottom - r);
    path.line_to(x, y + r);
    path.cubic_to(x, y + k, x + k, y, x + r, y);
    path.close();
    path.finish()
}

pub fn icon_from(data: &[u32]) -> Option<Pixmap> {
    const GOOD_PX: u32 = 64;
    let mut best: Option<(u32, u32, &[u32])> = None;
    let mut rest = data;
    while let [w, h, tail @ ..] = rest {
        let count = (*w as usize).checked_mul(*h as usize)?;
        if count == 0 || tail.len() < count {
            break;
        }
        let (pixels, next) = tail.split_at(count);
        let better = best.is_none_or(|(size, ..)| if size < GOOD_PX { *w > size } else { (GOOD_PX..size).contains(w) });
        if better {
            best = Some((*w, *h, pixels));
        }
        rest = next;
    }
    let (w, h, pixels) = best?;
    let mut map = Pixmap::new(w, h)?;
    for (pixel, argb) in map.pixels_mut().iter_mut().zip(pixels) {
        let [b, g, r, a] = argb.to_le_bytes();
        *pixel = tiny_skia::ColorU8::from_rgba(r, g, b, a).premultiply();
    }
    Some(map)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn takes_the_smallest_icon_that_is_sharp_enough() {
        let sizes = |list: &[u32]| -> Vec<u32> {
            list.iter().flat_map(|px| [vec![*px, *px], vec![u32::MAX; (px * px) as usize]].concat()).collect()
        };
        let chosen = |list: &[u32]| icon_from(&sizes(list)).map(|icon| icon.width());
        assert_eq!(chosen(&[16, 32, 48]), Some(48));
        assert_eq!(chosen(&[256, 16, 64, 128]), Some(64));
        assert_eq!(chosen(&[]), None);
        assert_eq!(icon_from(&[5, 5, 0]).map(|icon| icon.width()), None);
    }
}
