use tiny_skia::{Pixmap, PremultipliedColorU8};
use x11rb::connection::{Connection as _, RequestConnection as _, SequenceNumber};
use x11rb::protocol::shape::{self, ConnectionExt as _};
use x11rb::protocol::xinput::{self, ConnectionExt as _, XIEventMask};
use x11rb::protocol::xproto::{ConnectionExt as _, *};
use x11rb::wrapper::ConnectionExt as _;

use crate::x::{MASTERS, Result, X};

const CUT_ALPHA: u8 = 128;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Place {
    pub x: i16,
    pub y: i16,
    pub w: u16,
    pub h: u16,
}

pub struct Overlay {
    pub id: Window,
    place: Option<Place>,
    shown: Option<Pixmap>,
    spare: Option<Pixmap>,
    sent: SequenceNumber,
    shape: Option<Vec<Place>>,
}

impl Overlay {
    pub fn drawn(x: &X) -> Result<Self> {
        let look = CreateWindowAux::new()
            .background_pixel(0)
            .border_pixel(0)
            .colormap(x.colormap)
            .bit_gravity(Gravity::SOUTH_WEST)
            .event_mask(EventMask::EXPOSURE);
        let overlay = Self::create(x, WindowClass::INPUT_OUTPUT, x.depth, x.visual, look)?;
        x.conn.shape_rectangles(shape::SO::SET, shape::SK::INPUT, ClipOrdering::UNSORTED, overlay.id, 0, 0, &[])?;
        Ok(overlay)
    }

    pub fn invisible(x: &X) -> Result<Self> {
        let overlay = Self::create(x, WindowClass::INPUT_ONLY, 0, 0, CreateWindowAux::new())?;
        let fingers = XIEventMask::TOUCH_BEGIN | XIEventMask::TOUCH_UPDATE | XIEventMask::TOUCH_END;
        let mouse = XIEventMask::BUTTON_PRESS | XIEventMask::BUTTON_RELEASE | XIEventMask::MOTION;
        let events = xinput::EventMask { deviceid: MASTERS, mask: vec![fingers | mouse] };
        x.conn.xinput_xi_select_events(overlay.id, &[events])?;
        Ok(overlay)
    }

    fn create(x: &X, class: WindowClass, depth: u8, visual: Visualid, look: CreateWindowAux) -> Result<Self> {
        let id = x.conn.generate_id()?;
        x.conn.create_window(depth, id, x.root, 0, 0, 1, 1, 0, class, visual, &look.override_redirect(1))?;
        introduce(x, id)?;
        Ok(Self { id, place: None, shown: None, spare: None, sent: 0, shape: None })
    }

    pub fn is_shown(&self) -> bool {
        self.place.is_some()
    }

    pub fn exposed(&mut self, after: SequenceNumber) -> bool {
        let lost = after >= self.sent;
        if lost {
            self.shown = None;
        }
        lost
    }

    pub fn put(&mut self, x: &X, place: Option<Place>) -> Result<bool> {
        if place == self.place {
            return Ok(false);
        }
        match place {
            Some(Place { x: left, y: top, w, h }) => {
                let place = ConfigureWindowAux::new().x(i32::from(left)).y(i32::from(top)).width(u32::from(w));
                let place = place.height(u32::from(h)).stack_mode(StackMode::ABOVE);
                x.conn.configure_window(self.id, &place)?;
                if self.place.is_none() {
                    x.conn.map_window(self.id)?;
                }
            }
            None => {
                x.conn.unmap_window(self.id)?;
            }
        }
        self.place = place;
        self.shown = None;
        self.spare = None;
        Ok(true)
    }

    pub fn spare(&mut self, (w, h): (u16, u16)) -> Option<Pixmap> {
        let (w, h) = (w.into(), h.into());
        self.spare.take().filter(|map| (map.width(), map.height()) == (w, h)).or_else(|| Pixmap::new(w, h))
    }

    pub fn paint(&mut self, x: &X, mut map: Pixmap, blends: bool) -> Result<()> {
        let shape = (!blends).then(|| cut(&mut map));
        if shape != self.shape {
            let (set, bounding) = (shape::SO::SET, shape::SK::BOUNDING);
            match &shape {
                Some(parts) => {
                    let parts: Vec<Rectangle> = parts.iter().map(rectangle).collect();
                    x.conn.shape_rectangles(set, bounding, ClipOrdering::YX_BANDED, self.id, 0, 0, &parts)?
                }
                None => x.conn.shape_mask(set, bounding, self.id, 0, 0, x11rb::NONE)?,
            };
            self.shape = shape;
            self.shown = None;
        }
        if let Some(part) = changed(self.shown.as_ref(), &map) {
            let first = self.send(x, &map, part)?;
            if self.shown.is_none() {
                self.sent = first;
            }
        }
        self.spare = self.shown.replace(map);
        Ok(())
    }

    fn send(&self, x: &X, map: &Pixmap, part: Place) -> Result<SequenceNumber> {
        let (left, w) = (part.x as usize, usize::from(part.w));
        let lines = ((x.conn.maximum_request_bytes() - 64) / (4 * w)).max(1);
        let rows: Vec<&[PremultipliedColorU8]> =
            map.pixels().chunks(map.width() as usize).skip(part.y as usize).take(part.h.into()).collect();
        let mut first = SequenceNumber::MAX;
        for (i, rows) in rows.chunks(lines).enumerate() {
            let pixels = rows.iter().flat_map(|row| &row[left..left + w]);
            let mut bytes = vec![0; 4 * w * rows.len()];
            for (bytes, p) in bytes.chunks_exact_mut(4).zip(pixels) {
                bytes.copy_from_slice(&[p.blue(), p.green(), p.red(), p.alpha()]);
            }
            let (top, h) = (part.y + (i * lines) as i16, rows.len() as u16);
            let sent =
                x.conn.put_image(ImageFormat::Z_PIXMAP, self.id, x.pen, part.w, h, part.x, top, 0, x.depth, &bytes)?;
            first = first.min(sent.sequence_number());
        }
        Ok(first)
    }
}

fn changed(old: Option<&Pixmap>, new: &Pixmap) -> Option<Place> {
    let (w, h) = (new.width() as usize, new.height() as u16);
    let Some(old) = old.filter(|old| (old.width(), old.height()) == (new.width(), new.height())) else {
        return Some(Place { x: 0, y: 0, w: w as u16, h });
    };
    let (mut left, mut right, mut top, mut bottom) = (w, 0, None, 0);
    for (y, (old, new)) in old.data().chunks(4 * w).zip(new.data().chunks(4 * w)).enumerate() {
        if old.iter().zip(new).fold(0, |bits, (old, new)| bits | (old ^ new)) == 0 {
            continue;
        }
        let differs = |x: &usize| old[4 * x..4 * x + 4] != new[4 * x..4 * x + 4];
        left = (0..left).find(differs).unwrap_or(left);
        right = (right..w).rfind(differs).map_or(right, |x| x + 1);
        top = top.or(Some(y));
        bottom = y + 1;
    }
    top.map(|top| Place { x: left as i16, y: top as i16, w: (right - left) as u16, h: (bottom - top) as u16 })
}

fn rectangle(&Place { x, y, w, h }: &Place) -> Rectangle {
    Rectangle { x, y, width: w, height: h }
}

fn cut(map: &mut Pixmap) -> Vec<Place> {
    let width = map.width() as usize;
    let mut parts: Vec<Place> = Vec::new();
    let mut above = 0;
    for (y, row) in map.pixels_mut().chunks_mut(width).enumerate() {
        for pixel in row.iter_mut().filter(|pixel| (CUT_ALPHA..255).contains(&pixel.alpha())) {
            let color = pixel.demultiply();
            *pixel = tiny_skia::ColorU8::from_rgba(color.red(), color.green(), color.blue(), 255).premultiply();
        }
        let start = parts.len();
        let mut x = 0;
        for run in row.chunk_by(|a, b| (a.alpha() == 255) == (b.alpha() == 255)) {
            if run[0].alpha() == 255 {
                parts.push(Place { x: x as i16, y: y as i16, w: run.len() as u16, h: 1 });
            }
            x += run.len();
        }
        let same = |(a, b): (&Place, &Place)| (a.x, a.w) == (b.x, b.w);
        let (before, now) = (&parts[above..start], &parts[start..]);
        if !now.is_empty() && before.len() == now.len() && before.iter().zip(now).all(same) {
            parts.truncate(start);
            parts[above..].iter_mut().for_each(|part| part.h += 1);
        } else {
            above = start;
        }
    }
    parts
}

pub fn introduce(x: &X, window: Window) -> Result<()> {
    let name = b"storm-bar\0Storm-bar\0";
    x.conn.change_property8(PropMode::REPLACE, window, AtomEnum::WM_CLASS, AtomEnum::STRING, name)?;
    x.conn.change_property8(PropMode::REPLACE, window, x.atoms._NET_WM_NAME, x.atoms.UTF8_STRING, b"storm-bar")?;
    x.set_numbers(window, x.atoms._NET_WM_WINDOW_TYPE, AtomEnum::ATOM, &[x.atoms._NET_WM_WINDOW_TYPE_DOCK])
}

#[cfg(test)]
mod tests {
    use tiny_skia::Color;

    use super::*;

    fn picture() -> Pixmap {
        let mut map = Pixmap::new(4, 3).unwrap();
        map.fill(Color::WHITE);
        map
    }

    fn part(x: i16, y: i16, w: u16, h: u16) -> Option<Place> {
        Some(Place { x, y, w, h })
    }

    #[test]
    fn sends_only_what_changed() {
        let old = picture();
        assert_eq!(changed(None, &old), part(0, 0, 4, 3));
        assert_eq!(changed(Some(&old), &old), None);
        let mut new = picture();
        for i in [5, 6, 9] {
            new.pixels_mut()[i] = PremultipliedColorU8::TRANSPARENT;
        }
        assert_eq!(changed(Some(&old), &new), part(1, 1, 2, 2));
    }

    #[test]
    fn cuts_off_what_cannot_be_seen_through() {
        let mut map = picture();
        map.pixels_mut()[0] = PremultipliedColorU8::TRANSPARENT;
        map.pixels_mut()[3] = PremultipliedColorU8::from_rgba(100, 100, 100, 200).unwrap();
        assert_eq!(cut(&mut map), [Place { x: 1, y: 0, w: 3, h: 1 }, Place { x: 0, y: 1, w: 4, h: 2 }]);
        assert_eq!(map.pixels()[3], PremultipliedColorU8::from_rgba(128, 128, 128, 255).unwrap());
    }
}
