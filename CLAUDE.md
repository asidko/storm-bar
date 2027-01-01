# storm-bar

An Android-like bottom bar for desktop environments.

## How we work

The design comes first, and the code follows it. It has two parts:

- `ui/` is a working prototype of the bar and the **source of truth** for its look, gestures, sizes and timings.
- `concept.md` explains the same behavior in words. If the two disagree, the prototype wins, and `concept.md` needs fixing.

Rules:

- To change how the bar looks or behaves, change the prototype and `concept.md` first, then update the implementations to match.
- If the design doesn't cover a case, ask and add the answer to `concept.md`. Otherwise each desktop ends up behaving differently.
- The "Open questions" in `concept.md` are not decided yet. Ask before building something that depends on one.

## How we check

- Agree on the check before building: what to look at, where, and when it counts as passed.
- After a small change, run only the affected tests (`node tests/run.js 'name'`) and look at a screenshot of what changed.
- Before a commit that changes `ui/`, run the full suite once: `run.js`, `strokes.mjs` and `random.js`. `tests/README.md` tells how.
- After a change in `shared/`, run `node tests/native.mjs`: it compares the Rust code with the prototype on random cases, in a few seconds.
- After a change in `desktop-xfce/`, run `python3 desktop-xfce/tests/run.py 'name'` for the affected tests. Before a commit run all of them, with `1/2` and `2/2` side by side. It uses the bar on a throwaway XFCE desktop, with a mouse. Nothing here can send real touches, those are checked on a tablet.
- New behavior gets its test in the same commit.

## Code

The bar itself is written in Rust. Each desktop has its own separate native implementation: they share the design, not the UI code.

- `shared/`: common modules used by more than one desktop
- `ui/`: the prototype, a web page built with React. Only the bar and its views get implemented natively. The desktop, icons and windows around it are a mock that gives the bar something to control, so keep them minimal.
- `tests/`: the tests of the prototype, and the comparison of `shared/` with it
- `icons/`: the app icon. `storm-bar.svg` is the main one, `storm-bar-pink.svg` is the alternative for places where the dark one doesn't fit. The PNG and ICO files are exported from the SVG.
- `desktop-xfce/`: the bar for XFCE on X11. `install.sh` installs it.
- `desktop-windows/`
- `desktop-kde/`
- `desktop-gnome/`
- `desktop-macos/`

Right now we only work on XFCE and Windows. The other desktops come later, so don't create or plan for them yet.
