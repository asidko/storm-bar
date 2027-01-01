const { test, TICK, PULSE, BAR, tall, near, ok, same, titles, waited, rect, like } = require('../helpers')

const half = {
  up: ({ w, h }) => [0, 0, w, (h - BAR) / 2],
  down: ({ w, h }) => [0, (h - BAR) / 2, w, (h - BAR) / 2],
  left: ({ w, h }) => [0, 0, w / 2, h - BAR],
  right: ({ w, h }) => [w / 2, 0, w / 2, h - BAR],
}
const isHalf = (a, side) => like(rect(a.windows[0]), half[side](a.screen), 1.1)
const dirs = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }

test('window tap: maximize down to the bar, tap again restores', async ({ h, b, s }) => {
  const from = (await s()).windows[0]
  await h.tap(...b.window)
  await h.wait()
  let a = await s()
  let w = a.windows[0]
  waited(a)
  ok(near(w.x, 0) && near(w.y, 0) && near(w.w, a.screen.w) && near(w.y + w.h, a.bar.y), 'maximized', w)
  await h.tap(...b.window)
  await h.wait()
  same((await s()).windows[0], from, 'restored')
})

test('window double tap: full width, 75% high, centered above the bar', async ({ h, b, s }) => {
  await h.tap(...b.window, 2)
  await h.wait()
  const a = await s()
  const w = a.windows[0]
  ok(near(w.x, 0) && near(w.w, a.screen.w) && near(w.h, tall(a)), 'size', w)
  ok(near(w.y, a.screen.h - BAR - w.y - w.h), 'centered', w)
})

test('window triple tap: cascade at once', async ({ h, b, s }) => {
  await h.tap(...b.window, 3)
  const a = await s()
  const H = a.screen.h
  same(titles(a), ['Terminal 2', 'Thunar', 'Terminal', 'Web'], 'order')
  const step = (H - BAR - tall(a)) / 3
  a.windows.forEach((w, i) =>
    ok(near(w.w, a.screen.w) && near(w.h, tall(a)) && near(w.y, step * (3 - i)) && near(w.x, i * 12), `window ${i}`, w),
  )
  ok(near(a.windows[0].y + a.windows[0].h, a.bar.y), 'front touches the bar')
})

test('window triple tap: a single window touches the bar too', async ({ h, b, s, icon }) => {
  await h.down(...b.home)
  await h.slide(0, -12, 150)
  await h.slide(0, -50, 500)
  await h.up()
  same([(await s()).desktop, titles(await s())], [3, []], 'desktop 3 is empty')
  await icon('Settings')
  await h.tap(...b.window, 3)
  const a = await s()
  const [w] = a.windows
  same(titles(a), ['Settings'], 'one')
  ok(near(w.x, 0) && near(w.y + w.h, a.bar.y) && near(w.h, tall(a)), 'place', w)
})

test('window triple tap: more than five, the rest minimized', async ({ h, b, s, icon }) => {
  for (const n of ['Settings', 'Web', 'Mousepad']) {
    await h.tap(...b.home, 2)
    await icon(n)
  }
  await h.tap(...b.home, 2)
  await h.tap(...b.window, 3)
  const a = await s()
  same(titles(a), ['Mousepad 2', 'Web 2', 'Settings', 'Terminal 2', 'Thunar'], 'five most recent')
  const strip = a.windows[3].y - a.windows[4].y
  await h.tap(a.screen.x + a.windows[4].x + 40, a.screen.y + a.windows[4].y + strip / 2)
  same(titles(await s())[0], 'Thunar', 'top border of the oldest can be tapped')
})

test('window grab: after 10 px, no jump, exactly with the finger, stays when dropped', async ({ h, b, s }) => {
  const from = (await s()).windows[0]
  await h.down(...b.window)
  await h.slide(-5, -8, 100)
  same((await s()).buzz, [TICK], 'not yet')
  same((await s()).windows[0].x, from.x, 'not moved')
  await h.by(0, -2, 16)
  let a = await s()
  same(a.buzz, [TICK, PULSE], 'grabbed')
  ok(near(a.windows[0].x, from.x) && near(a.windows[0].y, from.y), 'no jump', [a.windows[0], from])
  let x = a.windows[0].x
  let y = a.windows[0].y
  for (const [dx, dy] of [
    [-10, -15],
    [30, 7],
    [3, 90],
    [-60, -2],
    [0.5, 0.5],
  ]) {
    await h.slide(dx, dy, 200)
    x += dx
    y += dy
    a = await s()
    ok(near(a.windows[0].x, x) && near(a.windows[0].y, y), 'follows', [a.windows[0], x, y])
  }
  await h.up(150)
  a = await s()
  ok(near(a.windows[0].x, x) && near(a.windows[0].y, y) && near(a.windows[0].w, from.w), 'dropped', a.windows[0])
})

test('window move: push up past the top, then down works at once', async ({ h, b, s }) => {
  await h.down(...b.window)
  await h.slide(0, -12, 100)
  await h.slide(0, -300, 900)
  ok(near((await s()).windows[0].y, 0), 'at the top')
  await h.slide(0, 200, 800)
  ok(near((await s()).windows[0].y, 200), 'down at once', (await s()).windows[0].y)
  await h.up(200)
  ok(near((await s()).windows[0].y, 200), 'stays')
})

test('window move: never leaves the screen completely, also on the sides', async ({ h, b, s }) => {
  await h.down(...b.window)
  await h.slide(-12, 0, 100)
  await h.slide(-900, 0, 2600, 80)
  let a = await s()
  ok(near(a.windows[0].x + a.windows[0].w, 64), 'left', a.windows[0])
  await h.slide(40, 0, 300)
  ok(near((await s()).windows[0].x + a.windows[0].w, 104), 'back at once')
  await h.slide(900, 0, 2600, 80)
  a = await s()
  ok(near(a.windows[0].x, a.screen.w - 64), 'right', a.windows[0])
  await h.slide(0, 900, 2600, 80)
  a = await s()
  ok(near(a.windows[0].y, a.screen.h - BAR - 64), 'bottom', a.windows[0])
  await h.up(300)
})

test('throw: short flicks from the button, all sides, lengths and speeds', async ({ h, b, s }) => {
  for (const [side, [dx, dy]] of Object.entries(dirs))
    for (const [len, ms, until] of [
      [20, 60, 0.8],
      [26, 80, 0.75],
      [40, 90, 0.7],
      [40, 150, 0.7],
      [70, 180, 0.7],
      [120, 200, 0.7],
    ]) {
      await h.down(...b.window, 500)
      await h.curve(dx * len, dy * len, ms, until)
      await h.up(10)
      ok(isHalf(await s(), side), `${side} ${len}px ${ms}ms`, (await s()).windows[0])
    }
  same((await s()).buzz.slice(0, 3), [TICK, PULSE, TICK], 'press, grab, throw')
})

test('throw: slanted, after holding, sparse samples, rolling lift', async ({ h, b, s }) => {
  for (const [side, [dx, dy]] of Object.entries(dirs)) {
    const along = 40
    const across = 20
    await h.down(...b.window, 500)
    await h.curve(dx * along + dy * across, dy * along + dx * across, 90, 0.75)
    await h.up(10)
    ok(isHalf(await s(), side), `slanted ${side}`)
    await h.down(...b.window, 500)
    await h.by(0, 0, 700)
    await h.curve(dx * 30, dy * 30, 80, 0.75)
    await h.up(10)
    ok(isHalf(await s(), side), `after holding ${side}`)
    await h.down(...b.window, 500)
    await h.curve(dx * 50, dy * 50, 130, 0.77, 3)
    await h.up(25)
    ok(isHalf(await s(), side), `30 Hz ${side}`)
    await h.down(...b.window, 500)
    await h.curve(dx * 60, dy * 60, 130, 0.77, 2)
    await h.up(12)
    ok(isHalf(await s(), side), `20 Hz ${side}`)
    await h.down(...b.window, 500)
    await h.curve(dx * 45, dy * 45, 110, 0.7)
    await h.by(-dx * 2 + 1, -dy * 2 - 1, 8)
    await h.up(8)
    ok(isHalf(await s(), side), `rolling back ${side}`)
  }
})

test('throw and quick opening swipe: the system hides the first pixels of a movement', async ({ h, b, s }) => {
  for (const hide of [8, 12, 15])
    for (const [side, [dx, dy]] of Object.entries(dirs)) {
      await h.down(...b.window, 500)
      await h.by(0, 0, 150)
      await h.curve(dx * 45, dy * 45, 110, 0.75, 6, hide)
      await h.up(10)
      ok(isHalf(await s(), side), `${side}, ${hide} px hidden`)
    }
  for (const hide of [8, 12, 15])
    for (const [len, ms] of [
      [40, 90],
      [80, 130],
      [140, 190],
    ]) {
      await h.down(...b.home)
      await h.by(0, 0, 150)
      await h.curve(0, -len, ms, 0.9, undefined, hide)
      same((await s()).picked, 1, `${len} px swipe, ${hide} px hidden`)
      await h.up(8)
    }
})

test('throw: flick at the end of a move, with and without a pause', async ({ h, b, s }) => {
  for (const [side, [dx, dy]] of Object.entries(dirs)) {
    await h.down(...b.window, 500)
    await h.slide(-dy * 50 - dx * 20, -60, 600)
    await h.by(0, 0, 200)
    await h.curve(dx * 50, dy * 50, 100, 0.72)
    await h.up(10)
    ok(isHalf(await s(), side), `after a pause ${side}`)
    await h.down(...b.window, 500)
    await h.slide(20, -70, 700)
    await h.curve(dx * 70, dy * 70, 120, 0.72)
    await h.up(10)
    ok(isHalf(await s(), side), `out of a move ${side}`)
  }
})

test('no throw: normal and fast moves stay where released', async ({ h, b, s }) => {
  for (const [name, move] of Object.entries({
    'fast, slows down, lifts at once': async () => {
      await h.curve(-110, -90, 260)
      await h.up(8)
    },
    'very fast and long': async () => {
      await h.curve(140, -160, 300)
      await h.up(8)
    },
    'fast, lifted a bit early': async () => {
      await h.curve(-130, 90, 320, 0.88)
      await h.up(8)
    },
    'fast, then a pause': async () => {
      await h.slide(120, -60, 130)
      await h.up(90)
    },
    'small nudge': async () => {
      await h.curve(22, -6, 260)
      await h.up(8)
    },
    'tiny quick nudge': async () => {
      await h.curve(13, 0, 70, 0.9)
      await h.up(8)
    },
    'slow drag lifted while moving': async () => {
      await h.slide(-60, -40, 400)
      await h.up(8)
    },
    'steady drag lifted while moving': async () => {
      await h.slide(-130, -60, 420)
      await h.up(8)
    },
    'steady drag over 0.6 px/ms lifted while moving': async () => {
      await h.slide(-150, -250, 450)
      await h.up(8)
    },
    'slow drag, the thumb rolls forward while it lifts': async () => {
      await h.slide(-100, -30, 450)
      await h.by(-5, -1, 10)
      await h.by(-4, -1, 10)
      await h.by(-3, 0, 10)
      await h.up(8)
    },
    'slow drag that gets faster in its last 60 ms': async () => {
      await h.slide(80, -60, 400)
      await h.slide(20, -15, 60, 6)
      await h.up(8)
    },
    'slow drag with a rolling lift': async () => {
      await h.slide(50, -30, 500)
      await h.by(0, 0, 150)
      await h.by(4, 0, 10)
      await h.by(4, 0, 10)
      await h.up(8)
    },
  })) {
    await h.down(...b.window, 500)
    await move()
    const a = await s()
    ok(!Object.keys(dirs).some(side => isHalf(a, side)), name, a.windows[0])
  }
  ok(
    !(await s()).buzz.slice(0).some((v, i, all) => v === TICK && all[i - 1] === PULSE && all[i + 1] === TICK),
    'no throw tick',
  )
})

test('title bar: drag moves 1:1, flick throws, close button closes', async ({ h, s, mid }) => {
  let a = await s()
  const from = a.windows[0]
  await h.down(...(await mid('.window.active header')))
  await h.slide(0, 12, 120)
  await h.slide(-20, 60, 400)
  await h.up(150)
  a = await s()
  ok(near(a.windows[0].y, from.y + 60, 2.1) && near(a.windows[0].x, from.x - 20, 2.1), 'moved', [from, a.windows[0]])
  same(a.buzz, [PULSE], 'pulse')
  for (const [side, [dx, dy]] of Object.entries(dirs)) {
    await h.down(...(await mid('.window.active header')))
    await h.curve(dx * 40, dy * 40, 100, 0.72)
    await h.up(10)
    ok(isHalf(await s(), side), `throw ${side}`)
  }
  await h.tap(...(await mid('.window.active .frame button')))
  same(titles(await s()), ['Thunar', 'Terminal', 'Web'], 'closed')
})

test('title bar: dragging a window behind brings it to the front', async ({ h, s }) => {
  const a = await s()
  const web = a.windows[3]
  await h.down(a.screen.x + web.x + 60, a.screen.y + web.y + 10)
  await h.slide(5, 60, 500)
  await h.up(150)
  same(titles(await s())[0], 'Web', 'front')
})
