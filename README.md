# storm-bar

A bottom bar with Android-like gestures for XFCE. Made for touch screens, works with a mouse too.

## Install

Runs on XFCE in Termux with Termux:X11, and on XFCE on Linux, on arm64 and x86_64.

```
curl -fsSL https://raw.githubusercontent.com/asidko/storm-bar/main/install.sh | sh
```

It starts the bar right away and adds it to the autostart of XFCE. In Termux:X11, set the touchscreen input mode to direct touch. For vibration, install the Termux:API app and run `pkg install termux-api`.

To remove it:

```
curl -fsSL https://raw.githubusercontent.com/asidko/storm-bar/main/install.sh | sh -s -- --remove
```

## Gestures

- **Home**: tap hides the current window, double tap hides all windows, slide up shows the desktops.
- **Multitasking**: tap shows the open apps, double tap goes back to the previous app, triple tap keeps the app row visible. Slide up for the other windows of the app, slide left for the previous app.
- **Window**: tap maximizes, double tap makes the window wide, triple tap cascades all windows. Slide moves the window, a flick throws it to that half of the screen.
- **Back**: tap goes back, double tap goes forward.

Everything is described in [concept.md](concept.md).

## Settings

`~/.config/storm-bar/config.toml`, applied as soon as the file is saved:

```toml
bottom_margin = 0
hide_bottom_panel = true
always_show_apps = false
vibration = true
scale = 0
```

Each setting is explained in the file.

## Build from source

```
rustup target add aarch64-unknown-linux-musl
cargo build --release --target aarch64-unknown-linux-musl
```
