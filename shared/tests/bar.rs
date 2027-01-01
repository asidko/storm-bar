use storm_bar_shared::bar::{Bar, Effect, Target, View};
use storm_bar_shared::gestures::Point;
use storm_bar_shared::taps::Button;
use storm_bar_shared::windows::{Place, Rect, Window, Windows};

const HAND: u32 = 1;
const THUMB: u32 = 2;

fn bar() -> Bar {
    let window = |id, app: &str| Window {
        id,
        app: app.into(),
        desktop: 0,
        hidden: false,
        fullscreen: false,
        place: Place { rect: Rect { x: 0.0, y: 0.0, w: 600.0, h: 400.0 }, part: None },
        restore: None,
    };
    let list = vec![window(1, "files"), window(2, "browser")];
    Bar::new(Windows { w: 1200.0, h: 800.0, always_show_apps: false, desktop: 0, list }, 4)
}

fn at(x: f64, y: f64, t: f64) -> Point {
    Point { x, y, t }
}

#[test]
fn home_slide_opens_the_desktops() {
    let mut bar = bar();
    bar.down(THUMB, at(150.0, 780.0, 0.0), Target::Button(Button::Home));
    for i in 1..=10 {
        let i = f64::from(i);
        bar.moved(THUMB, at(150.0, 780.0 - 13.0 * i, 9.0 * i));
    }
    assert_eq!(bar.view, Some(View::Desktops { picked: 0 }));
}

#[test]
fn a_press_on_a_button_takes_over_from_a_resting_hand() {
    let mut bar = bar();
    bar.down(THUMB, at(450.0, 780.0, 0.0), Target::Button(Button::Multitasking));
    bar.up(THUMB, at(450.0, 780.0, 50.0));
    bar.wake(1000.0);
    bar.down(HAND, at(150.0, 720.0, 1100.0), Target::Icon(0));
    bar.down(THUMB, at(750.0, 780.0, 1200.0), Target::Button(Button::Window));
    assert_eq!(bar.pressed, Some(Button::Window));
    bar.moved(THUMB, at(790.0, 780.0, 1220.0));
    bar.up(HAND, at(150.0, 720.0, 1230.0));
    assert!(bar.is_moving_window());
    assert_eq!(bar.windows.current().map(|window| window.id), Some(1));
}

#[test]
fn the_first_of_two_fingers_on_the_buttons_wins() {
    let mut bar = bar();
    bar.down(HAND, at(1050.0, 780.0, 0.0), Target::Button(Button::Back));
    bar.down(THUMB, at(150.0, 780.0, 20.0), Target::Button(Button::Home));
    bar.up(THUMB, at(150.0, 780.0, 60.0));
    assert_eq!(bar.pressed, Some(Button::Back));
    bar.up(HAND, at(1050.0, 780.0, 100.0));
    bar.wake(1000.0);
    assert!(bar.take_effects().contains(&Effect::Back));
    assert!(bar.windows.list.iter().all(|window| !window.hidden));
}
