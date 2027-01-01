use std::error::Error;
use std::os::unix::net::UnixStream;
use std::path::PathBuf;
use std::time::Instant;

use x11rb::connection::{Connection as _, RequestConnection as _};
use x11rb::protocol::xfixes::{ConnectionExt as _, SelectionEventMask};
use x11rb::protocol::xproto::*;
use x11rb::rust_connection::{DefaultStream, RustConnection};
use x11rb::wrapper::ConnectionExt as _;

pub type Result<T> = std::result::Result<T, Box<dyn Error>>;

pub const MASTERS: u16 = 1;
const DEPTH_WITH_ALPHA: u8 = 32;

x11rb::atom_manager! {
    pub Atoms: AtomsCookie {
        MANAGER,
        UTF8_STRING,
        WM_CHANGE_STATE,
        WM_TRANSIENT_FOR,
        _GTK_FRAME_EXTENTS,
        _NET_ACTIVE_WINDOW,
        _NET_CLIENT_LIST,
        _NET_CLIENT_LIST_STACKING,
        _NET_CLOSE_WINDOW,
        _NET_CURRENT_DESKTOP,
        _NET_FRAME_EXTENTS,
        _NET_MOVERESIZE_WINDOW,
        _NET_NUMBER_OF_DESKTOPS,
        _NET_WM_CM_S0,
        _NET_WM_DESKTOP,
        _NET_WM_ICON,
        _NET_WM_NAME,
        _NET_WM_STATE,
        _NET_WM_STATE_FULLSCREEN,
        _NET_WM_STATE_HIDDEN,
        _NET_WM_STATE_MAXIMIZED_HORZ,
        _NET_WM_STATE_MAXIMIZED_VERT,
        _NET_WM_STATE_SKIP_TASKBAR,
        _NET_WM_STRUT_PARTIAL,
        _NET_WM_WINDOW_TYPE,
        _NET_WM_WINDOW_TYPE_DOCK,
        _NET_WM_WINDOW_TYPE_NORMAL,
        _NET_WM_WINDOW_TYPE_DIALOG,
        _STORM_BAR,
        _XSETTINGS_S0,
        _XSETTINGS_SETTINGS,
    }
}

pub struct X {
    pub conn: RustConnection,
    pub root: Window,
    pub depth: u8,
    pub visual: Visualid,
    pub colormap: Colormap,
    pub pen: Gcontext,
    pub atoms: Atoms,
    pub time: std::cell::Cell<Timestamp>,
}

impl X {
    pub fn connect() -> Result<Self> {
        let (conn, screen) = open_display()?;
        conn.prefetch_maximum_request_bytes();
        let atoms = Atoms::new(&conn)?.reply()?;
        let screen = &conn.setup().roots[screen];
        let root = screen.root;
        let with_alpha = screen.allowed_depths.iter().find(|depth| depth.depth == DEPTH_WITH_ALPHA);
        let with_alpha = with_alpha.and_then(|depth| depth.visuals.iter().find(|v| v.class == VisualClass::TRUE_COLOR));
        let (depth, visual) =
            with_alpha.map_or((screen.root_depth, screen.root_visual), |visual| (DEPTH_WITH_ALPHA, visual.visual_id));
        let colormap = conn.generate_id()?;
        conn.create_colormap(ColormapAlloc::NONE, colormap, root, visual)?;
        let (sheet, pen) = (conn.generate_id()?, conn.generate_id()?);
        conn.create_pixmap(depth, sheet, root, 1, 1)?;
        conn.create_gc(pen, sheet, &CreateGCAux::new())?;
        conn.free_pixmap(sheet)?;
        Ok(Self { conn, root, depth, visual, colormap, pen, atoms, time: std::cell::Cell::new(x11rb::CURRENT_TIME) })
    }

    pub fn watch_compositor(&self) -> Result<()> {
        self.conn.xfixes_query_version(5, 0)?.reply()?;
        let changes = SelectionEventMask::SET_SELECTION_OWNER
            | SelectionEventMask::SELECTION_WINDOW_DESTROY
            | SelectionEventMask::SELECTION_CLIENT_CLOSE;
        self.conn.xfixes_select_selection_input(self.root, self.atoms._NET_WM_CM_S0, changes)?;
        Ok(())
    }

    pub fn can_blend(&self) -> bool {
        self.depth == DEPTH_WITH_ALPHA && self.owner(self.atoms._NET_WM_CM_S0).is_some()
    }

    pub fn screen_size(&self) -> Result<(u16, u16)> {
        let geometry = self.conn.get_geometry(self.root)?.reply()?;
        Ok((geometry.width, geometry.height))
    }

    fn property(&self, window: Window, property: Atom) -> Option<GetPropertyReply> {
        let reply = self.conn.get_property(false, window, property, AtomEnum::ANY, 0, 1 << 22).ok()?.reply().ok()?;
        (reply.value_len > 0).then_some(reply)
    }

    pub fn numbers(&self, window: Window, property: Atom) -> Vec<u32> {
        let reply = self.property(window, property);
        reply.and_then(|reply| reply.value32().map(Iterator::collect)).unwrap_or_default()
    }

    pub fn number(&self, window: Window, property: Atom) -> Option<u32> {
        self.numbers(window, property).first().copied()
    }

    pub fn bytes(&self, window: Window, property: Atom) -> Option<Vec<u8>> {
        self.property(window, property).map(|reply| reply.value)
    }

    pub fn text(&self, window: Window, property: Atom) -> Option<String> {
        self.bytes(window, property).map(|bytes| String::from_utf8_lossy(&bytes).into_owned())
    }

    pub fn ask(&self, window: Window, message: Atom, data: [u32; 5]) -> Result<()> {
        let event = ClientMessageEvent::new(32, window, message, data);
        let mask = EventMask::SUBSTRUCTURE_REDIRECT | EventMask::SUBSTRUCTURE_NOTIFY;
        self.conn.send_event(false, self.root, mask, event)?;
        Ok(())
    }

    pub fn window_scaling(&self) -> Option<f64> {
        let owner = self.owner(self.atoms._XSETTINGS_S0)?;
        let settings = self.bytes(owner, self.atoms._XSETTINGS_SETTINGS)?;
        xsetting(&settings, "Gdk/WindowScalingFactor").filter(|scale| *scale > 0).map(f64::from)
    }

    pub fn watch_settings(&self) -> Result<()> {
        if let Some(owner) = self.owner(self.atoms._XSETTINGS_S0) {
            let events = ChangeWindowAttributesAux::new().event_mask(EventMask::PROPERTY_CHANGE);
            self.conn.change_window_attributes(owner, &events)?;
        }
        Ok(())
    }

    fn owner(&self, selection: Atom) -> Option<Window> {
        let reply = self.conn.get_selection_owner(selection).ok()?.reply().ok()?;
        (reply.owner != x11rb::NONE).then_some(reply.owner)
    }

    pub fn set_numbers(&self, window: Window, property: Atom, kind: AtomEnum, values: &[u32]) -> Result<()> {
        self.conn.change_property32(PropMode::REPLACE, window, property, kind, values)?;
        Ok(())
    }
}

fn open_display() -> Result<(RustConnection, usize)> {
    let display = std::env::var("DISPLAY").ok().filter(|name| !name.is_empty()).unwrap_or_else(|| ":0".into());
    let error = match x11rb::connect(Some(&display)) {
        Ok(connected) => return Ok(connected),
        Err(error) => error,
    };
    let number = display.trim_start_matches(':').split('.').next().unwrap_or_default().to_owned();
    let folders = [
        std::env::var_os("TMPDIR").map(PathBuf::from),
        std::env::var_os("PREFIX").map(|prefix| PathBuf::from(prefix).join("tmp")),
    ];
    for folder in folders.into_iter().flatten() {
        if let Ok(stream) = UnixStream::connect(folder.join(".X11-unix").join(format!("X{number}"))) {
            let (stream, _) = DefaultStream::from_unix_stream(stream)?;
            return Ok((RustConnection::connect_to_stream(stream, 0)?, 0));
        }
    }
    Err(format!("cannot open the display {display:?}: {error}").into())
}

fn xsetting(bytes: &[u8], wanted: &str) -> Option<i32> {
    let big_endian = *bytes.first()? == 1;
    let u16_at = |at: usize| -> Option<usize> {
        let raw = bytes.get(at..at + 2)?.try_into().ok()?;
        Some(usize::from(if big_endian { u16::from_be_bytes(raw) } else { u16::from_le_bytes(raw) }))
    };
    let u32_at = |at: usize| -> Option<u32> {
        let raw = bytes.get(at..at + 4)?.try_into().ok()?;
        Some(if big_endian { u32::from_be_bytes(raw) } else { u32::from_le_bytes(raw) })
    };
    let padded = |length: usize| length.next_multiple_of(4);
    let count = u32_at(8)?;
    let mut at = 12;
    for _ in 0..count {
        let kind = *bytes.get(at)?;
        let length = u16_at(at + 2)?;
        let name = bytes.get(at + 4..at + 4 + length)?;
        at += 4 + padded(length) + 4;
        match kind {
            0 if name == wanted.as_bytes() => return u32_at(at).map(|value| value as i32),
            0 => at += 4,
            1 => at += 4 + padded(u32_at(at)? as usize),
            _ => at += 8,
        }
    }
    None
}

pub struct Clock {
    started: Instant,
    last: Option<(Timestamp, f64)>,
    offset: f64,
}

impl Clock {
    pub fn new() -> Self {
        Self { started: Instant::now(), last: None, offset: 0.0 }
    }

    fn local(&self) -> f64 {
        self.started.elapsed().as_secs_f64() * 1000.0
    }

    pub fn now(&self) -> f64 {
        self.local() + self.offset
    }

    pub fn event(&mut self, time: Timestamp) -> f64 {
        let ms = match self.last {
            Some((last, ms)) => ms + f64::from(time.wrapping_sub(last) as i32),
            None => {
                self.offset = f64::from(time) - self.local();
                f64::from(time)
            }
        };
        self.offset = self.offset.max(ms - self.local());
        if self.last.is_none_or(|(_, last)| ms >= last) {
            self.last = Some((time, ms));
        }
        ms
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_a_number_between_other_settings() {
        let mut bytes = vec![0, 0, 0, 0, 1, 0, 0, 0, 3, 0, 0, 0];
        bytes.extend([1, 0, 3, 0, b'N', b'e', b't', 0, 9, 0, 0, 0, 5, 0, 0, 0, b'H', b'e', b'l', b'l', b'o', 0, 0, 0]);
        bytes.extend([2, 0, 1, 0, b'C', 0, 0, 0, 9, 0, 0, 0, 1, 0, 2, 0, 3, 0, 4, 0]);
        bytes.extend([0, 0, 3, 0, b'D', b'p', b'i', 0, 9, 0, 0, 0, 2, 0, 0, 0]);
        assert_eq!(xsetting(&bytes, "Dpi"), Some(2));
        assert_eq!(xsetting(&bytes, "Net"), None);
        assert_eq!(xsetting(&bytes[..20], "Dpi"), None);
    }

    #[test]
    fn time_goes_on_when_the_counter_starts_again() {
        let mut clock = Clock::new();
        let before = clock.event(u32::MAX - 5);
        assert_eq!(clock.event(10) - before, 16.0);
    }
}
