use std::fs;
use std::io;
use std::os::fd::OwnedFd;
use std::path::PathBuf;

use rustix::fs::inotify::{self, CreateFlags, WatchFlags};
use serde::Deserialize;

const TEMPLATE: &str = include_str!("../config.toml");
const ROW_KEY: &str = "always_show_apps";

#[derive(Clone, Debug, Deserialize, PartialEq)]
#[serde(default)]
pub struct Settings {
    pub bottom_margin: f64,
    pub hide_bottom_panel: bool,
    pub always_show_apps: bool,
    pub vibration: bool,
    pub scale: f64,
}

impl Default for Settings {
    fn default() -> Self {
        Self { bottom_margin: 0.0, hide_bottom_panel: true, always_show_apps: false, vibration: true, scale: 0.0 }
    }
}

pub struct SettingsFile {
    path: PathBuf,
    watch: Option<OwnedFd>,
}

impl SettingsFile {
    pub fn open() -> Self {
        let dir = std::env::var_os("STORM_BAR_CONFIG_DIR").map(PathBuf::from).unwrap_or_else(|| {
            let home = || PathBuf::from(std::env::var_os("HOME").unwrap_or_default()).join(".config");
            std::env::var_os("XDG_CONFIG_HOME").map_or_else(home, PathBuf::from).join("storm-bar")
        });
        let path = dir.join("config.toml");
        if !path.exists() {
            let written = fs::create_dir_all(&dir).and_then(|()| fs::write(&path, TEMPLATE));
            if let Err(error) = written {
                eprintln!("storm-bar: cannot write {}: {error}", path.display());
            }
        }
        let watch = inotify::init(CreateFlags::CLOEXEC | CreateFlags::NONBLOCK).ok();
        let watch =
            watch.filter(|fd| inotify::add_watch(fd, &dir, WatchFlags::CLOSE_WRITE | WatchFlags::MOVED_TO).is_ok());
        Self { path, watch }
    }

    pub fn watch(&self) -> Option<&OwnedFd> {
        self.watch.as_ref()
    }

    pub fn forget_changes(&self) {
        let mut buffer = [0; 1024];
        if let Some(fd) = &self.watch {
            while rustix::io::read(fd, &mut buffer).is_ok_and(|read| read > 0) {}
        }
    }

    pub fn read(&self) -> Option<Settings> {
        let text = fs::read_to_string(&self.path)
            .inspect_err(|error| eprintln!("storm-bar: cannot read {}: {error}", self.path.display()))
            .ok()?;
        toml::from_str(&text).inspect_err(|error| eprintln!("storm-bar: {}: {error}", self.path.display())).ok()
    }

    pub fn save_app_row(&self, shown: bool) -> io::Result<()> {
        let text = fs::read_to_string(&self.path).unwrap_or_else(|_| TEMPLATE.to_owned());
        let temporary = self.path.with_extension("tmp");
        fs::write(&temporary, with_app_row(&text, shown))?;
        fs::rename(temporary, &self.path)
    }
}

fn with_app_row(text: &str, shown: bool) -> String {
    let is_row = |line: &str| line.split('=').next().is_some_and(|key| key.trim() == ROW_KEY);
    let setting = format!("{ROW_KEY} = {shown}");
    let mut lines: Vec<&str> = text.lines().collect();
    match lines.iter().position(|line| is_row(line)) {
        Some(i) => lines[i] = &setting,
        None => lines.push(&setting),
    }
    lines.join("\n") + "\n"
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn template_has_the_defaults() {
        assert_eq!(toml::from_str::<Settings>(TEMPLATE).unwrap(), Settings::default());
    }

    #[test]
    fn saving_the_row_keeps_everything_else() {
        let text = TEMPLATE.replace("bottom_margin = 0", "bottom_margin = 24");
        let saved: Settings = toml::from_str(&with_app_row(&text, true)).unwrap();
        assert_eq!(saved, Settings { bottom_margin: 24.0, always_show_apps: true, ..Settings::default() });
        assert!(with_app_row("", true).contains("always_show_apps = true"));
    }
}
