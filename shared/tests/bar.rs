use storm_bar_shared::bar::{Bar, Effect, Target, View};
use storm_bar_shared::gestures::Point;
use storm_bar_shared::layout::Layout;
use storm_bar_shared::settings::{Setting, Settings, Style};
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
    Bar::new(Windows { w: 1200.0, h: 800.0, always_show_apps: false, desktop: 0, list }, 4, Settings::default())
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

fn tap(bar: &mut Bar, target: Target, t: f64) {
    bar.down(THUMB, at(0.0, 0.0, t), target);
    bar.up(THUMB, at(0.0, 0.0, t + 50.0));
}

#[test]
fn the_gear_opens_the_settings_and_closes_them_again() {
    let mut bar = bar();
    tap(&mut bar, Target::Button(Button::Multitasking), 0.0);
    bar.wake(1000.0);
    tap(&mut bar, Target::Gear, 1000.0);
    assert_eq!(bar.view, Some(View::Settings));
    bar.take_effects();
    tap(&mut bar, Target::Setting(Setting::Style, 2), 1100.0);
    assert_eq!((bar.settings.style, bar.take_effects()), (Style::Dark, vec![Effect::Tick, Effect::SaveSettings]));
    tap(&mut bar, Target::Setting(Setting::Style, 2), 1200.0);
    assert_eq!(bar.take_effects(), []);
    tap(&mut bar, Target::Popup, 1300.0);
    assert_eq!(bar.view, Some(View::Settings));
    tap(&mut bar, Target::Gear, 1400.0);
    assert!(bar.is_row_open() && bar.view != Some(View::Settings));
    tap(&mut bar, Target::Gear, 1500.0);
    tap(&mut bar, Target::Outside, 1600.0);
    assert_eq!(bar.view, None);
}

#[test]
fn steps_go_to_the_next_listed_value() {
    let mut settings = Settings { scale: 1.4, bottom_margin: 48.0, ..Settings::default() };
    settings.press(Setting::BottomMargin, 1);
    settings.press(Setting::Size, 1);
    assert_eq!((settings.scale, settings.bottom_margin), (1.5, 48.0));
    settings.press(Setting::Size, 0);
    settings.press(Setting::BottomMargin, 0);
    assert_eq!((settings.scale, settings.bottom_margin), (1.25, 40.0));
}

#[test]
fn many_icons_and_the_gear_share_the_row_evenly() {
    let mut bar = bar();
    bar.windows.always_show_apps = true;
    for id in 3..=10 {
        let window = Window { id, app: format!("app {id}"), ..bar.windows.list[0].clone() };
        bar.windows.list.push(window);
    }
    let layout = Layout::of(&bar, 360.0);
    let middle = |rect: &Rect| rect.x + rect.w / 2.0;
    let mut middles: Vec<f64> = layout.cells.iter().map(middle).collect();
    middles.extend(layout.gear.as_ref().map(middle));
    assert_eq!((middles.len(), middles[0], middles[1]), (11, 45.0, 135.0));
    assert!(middles[1..].windows(2).all(|pair| (pair[1] - pair[0] - 217.0 / 9.5).abs() < 0.01));
    bar.windows.list.truncate(2);
    assert_eq!(Layout::of(&bar, 360.0).gear.as_ref().map(middle), Some(315.0));
}
