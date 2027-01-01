use crate::config::*;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Point {
    pub x: f64,
    pub y: f64,
    pub t: f64,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Travel {
    pub x: f64,
    pub y: f64,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Direction {
    Up,
    Down,
    Left,
    Right,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Position {
    pub column: usize,
    pub row: usize,
}

impl Travel {
    fn between(a: Point, b: Point) -> Self {
        Self { x: b.x - a.x, y: b.y - a.y }
    }

    pub fn length(self) -> f64 {
        self.x.hypot(self.y)
    }

    pub fn direction(self) -> Direction {
        if self.x.abs() > self.y.abs() {
            if self.x > 0.0 { Direction::Right } else { Direction::Left }
        } else if self.y > 0.0 {
            Direction::Down
        } else {
            Direction::Up
        }
    }

    fn slide_direction(self) -> Option<Direction> {
        let Self { x, y } = self;
        if self.length() < SWIPE_START_PX {
            None
        } else if -y >= if x > 0.0 { x / 2.0 } else { -x } {
            Some(Direction::Up)
        } else if y > 2.0 * x.abs() {
            Some(Direction::Down)
        } else if x > 0.0 {
            Some(Direction::Right)
        } else {
            Some(Direction::Left)
        }
    }

    fn turns_right(self) -> bool {
        self.x > 2.0 * self.y.abs()
    }

    fn speed(self) -> f64 {
        self.length() / SPEED_MS
    }
}

pub struct Stroke {
    points: Vec<Point>,
    reach: f64,
}

impl Stroke {
    pub fn new(origin: Point) -> Self {
        Self { points: vec![origin], reach: 0.0 }
    }

    pub fn origin(&self) -> Point {
        self.points[0]
    }

    pub fn last(&self) -> Point {
        self.points[self.points.len() - 1]
    }

    pub fn reach(&self) -> f64 {
        self.reach
    }

    pub fn total(&self) -> Travel {
        Travel::between(self.origin(), self.last())
    }

    pub fn delta(&self) -> Travel {
        let before = self.points.len().saturating_sub(2);
        Travel::between(self.points[before], self.last())
    }

    pub fn add(&mut self, point: Point) {
        let origin = self.origin();
        let moves_late = self.points.len() == 1 && point.t - origin.t > REST_MS;
        if moves_late {
            self.points.push(Point { t: point.t - REST_MS, ..origin });
        }
        self.points.push(point);
        self.reach = self.reach.max(self.total().length());
    }

    fn position_at(&self, time: f64) -> Point {
        let next = self.points.partition_point(|point| point.t <= time);
        if next == 0 {
            return self.points[0];
        }
        if next == self.points.len() {
            return self.last();
        }
        let (a, b) = (self.points[next - 1], self.points[next]);
        let part = (time - a.t) / (b.t - a.t);
        Point { x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part, t: time }
    }

    fn travel(&self, ms: f64) -> Travel {
        Travel::between(self.position_at(self.last().t - ms), self.last())
    }

    pub fn flick(&self, lifted_at: f64) -> Option<Direction> {
        if lifted_at - self.last().t > REST_MS {
            return None;
        }
        let release = self.travel(SPEED_MS);
        let recent = self.travel(AVERAGE_MS);
        let px = release.length();
        let recent_px_same_way = ((recent.x * release.x + recent.y * release.y) / px).max(0.0);
        let gain = px / SPEED_MS - recent_px_same_way / AVERAGE_MS;
        (gain >= FLICK_GAIN).then(|| release.direction())
    }

    pub fn is_swipe_up(&self) -> bool {
        self.total().y <= -SWIPE_START_PX
    }

    fn is_opening_swipe(&self) -> bool {
        let travel = self.travel(SPEED_MS);
        travel.speed() > OPENING_SPEED && travel.direction() == Direction::Up
    }

    fn is_quick_slide(&self) -> bool {
        let travel = self.travel(SPEED_MS);
        travel.speed() > SLIDE_SPEED && !travel.turns_right()
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct QuickSlides {
    pub up: Position,
    pub left: Position,
}

impl QuickSlides {
    fn of(&self, stroke: &Stroke) -> Option<Position> {
        match stroke.total().slide_direction()? {
            Direction::Up => Some(self.up),
            Direction::Left => Some(self.left),
            _ => None,
        }
    }
}

enum Opening {
    Desktops(Position),
    Apps(QuickSlides),
}

impl Opening {
    fn position(&self, stroke: &Stroke) -> Option<Position> {
        match self {
            Self::Desktops(start) => stroke.is_opening_swipe().then_some(*start),
            Self::Apps(slides) if stroke.is_quick_slide() => slides.of(stroke),
            Self::Apps(_) => None,
        }
    }
}

pub struct Picker {
    sizes: Vec<usize>,
    opening: Option<Opening>,
    opened_at: f64,
    rows_after_ms: f64,
    column: usize,
    rows: Vec<usize>,
    low: Travel,
    high: Travel,
    before: Option<(Position, f64)>,
}

impl Picker {
    pub fn desktops(stroke: &Stroke, count: usize, current: usize) -> Option<Self> {
        let start = Position { column: 0, row: current };
        stroke.is_swipe_up().then(|| Self::new(stroke, vec![count], start, Opening::Desktops(start), 0.0))
    }

    pub fn apps(stroke: &Stroke, sizes: Vec<usize>, button: usize, slides: QuickSlides) -> Option<Self> {
        let starts = match stroke.total().slide_direction()? {
            Direction::Up | Direction::Left => true,
            Direction::Right => stroke.total().x >= STEP_PX,
            Direction::Down => false,
        };
        let start = slides.of(stroke).unwrap_or(Position { column: button, row: 0 });
        starts.then(|| Self::new(stroke, sizes, start, Opening::Apps(slides), SLIDE_MS))
    }

    fn new(stroke: &Stroke, sizes: Vec<usize>, start: Position, opening: Opening, rows_after_ms: f64) -> Self {
        let (origin, last) = (stroke.origin(), stroke.last());
        let sideways = sizes.len() > 1 && stroke.total().slide_direction() == Some(Direction::Right);
        let from = Travel { x: if sideways { origin.x } else { last.x }, y: last.y.max(origin.y - SWIPE_START_PX) };
        let mut picker = Self {
            rows: Vec::new(),
            column: 0,
            sizes,
            opening: Some(opening),
            opened_at: last.t,
            rows_after_ms,
            low: from,
            high: from,
            before: None,
        };
        picker.go_to(start);
        picker.follow(stroke);
        if sideways {
            picker.before = None;
        }
        picker
    }

    pub fn position(&self) -> Position {
        Position { column: self.column, row: self.rows[self.column] }
    }

    fn go_to(&mut self, Position { column, row }: Position) {
        self.column = column;
        self.rows = vec![0; self.sizes.len()];
        self.rows[column] = row;
    }

    fn count_from(&mut self, x: f64, y: f64) {
        self.low = Travel { x, y };
        self.high = Travel { x, y };
    }

    pub fn follow(&mut self, stroke: &Stroke) -> bool {
        let last = stroke.last();
        let from = self.position();
        if let Some(opening) = &self.opening {
            if let Some(opened) = opening.position(stroke) {
                self.go_to(opened);
                self.count_from(last.x, last.y);
            } else if last.t - self.opened_at >= SPEED_MS {
                self.opening = None;
            }
        }
        while self.step(last) {}
        let changed = self.position() != from;
        if changed {
            self.before = Some((from, last.t));
        }
        changed
    }

    fn step(&mut self, Point { x, y, t }: Point) -> bool {
        self.low = Travel { x: self.low.x.min(x), y: self.low.y.min(y) };
        self.high = Travel { x: self.high.x.max(x), y: self.high.y.max(y) };
        let (low, high) = (self.low, self.high);

        let sideways = if self.sizes.len() > 1 { (x - low.x).max(high.x - x) } else { 0.0 };
        let upright = (y - low.y).max(high.y - y);
        if sideways.max(upright) < STEP_PX {
            return false;
        }
        if sideways > upright {
            let right = x - low.x > high.x - x;
            self.column = neighbour(self.column, right, self.sizes.len());
            self.count_from(if right { low.x + STEP_PX } else { high.x - STEP_PX }, y);
        } else {
            let up = high.y - y > y - low.y;
            if t - self.opened_at >= self.rows_after_ms {
                let row = &mut self.rows[self.column];
                *row = neighbour(*row, up, self.sizes[self.column]);
            }
            self.count_from(x, if up { high.y - STEP_PX } else { low.y + STEP_PX });
        }
        true
    }

    pub fn settle(&mut self, stroke: &Stroke, lifted_at: f64) {
        let Some((before, t)) = self.before else { return };
        let rolled = lifted_at - t < REST_MS && stroke.travel(REST_MS).length() < SWIPE_START_PX;
        if rolled {
            self.column = before.column;
            self.rows[before.column] = before.row;
        }
    }
}

fn neighbour(index: usize, forward: bool, count: usize) -> usize {
    if forward { (index + 1).min(count - 1) } else { index.saturating_sub(1) }
}
