<p align="center">
  <img src="docs/screenshots/banner.png" alt="storm-bar on a tablet: a row of app icons with a settings gear, and below it the four buttons Home, Multitasking, Window and Back.">
</p>

# storm-bar :cloud_with_lightning: - Android-like gestures for the XFCE desktop

[![Rust](https://img.shields.io/badge/Rust-2024-B7410E?style=for-the-badge&logo=rust&logoColor=white)](https://www.rust-lang.org)
[![XFCE](https://img.shields.io/badge/XFCE-4.18+-2284F2?style=for-the-badge&logo=xfce&logoColor=white)](https://www.xfce.org)
[![Release](https://img.shields.io/github/v/release/asidko/storm-bar?style=for-the-badge&logo=github)](https://github.com/asidko/storm-bar/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/asidko/storm-bar/ci.yml?branch=main&style=for-the-badge&label=CI)](https://github.com/asidko/storm-bar/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue?style=for-the-badge)](LICENSE)

<p align="center">
  <a href="#install">Install</a> &middot; <a href="#gestures">Gestures</a> &middot; <a href="#configuration">Configuration</a> &middot; <a href="#how-it-compares">Compare</a> &middot; <a href="#build-from-source">Build</a> &middot; <a href="#contributing">Contributing</a>
</p>

A bottom bar that switches, moves and closes windows with taps, slides and throws of one finger. It is made for touch screens and the thumb of the hand that holds the device, and works with a mouse too. It runs on Linux, and on Android in Termux with Termux:X11.

<p align="center">
  <img src="docs/screenshots/demo.gif" width="360" alt="A finger picks a window of the same app, switches to another app, throws a window to the upper half of the screen, changes the desktop and tries the three styles in the settings.">
</p>

## What's new in v1.0.0

The first release:

- **Four buttons, one thumb:** Home, Multitasking, Window and Back do everything close to where the finger already is.
- **Three styles:** transparent, light and dark, each with a version for e-ink screens.
- **All settings behind a gear** in the app row, applied right away.
- **Your desktop stays as it is:** the bar changes no setting of XFCE, and one command removes it.

## Why

XFCE is light enough for a tablet, a phone or an old convertible, but it is made for a mouse. With a finger, every switch of a window, every move and every resize is a small target, often in the far corner of the screen.

storm-bar brings all of it to the bottom edge. The gestures are the ones you know from Android, they start after a few millimeters, and the two most important ones work without looking: slide up for the other window of an app, slide left for the previous app.

## Install

**Install script** *(recommended).* For XFCE on X11, on arm64 and x86_64, on Linux and in Termux:

```sh
curl -fsSL https://raw.githubusercontent.com/asidko/storm-bar/main/install.sh | sh
```

The bar starts right away and then together with XFCE. To update, run the same line again. To remove the bar with its settings:

```sh
curl -fsSL https://raw.githubusercontent.com/asidko/storm-bar/main/install.sh | sh -s -- --remove
```

**Manual.** Download the file for your processor from [Releases](https://github.com/asidko/storm-bar/releases/latest), then make it executable and start it:

```sh
chmod +x storm-bar-linux-x86_64
./storm-bar-linux-x86_64
```

**On Android,** run the install line in Termux, set the touchscreen input mode of Termux:X11 to direct touch, and install the Termux:API app and its package (`pkg install termux-api`) if you want to feel the buttons. If the swipes of Android get in the way at the lower edge, raise the bottom margin in the settings.

## Gestures

**Home**

- Tap: hide the current window. Double tap: hide all of them.
- Slide up and hold: pick another desktop.

**Multitasking**

- Quick slide up: the other window of the same app.
- Quick slide left: the previous app. A double tap does the same.
- Slide and hold: pick any open window, up and down for the windows of an app, left and right for the apps.
- Tap: show the open apps. Tap an icon to open its app, or slide it far up to close the whole app.
- Triple tap: keep the open apps always visible.

**Window**

- Tap: maximize, or restore.
- Slide: move the window. Throw it to a side, and it fills that half of the screen.
- Double tap: full width, three quarters of the height.
- Triple tap: cascade all windows, so that each title bar is easy to reach.

**Back**

- Tap: back. Double tap: forward. For browsers, file managers and every other app that knows the side buttons of a mouse.

[concept.md](concept.md) describes every detail.

## Configuration

Tap Multitasking, then the gear at the right end of the row. Each change applies at once, only the size and the bottom margin wait until the settings close.

<p align="center">
  <img src="docs/screenshots/styles.png" alt="The transparent, light and dark style with the titles of three windows open, above on a normal screen and below on an e-ink screen.">
</p>

The same settings are in `~/.config/storm-bar/config.toml`, and apply as soon as you save the file:

```toml
style = "transparent"       # or "light", "dark"
screen = "normal"           # or "eink", for black, white and clear outlines
always_show_apps = false    # keeps the row of open apps visible
vibration = true            # needs Termux:API
cover_bottom_panel = false  # true puts the bar over a panel at the bottom
scale = 0                   # size of the bar: 1, 1.5, 2 and so on, 0 follows XFCE
bottom_margin = 0           # lifts the bar above the edge, in px
```

The transparent style and the shadows need the compositor of XFCE (Settings, Window Manager Tweaks, Compositor). Without it the bar keeps its shapes and becomes solid.

## How it compares

- **[Docklike Taskbar](https://docs.xfce.org/panel-plugins/xfce4-docklike-plugin/start)** groups the windows of each app in the XFCE panel and starts pinned apps. storm-bar starts nothing, so keep your panel for that. It switches, moves and closes what is open, without small targets.
- **[Touchegg](https://github.com/JoseExposito/touchegg)** turns gestures with two or more fingers on a touch screen into actions. storm-bar needs one thumb, and you see where to start and what you will get before you let go.
- **[Phosh](https://phosh.mobi/)** and **[Plasma Mobile](https://plasma-mobile.org/)** are complete interfaces for phones. storm-bar is one small program on top of the XFCE that you already have.

## Build from source

```sh
git clone https://github.com/asidko/storm-bar
cd storm-bar
cargo build --release
./target/release/storm-bar
```

## About the code

storm-bar is a single program of about 3 MB, written in Rust. It draws itself and talks to the screen directly, without GTK, Qt or a browser inside. The only big library in it takes care of the text, so window titles in any language look right.

## Related

- **PC Keyboard** :keyboard: - an Android keyboard with Esc, Ctrl, Alt, Win, arrows and F1 to F12, for desktops in Termux:X11 and terminals. [asidko/pc-keyboard](https://github.com/asidko/pc-keyboard)
- **TouchpadEmulator toggle** :iphone: - turns the touchpad emulation of Linux phones on and off from the quick settings of GNOME. [asidko/gnome-touchpad-emulator-toggle](https://github.com/asidko/gnome-touchpad-emulator-toggle)

## Contributing

Bug reports and pull requests are welcome. I keep an eye on this repo and will gladly merge good changes. To change how the bar looks or behaves, start with the prototype in `ui/`, which runs in any browser, and with [concept.md](concept.md).

## License

[MIT](LICENSE)
