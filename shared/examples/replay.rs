use std::io::stdin;
use std::str::SplitWhitespace;

use storm_bar_shared::config::SWIPE_START_PX;
use storm_bar_shared::gestures::{Direction, Picker, Point, Position, QuickSlides, Stroke, Travel};
use storm_bar_shared::windows::{Part, Place, Rect, Window, Windows};

fn main() {
    for line in stdin().lines().map_while(Result::ok) {
        let mut words = line.split_whitespace();
        match words.next() {
            Some("stroke") => stroke(words),
            Some("windows") => windows(words),
            _ => panic!("unknown line {line}"),
        }
    }
}

fn next<T: std::str::FromStr>(words: &mut SplitWhitespace) -> T {
    words.next().and_then(|word| word.parse().ok()).expect("one more value")
}

fn name(direction: Direction) -> &'static str {
    match direction {
        Direction::Up => "up",
        Direction::Down => "down",
        Direction::Left => "left",
        Direction::Right => "right",
    }
}

fn stroke(mut words: SplitWhitespace) {
    let is_home = next::<String>(&mut words) == "home";
    let lifted_at = next(&mut words);
    let mut points = Vec::new();
    while let Some(x) = words.next() {
        points.push(Point { x: x.parse().expect("x"), y: next(&mut words), t: next(&mut words) });
    }
    let mut stroke = Stroke::new(points[0]);
    let mut picker: Option<Picker> = None;
    let mut told = Vec::new();
    for point in &points[1..] {
        stroke.add(*point);
        if let Some(picker) = &mut picker {
            picker.follow(&stroke);
        } else if stroke.reach() >= SWIPE_START_PX {
            picker = if is_home {
                Picker::desktops(&stroke, 4, 2)
            } else {
                let slides = QuickSlides { up: Position { column: 1, row: 1 }, left: Position { column: 0, row: 0 } };
                Picker::apps(&stroke, vec![3, 4, 3, 2, 1, 1], 1, slides)
            };
        }
        told.push(picked(picker.as_ref()));
    }
    if let Some(picker) = &mut picker {
        picker.settle(&stroke, lifted_at);
    }
    told.push(picked(picker.as_ref()));
    println!("{} {}", told.join(" "), stroke.flick(lifted_at).map_or("none", name));
}

fn picked(picker: Option<&Picker>) -> String {
    picker.map_or("-".into(), |picker| format!("{}/{}", picker.position().column, picker.position().row))
}

fn windows(mut words: SplitWhitespace) {
    let (w, h) = (next(&mut words), next(&mut words));
    let list = (0..next(&mut words)).map(|id| Window {
        id,
        app: next(&mut words),
        desktop: next(&mut words),
        hidden: false,
        fullscreen: false,
        place: Place {
            rect: Rect { x: next(&mut words), y: next(&mut words), w: next(&mut words), h: next(&mut words) },
            part: None,
        },
        restore: None,
    });
    let mut windows = Windows { w, h, always_show_apps: false, desktop: 0, list: list.collect() };
    while let Some(change) = words.next() {
        match change {
            "focus" => windows.focus(next(&mut words)),
            "previousApp" => windows.open_previous_app(),
            "close" => windows.close(next(&mut words)),
            "closeApp" => windows.close_app(&next::<String>(&mut words)),
            "switchDesktop" => windows.switch_desktop(next(&mut words)),
            "hideCurrent" => windows.hide_current(),
            "showDesktop" => windows.show_desktop(),
            "toggleMaximize" => windows.toggle_maximize(),
            "makeTall" => windows.make_tall(),
            "cascade" => windows.cascade(),
            "toggleAppRow" => windows.toggle_app_row(),
            "moveBy" => windows.move_by(next(&mut words), Travel { x: next(&mut words), y: next(&mut words) }),
            "setFullscreen" => windows.set_fullscreen(next(&mut words), next(&mut words)),
            "fill" => {
                let id = next(&mut words);
                let side = match next::<String>(&mut words).as_str() {
                    "up" => Direction::Up,
                    "down" => Direction::Down,
                    "left" => Direction::Left,
                    _ => Direction::Right,
                };
                windows.throw(id, side);
            }
            _ => panic!("unknown change {change}"),
        }
        print!("{} | ", shown(&windows));
    }
    println!();
}

fn shown(windows: &Windows) -> String {
    let px = |value: f64| (value * 100.0).round() as i64;
    let place = |Place { rect, part }: Place| {
        let part = match part {
            Some(Part::All) => "all",
            Some(Part::Side(side)) => name(side),
            None => "-",
        };
        format!("{} {} {} {} {part}", px(rect.x), px(rect.y), px(rect.w), px(rect.h))
    };
    let list = windows.list.iter().map(|win| {
        let restore = win.restore.map_or("-".into(), place);
        format!("{} {} {} {} {} {restore}", win.id, win.desktop, win.hidden, win.fullscreen, place(win.place))
    });
    let columns = windows.columns_by_app().len();
    format!("{} {} {}", windows.desktop, columns, list.collect::<Vec<_>>().join(" "))
}
