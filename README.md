# storm-bar

[![release](https://img.shields.io/github/v/release/asidko/storm-bar)](https://github.com/asidko/storm-bar/releases/latest)
[![license: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

A bottom bar with Android-like gestures for XFCE. Made for touch screens, works with a mouse too.

![The bar in its transparent, light and dark style, on a normal and on an e-ink screen](docs/styles.png)

## Install

Runs on XFCE in Termux with Termux:X11, and on XFCE on Linux, on arm64 and x86_64.

```
curl -fsSL https://raw.githubusercontent.com/asidko/storm-bar/main/install.sh | sh
```

It starts the bar right away and adds it to the autostart of XFCE. In Termux:X11, set the touchscreen input mode to direct touch. For vibration, install the Termux:API app and run `pkg install termux-api`. To update, run the same line again.

Your desktop stays as it is: the bar doesn't change your panels, shortcuts or any other setting of XFCE. A panel at the bottom stays visible, with the bar right above it.

To remove the bar, with its settings:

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

Tap Multitasking, then the gear at the right end of the app row.

- **Style**: transparent, light or dark.
- **Screen**: normal, or e-ink with black, white and clear outlines.
- **Always show apps**: keeps the app row visible.
- **Vibration**: a tick for every button and step.
- **Cover the bottom panel**: puts the bar over a panel at the bottom instead of above it.
- **Size** and **Bottom margin**: apply when the settings close. The margin keeps the bar away from an edge that the device uses for its own swipes.

The same settings are in `~/.config/storm-bar/config.toml`, applied as soon as the file is saved.

The transparent style and soft shadows need the compositor of XFCE (Settings, Window Manager Tweaks, Compositor). Without it, the bar keeps its shapes and becomes solid.

## Build from source

```
rustup target add aarch64-unknown-linux-musl
cargo build --release --target aarch64-unknown-linux-musl
```

## License

[MIT](LICENSE)
