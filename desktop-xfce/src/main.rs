mod app;
mod draw;
mod look;
mod overlay;
mod paint;
mod settings;
mod title_drag;
mod vibration;
mod wm;
mod x;

use std::process::ExitCode;

const HELP: &str = concat!(
    "storm-bar ",
    env!("CARGO_PKG_VERSION"),
    " - a bottom bar for XFCE, made for fingers

usage: storm-bar [option]

  --log-input   print every touch the bar gets
  --version     print the version
  --help        print this help

Settings are in ~/.config/storm-bar/config.toml and apply as soon as the file is saved.
A newly started bar replaces the running one."
);

fn main() -> ExitCode {
    let argument = std::env::args().nth(1);
    match argument.as_deref() {
        None | Some("--log-input") => {}
        Some("--help" | "-h") => {
            println!("{HELP}");
            return ExitCode::SUCCESS;
        }
        Some("--version") => {
            println!("storm-bar {}", env!("CARGO_PKG_VERSION"));
            return ExitCode::SUCCESS;
        }
        Some(other) => {
            eprintln!("storm-bar: unknown option {other}, see storm-bar --help");
            return ExitCode::from(2);
        }
    }
    match app::App::start(argument.is_some()).and_then(app::App::run) {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("storm-bar: {error}");
            ExitCode::FAILURE
        }
    }
}
