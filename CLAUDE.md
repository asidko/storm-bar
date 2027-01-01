# storm-bar

An Android-like bottom bar for desktop environments.

## How we work

The design comes first, and the code follows it. It has two parts:

- `ui/index.html` is a working prototype of the bar and the **source of truth** for its look, gestures, sizes and timings. The numbers are in `SPEC` at the top of the script.
- `concept.md` explains the same behavior in words. If the two disagree, the prototype wins, and `concept.md` needs fixing.

Rules:

- To change how the bar looks or behaves, change the prototype and `concept.md` first, then update the implementations to match.
- If the design doesn't cover a case, ask and add the answer to `concept.md`. Otherwise each desktop ends up behaving differently.
- The "Open questions" in `concept.md` are not decided yet. Ask before building something that depends on one.

## Code

The bar itself is written in Rust. Each desktop has its own separate native implementation: they share the design, not the UI code.

- `shared/`: common modules used by more than one desktop
- `ui/`: the prototype, one HTML file with React from a CDN and no build step. Only the part marked THE BAR gets implemented. The part marked THE MOCK is a fake desktop that gives the bar something to control, so keep it minimal.
- `desktop-xfce/`
- `desktop-windows/`
- `desktop-kde/`
- `desktop-gnome/`
- `desktop-macos/`

Right now we only work on XFCE and Windows. The other desktops come later, so don't create or plan for them yet.
