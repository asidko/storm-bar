# Tests of the prototype

They open `ui/` in a headless Chromium and use it with a finger and with a mouse. They need Node and Playwright, and nothing has to be running. If Playwright is installed somewhere else, name its `node_modules` folder in `NODE_PATH`.

```
node tests/run.js                  all tests, with the app row on touch and always visible, about 2 minutes
node tests/run.js 'slide|double'   only the tests whose name matches
node tests/strokes.mjs             60000 simulated slides against ui/gestures.js, 2 seconds, without a browser
node tests/random.js               1800 random gestures, some with a second finger, about a minute
node tests/random.js 500 7         500 gestures per page, starting from seed 7
node tests/native.mjs              20000 random strokes and window changes, in the prototype and in shared/, which have to agree
```

- Time is simulated. `hand.js` replaces the timers of the page, and every touch carries its own time. So waiting for 3 seconds takes no time, and timings can be checked to the millisecond. Use `h.wait(ms)` to let time pass.
- `cases/` holds the tests, one file per part of the bar. `s()` reads what is on the screen: windows, row, titles, what is picked.
- `ON=` or `ON=1` in front of `run.js` runs only one of the two row settings.
