use std::cell::{Ref, RefCell};
use std::path::PathBuf;

use cosmic_text::{
    Attrs, Buffer, Color as TextColor, Ellipsize, EllipsizeHeightLimit, Family, FontSystem, Metrics, Shaping,
    SwashCache, Weight, Wrap, fontdb,
};
use storm_bar_shared::windows::Rect;
use tiny_skia::{
    Color, FillRule, FilterQuality, GradientStop, LineCap, LineJoin, LinearGradient, Paint, Path, PathBuilder, Pixmap,
    PixmapPaint, PremultipliedColorU8, Shader, SpreadMode, Stroke, Transform,
};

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

pub fn rgb(hex: u32, alpha: f32) -> Color {
    let [_, r, g, b] = hex.to_be_bytes();
    let mut color = Color::from_rgba8(r, g, b, 255);
    color.set_alpha(alpha);
    color
}

pub fn faded(color: Color, opacity: f32) -> Color {
    let mut color = color;
    color.apply_opacity(opacity);
    color
}

pub fn around(rect: Rect, px: f64) -> Rect {
    Rect { x: rect.x - px, y: rect.y - px, w: rect.w + 2.0 * px, h: rect.h + 2.0 * px }
}

#[derive(Clone, Copy)]
pub struct Radii(pub [f64; 4]);

impl From<f64> for Radii {
    fn from(radius: f64) -> Self {
        Self([radius; 4])
    }
}

pub struct Shadow {
    pub down: f64,
    pub blur: f64,
    pub hex: u32,
    pub alpha: f32,
}

pub struct Canvas<'a> {
    map: Pixmap,
    corner: (f64, f64),
    scale: f64,
    fonts: &'a mut Fonts,
}

struct Pixels {
    x: f32,
    y: f32,
    w: f32,
    h: f32,
}

pub struct Text<'a> {
    pub text: &'a str,
    pub px: f64,
    pub weight: u16,
    pub color: Color,
}

impl<'a> Canvas<'a> {
    pub fn new(size: (u16, u16), corner: (f64, f64), scale: f64, fonts: &'a mut Fonts) -> Option<Self> {
        Some(Self { map: Pixmap::new(size.0.into(), size.1.into())?, corner, scale, fonts })
    }

    pub fn over(map: Pixmap, corner: (f64, f64), scale: f64, fonts: &'a mut Fonts) -> Self {
        Self { map, corner, scale, fonts }
    }

    pub fn into_map(self) -> Pixmap {
        self.map
    }

    fn at(&self) -> Transform {
        let scale = self.scale as f32;
        Transform::from_row(scale, 0.0, 0.0, scale, -self.corner.0 as f32, -self.corner.1 as f32)
    }

    fn snapped(&self, rect: Rect) -> Rect {
        let snap = |px: f64| (px * self.scale).round() / self.scale;
        let (x, y) = (snap(rect.x), snap(rect.y));
        Rect { x, y, w: snap(rect.x + rect.w) - x, h: snap(rect.y + rect.h) - y }
    }

    pub fn fill_all(&mut self, color: Color) {
        self.map.fill(color);
    }

    pub fn fill_below(&mut self, y: f64, color: Color) {
        let hidden = (y * self.scale - self.corner.1).round().max(0.0) as usize * self.map.width() as usize;
        self.map.pixels_mut().iter_mut().skip(hidden).for_each(|pixel| *pixel = color.premultiply().to_color_u8());
    }

    pub fn fill(&mut self, rect: Rect, radii: impl Into<Radii>, color: Color) {
        self.fill_path(rounded(self.snapped(rect), radii.into()), &solid(color));
    }

    pub fn replace(&mut self, rect: Rect, radius: f64, top: Color, bottom: Color) {
        self.inside(rect, radius, |canvas| {
            let place = canvas.to_pixels(rect);
            let width = canvas.map.width() as usize;
            for (y, row) in canvas.map.pixels_mut().chunks_mut(width).enumerate() {
                let part = ((y as f32 + 0.5 - place.y) / place.h).clamp(0.0, 1.0);
                let mix = |top: f32, bottom: f32| top + (bottom - top) * part;
                let alpha = mix(top.alpha(), bottom.alpha());
                let color = Color::from_rgba(
                    mix(top.red(), bottom.red()),
                    mix(top.green(), bottom.green()),
                    mix(top.blue(), bottom.blue()),
                    alpha,
                );
                row.fill(color.unwrap_or(top).premultiply().to_color_u8());
            }
        });
    }

    fn fill_path(&mut self, path: Option<Path>, paint: &Paint) {
        if let Some(path) = path {
            let transform = self.at();
            self.map.fill_path(&path, paint, FillRule::Winding, transform, None);
        }
    }

    pub fn frame(&mut self, rect: Rect, line: f64, radius: f64, color: Color) {
        self.stroke_inside(rect, line, radius, &solid(color));
    }

    pub fn shine(&mut self, rect: Rect, radius: f64, top: Color, below: Color) {
        self.stroke_inside(rect, 1.0, radius, &fading(rect.y, rect.y + radius, top, below));
    }

    fn stroke_inside(&mut self, rect: Rect, line: f64, radius: f64, paint: &Paint) {
        let rect = self.snapped(rect);
        let radius = radius.min(rect.w / 2.0).min(rect.h / 2.0);
        if let Some(path) = rounded(around(rect, -line / 2.0), (radius - line / 2.0).max(0.0).into()) {
            let stroke = Stroke { width: line as f32, ..Stroke::default() };
            let transform = self.at();
            self.map.stroke_path(&path, paint, &stroke, transform, None);
        }
    }

    pub fn shadow(&mut self, rect: Rect, radius: f64, shadow: &Shadow) {
        let hidden = self.to_pixels(around(rect, -0.3 * radius));
        let cast = self.to_pixels(Rect { y: rect.y + shadow.down, ..rect });
        let radius = ((radius * self.scale) as f32).min(cast.w / 2.0).min(cast.h / 2.0);
        let blur = (shadow.blur * self.scale) as f32;
        let level = |distance: f32| {
            let alpha = shadow.alpha / (1.0 + ((distance - radius) / (blur * 0.3)).exp());
            rgb(shadow.hex, alpha).premultiply().to_color_u8()
        };
        let distance =
            |at: usize, from: f32, size: f32| (at as f32 + 0.5 - from - size / 2.0).abs() - size / 2.0 + radius;
        let (w, h) = (self.map.width() as usize, self.map.height() as usize);
        let range =
            |from: f32, to: f32, size: usize| (from.max(0.0) as usize).min(size)..(to.max(0.0) as usize).min(size);
        let columns = range(cast.x - 1.25 * blur, cast.x + cast.w + 1.25 * blur, w);
        let rows = range(cast.y - 1.25 * blur, cast.y + cast.h + 1.25 * blur, h);
        let sides: Vec<_> = columns.clone().map(|x| distance(x, cast.x, cast.w)).map(|qx| (qx, level(qx))).collect();
        let corner: Vec<_> = (0..(6.0 * (radius + 1.25 * blur)) as usize + 1).map(|i| level(i as f32 / 4.0)).collect();
        let hidden_rows = range(hidden.y.ceil(), hidden.y + hidden.h, h);
        let hidden_columns = range(hidden.x.ceil(), hidden.x + hidden.w, w);
        for (y, row) in self.map.pixels_mut().chunks_mut(w).enumerate().take(rows.end).skip(rows.start) {
            let qy = distance(y, cast.y, cast.h);
            let flat = level(qy);
            let hides = hidden_rows.contains(&y) && !hidden_columns.is_empty();
            let skipped = if hides { hidden_columns.clone() } else { columns.end..columns.end };
            for x in (columns.start..skipped.start).chain(skipped.end..columns.end) {
                let (qx, side) = sides[x - columns.start];
                let level = if qx > 0.0 && qy > 0.0 {
                    corner[((4.0 * (qx * qx + qy * qy).sqrt()) as usize).min(corner.len() - 1)]
                } else if qx > qy {
                    side
                } else {
                    flat
                };
                row[x] = over(level, row[x]);
            }
        }
    }

    fn to_pixels(&self, rect: Rect) -> Pixels {
        let Rect { x, y, w, h } = rect;
        Pixels {
            x: (x * self.scale - self.corner.0) as f32,
            y: (y * self.scale - self.corner.1) as f32,
            w: (w * self.scale) as f32,
            h: (h * self.scale) as f32,
        }
    }

    pub fn inside(&mut self, rect: Rect, radius: f64, draw: impl FnOnce(&mut Canvas)) {
        let Pixels { x, y, w, h } = self.to_pixels(self.snapped(rect));
        let radius = ((radius * self.scale) as f32).min(w / 2.0).min(h / 2.0);
        let width = self.map.width() as usize;
        let (left, top) = (x.round().max(0.0), y.round().max(0.0));
        let right = (x + w).round().min(width as f32);
        let bottom = (y + h).round().min(self.map.height() as f32);
        let size = ((right - left).max(0.0) as u16, (bottom - top).max(0.0) as u16);
        let corner = (self.corner.0 + f64::from(left), self.corner.1 + f64::from(top));
        let Some(mut part) = Canvas::new(size, corner, self.scale, self.fonts) else { return };
        draw(&mut part);
        let map = part.into_map();
        let rows = self.map.pixels_mut().chunks_mut(width).skip(top as usize);
        for (i, (row, new)) in rows.zip(map.pixels().chunks(size.0.into())).enumerate() {
            let row = &mut row[left as usize..right as usize];
            let middle = top + i as f32 + 0.5;
            let rise = radius - (middle - y).min(y + h - middle);
            if rise <= 0.0 {
                row.copy_from_slice(new);
                continue;
            }
            for (i, (pixel, new)) in row.iter_mut().zip(new).enumerate() {
                let middle = left + i as f32 + 0.5;
                let side = (radius - (middle - x).min(x + w - middle)).max(0.0);
                let covered = (radius + 0.5 - (rise * rise + side * side).sqrt()).clamp(0.0, 1.0);
                *pixel = mixed(*pixel, *new, covered);
            }
        }
    }

    pub fn picture(&mut self, picture: &str, rect: Rect, line: f64, color: Color, fill: Option<Color>) {
        let Some(path) = path(picture) else { return };
        let size = (rect.w / 24.0) as f32;
        let transform = self.at().pre_translate(rect.x as f32, rect.y as f32).pre_scale(size, size);
        if let Some(fill) = fill {
            self.map.fill_path(&path, &solid(fill), FillRule::Winding, transform, None);
        }
        let stroke =
            Stroke { width: line as f32, line_cap: LineCap::Round, line_join: LineJoin::Round, ..Stroke::default() };
        self.map.stroke_path(&path, &solid(color), &stroke, transform, None);
    }

    pub fn icon(&mut self, icon: Option<&Icon>, name: &str, rect: Rect, contour: Option<Color>, opacity: f32) {
        let Some(icon) = icon else {
            let (tile, ink) = contour.map_or((0x2c5c8f, 0xffffff), |line| {
                if line == Color::WHITE { (0xffffff, 0x000000) } else { (0x000000, 0xffffff) }
            });
            self.fill(rect, rect.w / 4.0, rgb(tile, opacity));
            let letter: String = name.chars().next().into_iter().collect();
            let color = rgb(ink, opacity);
            self.text_centered(&Text { text: &letter, px: rect.w * 0.6, weight: 600, color }, rect);
            return;
        };
        let line = if contour.is_some() { self.scale.round().max(1.0) as u32 } else { 0 };
        let drawn = icon.drawn((rect.w * self.scale).round() as u32, line, contour);
        let half = f64::from(drawn.width()) / 2.0;
        let x = ((rect.x + rect.w / 2.0) * self.scale - self.corner.0 - half).round() as i32;
        let y = ((rect.y + rect.h / 2.0) * self.scale - self.corner.1 - half).round() as i32;
        let paint = PixmapPaint { opacity, ..PixmapPaint::default() };
        self.map.draw_pixmap(x, y, drawn.as_ref(), &paint, Transform::identity(), None);
    }

    fn shaped(&mut self, text: &Text, max_w: Option<f64>) -> Buffer {
        let px = (text.px * self.scale) as f32;
        let mut buffer = Buffer::new(&mut self.fonts.system, Metrics::new(px, px * 1.3));
        buffer.set_wrap(Wrap::None);
        buffer.set_ellipsize(Ellipsize::End(EllipsizeHeightLimit::Lines(1)));
        buffer.set_size(max_w.map(|w| (w * self.scale) as f32), None);
        let look = Attrs::new().family(Family::SansSerif).weight(Weight(text.weight));
        buffer.set_text(text.text, &look, Shaping::Advanced, None);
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
        let left = (x * self.scale - self.corner.0).round() as i32;
        let top = ((middle - text.px * 0.65) * self.scale - self.corner.1).round() as i32;
        let (map_w, map_h) = (self.map.width() as i32, self.map.height() as i32);
        let ink = text.color.to_color_u8();
        let pixels = self.map.pixels_mut();
        let color = TextColor::rgb(ink.red(), ink.green(), ink.blue());
        let strength = u16::from(ink.alpha());
        buffer.draw(&mut self.fonts.system, &mut self.fonts.cache, color, |px, py, w, h, color| {
            let alpha = (u16::from(color.a()) * strength / 255) as u8;
            let dot = tiny_skia::ColorU8::from_rgba(color.r(), color.g(), color.b(), alpha).premultiply();
            for (px, py) in (0..h as i32).flat_map(|dy| (0..w as i32).map(move |dx| (px + dx, py + dy))) {
                let (px, py) = (px + left, py + top);
                if (0..map_w).contains(&px) && (0..map_h).contains(&py) {
                    let pixel = &mut pixels[(py * map_w + px) as usize];
                    *pixel = over(dot, *pixel);
                }
            }
        });
        width
    }

    pub fn text_centered(&mut self, text: &Text, rect: Rect) {
        let w = self.measure(text);
        self.text(text, rect.x + (rect.w - w) / 2.0, rect.y + rect.h / 2.0, rect.w);
    }
}

fn over(top: PremultipliedColorU8, under: PremultipliedColorU8) -> PremultipliedColorU8 {
    let rest = 255 - u16::from(top.alpha());
    let mix = |top: u8, under: u8| (u16::from(top) + (u16::from(under) * rest + 127) / 255).min(255) as u8;
    let alpha = mix(top.alpha(), under.alpha());
    let part = |top, under| mix(top, under).min(alpha);
    let (r, g, b) = (part(top.red(), under.red()), part(top.green(), under.green()), part(top.blue(), under.blue()));
    PremultipliedColorU8::from_rgba(r, g, b, alpha).unwrap_or(under)
}

fn mixed(old: PremultipliedColorU8, new: PremultipliedColorU8, part: f32) -> PremultipliedColorU8 {
    let mix = |old: u8, new: u8| (f32::from(old) + (f32::from(new) - f32::from(old)) * part).round() as u8;
    let alpha = mix(old.alpha(), new.alpha());
    let color = |old: u8, new: u8| mix(old, new).min(alpha);
    let (r, g, b) = (color(old.red(), new.red()), color(old.green(), new.green()), color(old.blue(), new.blue()));
    PremultipliedColorU8::from_rgba(r, g, b, alpha).unwrap_or(new)
}

fn solid(color: Color) -> Paint<'static> {
    let mut paint = Paint { anti_alias: true, ..Paint::default() };
    paint.set_color(color);
    paint
}

fn fading(from: f64, to: f64, top: Color, bottom: Color) -> Paint<'static> {
    let point = |y: f64| tiny_skia::Point::from_xy(0.0, y as f32);
    let stops = vec![GradientStop::new(0.0, top), GradientStop::new(1.0, bottom)];
    let shader = LinearGradient::new(point(from), point(to), stops, SpreadMode::Pad, Transform::identity());
    Paint { shader: shader.unwrap_or(Shader::SolidColor(top)), anti_alias: true, ..Paint::default() }
}

fn rounded(rect: Rect, Radii(radii): Radii) -> Option<Path> {
    let Rect { x, y, w, h } = rect;
    let plain = tiny_skia::Rect::from_xywh(x as f32, y as f32, w as f32, h as f32)?;
    let [a, b, c, d] = radii.map(|radius| radius.min(w / 2.0).min(h / 2.0).max(0.0) as f32);
    if a + b + c + d <= 0.0 {
        return Some(PathBuilder::from_rect(plain));
    }
    const K: f32 = 0.447_715;
    let (x, y, right, bottom) = (plain.left(), plain.top(), plain.right(), plain.bottom());
    let mut path = PathBuilder::new();
    path.move_to(x + a, y);
    path.line_to(right - b, y);
    path.cubic_to(right - b * K, y, right, y + b * K, right, y + b);
    path.line_to(right, bottom - c);
    path.cubic_to(right, bottom - c * K, right - c * K, bottom, right - c, bottom);
    path.line_to(x + d, bottom);
    path.cubic_to(x + d * K, bottom, x, bottom - d * K, x, bottom - d);
    path.line_to(x, y + a);
    path.cubic_to(x, y + a * K, x + a * K, y, x + a, y);
    path.close();
    path.finish()
}

fn path(picture: &str) -> Option<Path> {
    let mut path = PathBuilder::new();
    let mut words = picture.split_whitespace();
    let mut command = 'M';
    while let Some(word) = words.next() {
        let first = word.chars().next()?;
        if first.is_ascii_alphabetic() {
            command = first;
        }
        if command == 'Z' {
            path.close();
            continue;
        }
        let x = word.trim_start_matches(char::is_alphabetic).parse().ok()?;
        let mut next = || words.next()?.parse().ok();
        match command {
            'M' => path.move_to(x, next()?),
            'L' => path.line_to(x, next()?),
            _ => path.quad_to(x, next()?, next()?, next()?),
        }
    }
    path.finish()
}

type Drawn = ((u32, u32, Option<[u8; 3]>), Pixmap);

pub struct Icon {
    map: Pixmap,
    drawn: RefCell<Vec<Drawn>>,
}

impl Icon {
    pub fn from(data: &[u32]) -> Option<Self> {
        const GOOD_PX: u32 = 64;
        let mut best: Option<(u32, u32, &[u32])> = None;
        let mut rest = data;
        while let [w, h, tail @ ..] = rest {
            let count = (*w as usize).checked_mul(*h as usize)?;
            if count == 0 || tail.len() < count {
                break;
            }
            let (pixels, next) = tail.split_at(count);
            let better =
                best.is_none_or(|(size, ..)| if size < GOOD_PX { *w > size } else { (GOOD_PX..size).contains(w) });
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
        Some(Self { map, drawn: RefCell::default() })
    }

    fn drawn(&self, px: u32, line: u32, contour: Option<Color>) -> Ref<'_, Pixmap> {
        let ink = contour.map(|color| color.to_color_u8()).map(|ink| [ink.red(), ink.green(), ink.blue()]);
        let key = (px, line, ink);
        let find = |list: &Vec<Drawn>| list.iter().position(|(other, _)| *other == key);
        let known = find(&self.drawn.borrow());
        let at = known.unwrap_or_else(|| {
            let map = self.draw(px.max(1), line, ink);
            let mut list = self.drawn.borrow_mut();
            list.push((key, map));
            list.len() - 1
        });
        Ref::map(self.drawn.borrow(), |list| &list[at].1)
    }

    fn draw(&self, px: u32, line: u32, ink: Option<[u8; 3]>) -> Pixmap {
        let side = px + 2 * line;
        let mut map = Pixmap::new(side, side).unwrap_or_else(|| self.map.clone());
        let (w, h) = (self.map.width() as f32, self.map.height() as f32);
        let size = px as f32 / w.max(h);
        let quality = if size == 1.0 { FilterQuality::Nearest } else { FilterQuality::Bicubic };
        let paint = PixmapPaint { quality, ..PixmapPaint::default() };
        let left = |length: f32| ((side as f32 - length * size) / 2.0).round();
        let transform = Transform::from_row(size, 0.0, 0.0, size, left(w), left(h));
        map.draw_pixmap(0, 0, self.map.as_ref(), &paint, transform, None);
        if let Some(ink) = ink {
            gray(&mut map);
            outline(&mut map, line as usize, ink);
        }
        map
    }
}

fn gray(map: &mut Pixmap) {
    for pixel in map.pixels_mut() {
        let color = pixel.demultiply();
        let [r, g, b] = [color.red(), color.green(), color.blue()].map(f32::from);
        let light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        let light = ((light - 127.5) * 1.6 + 127.5).clamp(0.0, 255.0) as u8;
        *pixel = tiny_skia::ColorU8::from_rgba(light, light, light, color.alpha()).premultiply();
    }
}

fn outline(map: &mut Pixmap, line: usize, [r, g, b]: [u8; 3]) {
    let side = map.width() as usize;
    let alpha: Vec<u8> = map.pixels().iter().map(|pixel| pixel.alpha()).collect();
    let alpha = spread(&spread(&alpha, side, line, 1), side, line, side);
    for (pixel, alpha) in map.pixels_mut().iter_mut().zip(alpha) {
        *pixel = over(*pixel, tiny_skia::ColorU8::from_rgba(r, g, b, alpha).premultiply());
    }
}

fn spread(alpha: &[u8], side: usize, line: usize, step: usize) -> Vec<u8> {
    let strongest = |i: usize| {
        let at = i / step % side;
        let near = at.saturating_sub(line)..=(at + line).min(side - 1);
        near.map(|other| alpha[i - at * step + other * step]).max().unwrap_or(0)
    };
    (0..alpha.len()).map(strongest).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn takes_the_smallest_icon_that_is_sharp_enough() {
        let sizes = |list: &[u32]| -> Vec<u32> {
            list.iter().flat_map(|px| [vec![*px, *px], vec![u32::MAX; (px * px) as usize]].concat()).collect()
        };
        let chosen = |list: &[u32]| Icon::from(&sizes(list)).map(|icon| icon.map.width());
        assert_eq!(chosen(&[16, 32, 48]), Some(48));
        assert_eq!(chosen(&[256, 16, 64, 128]), Some(64));
        assert_eq!(chosen(&[]), None);
        assert!(Icon::from(&[5, 5, 0]).is_none());
    }

    #[test]
    fn an_outline_surrounds_the_icon() {
        let mut map = Pixmap::new(7, 7).unwrap();
        map.pixels_mut()[3 * 7 + 3] = PremultipliedColorU8::from_rgba(255, 255, 255, 255).unwrap();
        outline(&mut map, 2, [0, 0, 0]);
        let solid = map.pixels().iter().filter(|pixel| pixel.alpha() == 255).count();
        assert_eq!((solid, map.pixel(3, 3).unwrap().red(), map.pixel(1, 1).unwrap().red()), (25, 255, 0));
    }
}
