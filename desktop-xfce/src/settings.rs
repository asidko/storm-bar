use std::fs;
use std::io;
use std::os::fd::OwnedFd;
use std::path::PathBuf;

use rustix::fs::inotify::{self, CreateFlags, WatchFlags};
use storm_bar_shared::settings::Settings;
use toml::Table;

const TEMPLATE: &str = include_str!("../config.toml");
const OLD_KEY: &str = "hide_bottom_panel";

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
        let mut file = Self { path: dir.join("config.toml"), watch: None };
        let written = fs::create_dir_all(&dir).and_then(|()| file.edit(completed));
        if let Err(error) = written {
            eprintln!("storm-bar: cannot write {}: {error}", file.path.display());
        }
        let watch = inotify::init(CreateFlags::CLOEXEC | CreateFlags::NONBLOCK).ok();
        file.watch =
            watch.filter(|fd| inotify::add_watch(fd, &dir, WatchFlags::CLOSE_WRITE | WatchFlags::MOVED_TO).is_ok());
        file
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

    pub fn save(&self, settings: &Settings) -> io::Result<()> {
        self.edit(|text| changed(text, settings))
    }

    fn edit(&self, change: impl Fn(&str) -> String) -> io::Result<()> {
        let old = match fs::read_to_string(&self.path) {
            Err(error) if error.kind() != io::ErrorKind::NotFound => return Err(error),
            read => read.unwrap_or_default(),
        };
        let new = change(&old);
        if new == old {
            return Ok(());
        }
        let temporary = self.path.with_extension("tmp");
        fs::write(&temporary, new)?;
        fs::rename(temporary, &self.path)
    }
}

fn key_of(line: &str) -> Option<&str> {
    line.split_once('=').map(|(key, _)| key.trim())
}

fn completed(text: &str) -> String {
    let Ok(table) = text.parse::<Table>() else { return text.to_owned() };
    if text.trim().is_empty() {
        return TEMPLATE.to_owned();
    }
    let mut lines: Vec<&str> = text.lines().collect();
    if let Some(i) = lines.iter().position(|line| key_of(line) == Some(OLD_KEY)) {
        let comments = lines[..i].iter().rev().take_while(|line| line.starts_with('#')).count();
        lines.drain(i - comments..=i);
    }
    let missing = |block: &&str| block.lines().find_map(key_of).is_some_and(|key| !table.contains_key(key));
    for block in TEMPLATE.split("\n\n").filter(missing) {
        lines.extend(["", block.trim_end()]);
    }
    lines.join("\n") + "\n"
}

fn changed(text: &str, settings: &Settings) -> String {
    let table = |settings: &Settings| Table::try_from(settings).unwrap_or_default();
    let (old, new) = (toml::from_str(text).map(|old| table(&old)).unwrap_or_default(), table(settings));
    let mut lines: Vec<String> = text.lines().map(str::to_owned).collect();
    for (key, value) in new.iter().filter(|(key, value)| old.get(*key) != Some(value)) {
        let value = value.as_float().map_or_else(|| value.to_string(), |number| number.to_string());
        let setting = format!("{key} = {value}");
        match lines.iter().position(|line| key_of(line) == Some(key)) {
            Some(i) => lines[i] = setting + lines[i].find(" #").map_or("", |comment| &lines[i][comment..]),
            None => lines.push(setting),
        }
    }
    lines.join("\n") + "\n"
}

#[cfg(test)]
mod tests {
    use storm_bar_shared::settings::{Screen, Style};

    use super::*;

    fn read(text: &str) -> Settings {
        toml::from_str(text).unwrap()
    }

    #[test]
    fn template_has_the_defaults() {
        assert_eq!(read(TEMPLATE), Settings::default());
        assert_eq!(completed(""), TEMPLATE);
        assert_eq!(completed(TEMPLATE), TEMPLATE);
    }

    #[test]
    fn saving_a_setting_keeps_everything_else() {
        let text = TEMPLATE.replace("bottom_margin = 0", "bottom_margin = 30 # my tablet");
        let wanted =
            Settings { style: Style::Dark, screen: Screen::Eink, scale: 1.5, bottom_margin: 24.0, ..read(&text) };
        let saved = changed(&text, &wanted);
        assert_eq!(read(&saved), wanted);
        assert!(saved.contains("bottom_margin = 24 # my tablet") && saved.contains("\nscale = 1.5\n"));
        assert_eq!(saved.lines().count(), text.lines().count());
        assert_eq!(read(&changed("", &wanted)), wanted);
        assert_eq!(read(&changed("bottom_margin = oops", &wanted)), wanted);
    }

    #[test]
    fn a_file_of_an_older_version_gets_the_new_settings() {
        let old = "# Mine.\nbottom_margin = 24\n\n# Hides the panel.\nhide_bottom_panel = true\n";
        let new = completed(old);
        assert_eq!(read(&new), Settings { bottom_margin: 24.0, ..Settings::default() });
        assert!(new.starts_with("# Mine.\nbottom_margin = 24\n") && new.contains("style = \"transparent\""));
        assert!(!new.contains("hide_bottom_panel") && !new.contains("# Hides"));
        assert_eq!(completed("bottom_margin = oops"), "bottom_margin = oops");
    }
}
