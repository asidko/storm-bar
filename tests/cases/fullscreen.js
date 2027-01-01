const {
  test,
  ON,
  near,
  ok,
  same,
  titles,
  flip,
  names,
  above,
  sound,
  iconOf,
  slideUp,
  slideLeft,
  quickLeft,
  OTHER,
  triple,
  fills,
} = require('../helpers')

const play = async ({ h, b, s, mid }) => {
  await h.down(...b.multitasking)
  await h.slide(0, -12, 150)
  await h.slide(49, 0, 400)
  same((await s()).picked, 'Parole', 'pick')
  await h.up()
  await h.tap(...(await mid('.window.active .parole button')))
}

test('fullscreen: bar hides, app fills the screen', async t => {
  await play(t)
  const a = await t.s()
  ok(!a.bar, 'bar hidden')
  const w = a.windows[0]
  ok(near(w.x, 0) && near(w.y, 0) && near(w.w, a.screen.w) && near(w.h, a.screen.h), 'fills', w)
})

test('fullscreen: swipe up from the bottom edge shows the bar for 3 s over the app', async t => {
  const { h, s } = t
  await play(t)
  let a = await s()
  const x = a.screen.x + a.screen.w / 2
  const bottom = a.screen.y + a.screen.h
  await h.down(x, bottom - 60)
  await h.slide(0, -40, 200)
  await h.up()
  ok(!(await s()).bar, 'not from the middle')
  for (const start of [bottom - 6, bottom + 8]) {
    await h.down(x, start)
    await h.slide(0, -14, 90)
    a = await s()
    ok(a.bar, 'bar shown')
    ok(near(a.windows[0].h, a.screen.h), 'app keeps its size')
    await h.up()
    await h.wait(3200)
    a = await s()
    ok(!a.bar, 'hidden again')
    const shown = a.times.barHidden - a.times.up
    ok(near(shown, 3000, 121), 'after 3 s', shown)
  }
})

test(
  'fullscreen: using the shown bar keeps it, leaving fullscreen brings it back for good',
  async t => {
    const { h, b, s, mid } = t
    await play(t)
    const a = await s()
    const edge = async () => {
      await h.down(a.screen.x + 100, a.screen.y + a.screen.h - 6)
      await h.slide(0, -16, 90)
      await h.up()
    }
    await edge()
    await h.wait(1800)
    await h.tap(...b.back)
    await h.wait(1800)
    let now = await s()
    ok(now.bar, 'three more seconds after a press')
    same(now.windows[0].page, 'Harbor.mp4', 'back works')
    await h.wait(1500)
    now = await s()
    ok(!now.bar && now.times.barHidden - now.times.up < 3250, 'hides')
    await h.tap(...(await mid('.window.active .parole button')))
    now = await s()
    ok(now.bar && !now.windows[0].fullscreen, 'left')
    await h.wait(3300)
    ok((await s()).bar, 'for good')
  },
  { slow: true },
)

test('fullscreen: bar actions work from there', async t => {
  const { h, b, s, mid } = t
  await play(t)
  const a = await s()
  const edge = async () => {
    await h.down(a.screen.x + 100, a.screen.y + a.screen.h - 6)
    await h.slide(0, -16, 90)
    await h.up()
  }
  await edge()
  await flip(h, b)
  let now = await s()
  same([titles(now)[0], !!now.bar], ['Terminal 2', true], 'previous app, bar visible')
  await h.wait(3300)
  ok((await s()).bar, 'stays while the app is not fullscreen')
  await flip(h, b)
  now = await s()
  ok(now.windows[0].fullscreen, 'still fullscreen when back')
  await h.wait(3300)
  ok(!(await s()).bar, 'hidden again')
  await edge()
  await h.tap(...b.window)
  await h.wait()
  now = await s()
  ok(!now.windows[0].fullscreen && now.bar, 'Window leaves fullscreen', now.windows[0])
  await h.tap(...(await mid('.window.active .parole button')))
  if (!(await s()).bar) await edge()
  await h.tap(...b.home)
  now = await s()
  same([titles(now), !!now.bar], [['Mousepad'], true], 'home')
})

test(
  'fullscreen: pushing the mouse against the edge shows the bar',
  async t => {
    const { h, s } = t
    await play(t)
    const a = await s()
    const x = a.screen.x + a.screen.w / 2
    const bottom = a.screen.y + a.screen.h
    await h.hover(x, bottom - 50)
    await h.hover(x, bottom - 15)
    ok(!(await s()).bar, 'not near the edge')
    await h.hover(x, bottom - 1)
    ok((await s()).bar, 'at the edge')
    await h.hover(x + 20, bottom - 20)
    await h.wait(2000)
    await h.hover(x, bottom - 22)
    await h.wait(2000)
    ok((await s()).bar, 'stays while pointing at it')
    await h.hover(x, bottom - 200)
    await h.wait(3200)
    ok(!(await s()).bar, 'hides')
  },
  { mode: 'mouse' },
)

test(
  'row, on: hides with the bar in fullscreen and comes back with it',
  async t => {
    const { h, s, mid } = t
    await play(t)
    let a = await s()
    same([a.bar, a.row], [null, null], 'hidden')
    await h.down(a.screen.x + 100, a.screen.y + a.screen.h - 6)
    await h.slide(0, -16, 90)
    await h.up()
    a = await s()
    sound(a)
    same(
      [above(a, 0), above(a), a.windows[0].fullscreen, near(a.windows[0].h, a.screen.h)],
      ['terminal', 'parole', true, true],
      'over the app',
    )
    await h.tap(...(await iconOf(mid, 'web')))
    a = await s()
    same([titles(a)[0], Boolean(a.row)], ['Web', true], 'an icon works there')
    await h.wait(3300)
    ok((await s()).row, 'stays')
  },
  { off: false, slow: true },
)

test(
  'row, on: over a fullscreen app the gear keeps the bar like a button does',
  async t => {
    const { h, s, mid } = t
    await play(t)
    let a = await s()
    await h.down(a.screen.x + 100, a.screen.y + a.screen.h - 6)
    await h.slide(0, -16, 90)
    await h.up()
    const gear = await mid('.gear .tile')
    await h.wait(2000)
    await h.tap(...gear)
    await h.wait(3300)
    ok((await s()).popup, 'the settings stay')
    await h.tap(...gear)
    await h.wait(2000)
    a = await s()
    same([a.popup, Boolean(a.bar)], [null, true], 'the bar stays a moment longer')
    await h.wait(1200)
    ok(!(await s()).bar, 'and hides')
  },
  { off: false, slow: true },
)

test(
  'fullscreen: the row opens over the app, the bar stays with it, and a slide goes away and back',
  async t => {
    const { h, b, s } = t
    await play(t)
    let a = await s()
    const edge = async () => {
      await h.down(a.screen.x + 100, a.screen.y + a.screen.h - 6)
      await h.slide(0, -16, 90)
      await h.up()
    }
    await edge()
    if (!ON) {
      await h.tap(...b.multitasking)
      await h.wait(3400)
      a = await s()
      sound(a)
      same([names(a)[0], above(a)], ['terminal', 'parole'], 'still there after 3 s')
      ok(near(a.windows[0].h, a.screen.h), 'the app keeps its size')
      await h.tap(a.screen.x + a.screen.w / 2, a.screen.y + 40)
      a = await s()
      same([a.view, a.windows[0].fullscreen], [null, true], 'tap outside')
    }
    await h.wait(3300)
    ok(!(await s()).bar, 'the bar hides again')
    await edge()
    await quickLeft(t)
    a = await s()
    same([titles(a)[0], a.desktop, !!a.bar], ['Terminal 2', 1, true], 'away')
    await quickLeft(t)
    a = await s()
    same(
      [a.windows[0].title, a.windows[0].fullscreen, a.desktop, !!a.bar],
      ['Parole', true, 2, true],
      'and back, still fullscreen, bar over it',
    )
    await quickLeft(t)
    same([titles(await s())[0], !!(await s()).bar], ['Terminal 2', true], 'again')
  },
  { slow: true },
)

test(
  'home tap: a fullscreen app behind comes forward with the bar still there',
  async t => {
    const { h, b, s } = t
    await play(t)
    const a = await s()
    await h.down(a.screen.x + 100, a.screen.y + a.screen.h - 6)
    await h.slide(0, -16, 90)
    await h.up()
    await slideLeft(t)
    await h.slide(98, 0, 700)
    same((await s()).picked, 'Mousepad', 'pick')
    await h.up()
    await h.wait(3300)
    ok((await s()).bar, 'bar')
    await h.tap(...b.home)
    let now = await s()
    same([titles(now), now.windows[0].fullscreen, !!now.bar], [['Parole'], true, true], 'video in front, bar over it')
    await h.wait(1500)
    await h.tap(...b.home)
    now = await s()
    same([titles(now), !!now.bar], [[], true], 'next tap hides it too')
  },
  { slow: true },
)

test(
  'triple tap: in fullscreen only the bar changes, and the window adapts when it comes back',
  async t => {
    const { h, b, s, mid } = t
    await slideUp(t)
    await h.slide(49.5, 0, 500)
    await h.up()
    await h.tap(...b.window)
    await h.wait()
    await h.tap(...(await mid('.window.active .parole button')))
    const a0 = await s()
    ok(!a0.bar && a0.windows[0].fullscreen, 'fullscreen')
    await h.down(a0.screen.x + 100, a0.screen.y + a0.screen.h - 6)
    await h.slide(0, -16, 90)
    await h.up()
    await triple(t)
    let a = await s()
    same(
      [a.reserved, a.view, a.windows[0].title, a.windows[0].fullscreen, near(a.bar.h, OTHER, 0.1)],
      [OTHER, null, 'Parole', true, true],
      'the bar over the app',
    )
    ok(near(a.windows[0].h, a.screen.h), 'the app keeps its size')
    same(titles(a), titles(a0), 'same windows')
    await h.wait(3200)
    ok(!(await s()).bar, 'hides after 3 s')
    await h.tap(...(await mid('.window.active .parole button')))
    await fills(t, 'back')
    ok((await s()).bar, 'the bar is back')
  },
  { slow: true },
)
