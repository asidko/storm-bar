use storm_bar_shared::gestures::{Direction, Point, Stroke};
use storm_bar_shared::windows::WindowId;

const DROP_MS: f64 = 50.0;

struct Drag {
    window: WindowId,
    size: (u16, u16),
    stroke: Stroke,
}

#[derive(Default)]
pub struct TitleDrag {
    pressed: bool,
    drag: Option<Drag>,
    thrown: Option<(f64, WindowId, Direction)>,
}

impl TitleDrag {
    pub fn press(&mut self) {
        *self = Self { pressed: true, ..Self::default() };
    }

    pub fn is_pressed(&self) -> bool {
        self.pressed
    }

    pub fn moved(&mut self, window: WindowId, size: (u16, u16), point: Point) {
        match &mut self.drag {
            Some(drag) if drag.window == window && drag.size == size => drag.stroke.add(point),
            Some(_) => *self = Self::default(),
            None => self.drag = Some(Drag { window, size, stroke: Stroke::new(point) }),
        }
    }

    pub fn release(&mut self, now: f64) -> Option<WindowId> {
        self.pressed = false;
        let drag = self.drag.take()?;
        self.thrown = drag.stroke.flick(now).map(|side| (now + DROP_MS, drag.window, side));
        Some(drag.window)
    }

    pub fn deadline(&self) -> Option<f64> {
        self.thrown.map(|(at, ..)| at)
    }

    pub fn take_throw(&mut self, now: f64) -> Option<(WindowId, Direction)> {
        self.thrown.take_if(|(at, ..)| *at <= now).map(|(_, window, side)| (window, side))
    }
}
