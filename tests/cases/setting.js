const {
  test,
  ON,
  TICK,
  BAR,
  OPEN,
  near,
  ok,
  same,
  titles,
  waited,
  ALL,
  atOnce,
  ORDER,
  COUNTS,
  names,
  counts,
  framed,
  sound,
  openRow,
  iconOf,
  closeRow,
  flickIcon,
  slideUp,
  quickLeft,
  OTHER,
  triple,
  rect,
  like,
  freeOf,
  fills,
} = require('../helpers')

const throwSides = { left: [-30, 0], right: [30, 0], up: [0, -30], down: [0, 30] }
const halfOf = (a, side) => {
  const w = a.screen.w
  const f = freeOf(a)
  return { left: [0, 0, w / 2, f], right: [w / 2, 0, w / 2, f], up: [0, 0, w, f / 2], down: [0, f / 2, w, f / 2] }[side]
}
const openTitles2 = async (t, app) => {
  await openRow(t)
  await t.h.down(...(await iconOf(t.mid, app)))
  await t.h.slide(40, 0, 200)
  await t.h.up()
}

test('double tap: waits for a third tap with the row still there, then flips between two apps', async t => {
  const { h, b, s, page } = t
  for (const [want, from] of [
    ['Thunar', 'Terminal 2'],
    ['Terminal 2', 'Thunar'],
  ]) {
    await page.evaluate(() => (seenViews.length = 0))
    await h.tap(...b.multitasking, 2)
    let a = await s()
    same([titles(a)[0], a.view, Boolean(a.row), framed(a)], [from, OPEN, true, null], 'not yet, the row is there')
    await h.wait()
    a = await s()
    same([titles(a)[0], a.view, Boolean(a.row), a.reserved], [want, null, ON, BAR], 'then the previous app')
    waited(a)
    same(a.seen.filter(Boolean), ON ? [] : ['apps'], 'the row opens once')
    await h.wait()
    same([titles(await s())[0], (await s()).view], [want, null], 'nothing more')
  }
  await openRow(t)
  await h.tap(...b.multitasking, 2)
  await h.wait()
  let a = await s()
  same([titles(a)[0], a.view], ['Thunar', null], 'from the open row')
  await openTitles2(t, 'thunar')
  await h.tap(...b.multitasking, 2)
  await h.wait()
  a = await s()
  same([titles(a)[0], a.view], ['Terminal 2', null], 'with something picked before')
})

test('double tap: anything else right after it comes second', async t => {
  const { h, b, s } = t
  const w = (await s()).windows[0]
  await Promise.all([h.tap(...b.multitasking, 2), h.tap(...b.window, 1, 60)])
  await h.wait()
  let a = await fills(t, 'Window')
  same([titles(a)[0], a.reserved], ['Thunar', BAR], 'acts on the app that came')
  await h.tap(...b.window)
  await h.wait()
  await Promise.all([h.tap(...b.multitasking, 2), h.tap(...b.home, 1, 60)])
  a = await s()
  same(titles(a), ['Thunar', 'Terminal', 'Web'], 'Home hides the app that came')
  await h.wait()
  await quickLeft(t)
  same(titles(await s())[0], 'Terminal 2', 'back')
  same(rect((await s()).windows[0]), rect(w), 'same place')
  await Promise.all([h.tap(...b.multitasking, 2), quickLeft(t, 60)])
  a = await s()
  same([titles(a)[0], a.view], ['Terminal 2', null], 'a quick slide goes back')
  await h.wait()
  same([titles(await s())[0], (await s()).view], ['Terminal 2', null], 'nothing later')
  await h.tap(...b.multitasking, 2)
  await h.wait(280)
  await h.tap(...b.multitasking)
  a = await s()
  same([titles(a)[0], a.reserved], ['Thunar', BAR], 'a late third tap is a new first one')
  same([a.view, Boolean(a.row)], [OPEN, true], 'which shows the row')
  await closeRow(t)
  await h.wait()
  same((await s()).reserved, BAR, 'setting untouched')
})

test('triple tap: switches the row on and off at once, and never switches apps on the way', async t => {
  const { h, s, page } = t
  const first = await s()
  same(first.reserved, BAR, 'start')
  for (const want of [OTHER, BAR, OTHER, BAR]) {
    await page.evaluate(() => {
      seenViews.length = 0
      buzz.length = 0
      times.window = 0
    })
    await triple(t)
    let a = await s()
    same(
      [a.reserved, Boolean(a.row), a.view, framed(a), a.bar.pressed, a.titles.length],
      [want, want === 96, null, null, null, 0],
      'switched',
    )
    same(a.windows, first.windows, 'windows untouched')
    same(a.times.window, 0, 'no other window on the way')
    same([a.buzz, a.seen.filter(Boolean)], [[TICK, TICK, TICK], want === 96 ? ['apps'] : []], 'buzz and row')
    await h.wait()
    a = await s()
    same([a.reserved, a.view, titles(a)], [want, null, ALL], 'nothing more after the wait')
    if (a.row) {
      sound(a)
      same([names(a), counts(a)], [ORDER, COUNTS], 'apps')
    }
  }
})

test('triple tap: sloppy, slow, from the open row, with open titles and many times', async t => {
  const { h, b, s } = t
  let want = OTHER
  const check = async what => {
    const a = await s()
    same([a.reserved, a.view, titles(a)], [want, null, ALL], what)
    want = 144 - want
    await h.wait()
    same((await s()).reserved, 144 - want, what + ', later')
  }
  await h.down(...b.multitasking)
  await h.slide(5, -7, 80)
  await h.up(10)
  await h.down(...b.multitasking, 200)
  await h.slide(-6, 5, 300)
  await h.up(300)
  await h.down(b.multitasking[0] + 15, b.multitasking[1] - 12, 200)
  await h.by(0, 0, 900)
  await h.up(100)
  await check('sloppy and slow')
  if ((await s()).row) {
    await h.tap(...(await iconOf(t.mid, 'terminal')))
    same((await s()).titles.length, 2, 'titles')
  } else {
    await h.tap(...b.multitasking)
    await h.wait()
    same((await s()).view, 'apps', 'open')
  }
  await triple(t)
  await check('something open')
  if ((await s()).row) {
    await h.tap(...(await iconOf(t.mid, 'terminal')))
    same((await s()).titles.length, 2, 'titles')
  } else {
    await h.tap(...b.multitasking)
    await h.wait()
    same((await s()).view, 'apps', 'open')
  }
  await triple(t)
  await check('something open again')
  await h.tap(...b.multitasking, 6)
  want = 144 - want
  await check('six taps are two triple taps')
  await h.tap(...b.multitasking, 4)
  let a = await s()
  same([a.reserved, titles(a)], [want, ALL], 'the fourth is a first one again')
  same(Boolean(a.row), true, 'so the row is there')
  await h.wait()
})

test('triple tap: a maximized window takes the new free space at once, also behind, hidden or on another desktop', async t => {
  const { h, b, s } = t
  const before = (await s()).windows[0]
  let now = BAR
  const turn = async () => {
    await triple(t)
    now = 144 - now
    const a = await s()
    same(a.reserved, now, 'setting')
    return a
  }
  await h.tap(...b.window)
  await h.wait()
  await fills(t, 'maximized')
  for (let i = 0; i < 3; i++) {
    atOnce(await turn())
    await fills(t, 'in front')
    await h.wait()
  }
  await h.tap(...b.window)
  await h.wait()
  same(rect((await s()).windows[0]), rect(before), 'a tap still restores its old size')
  await h.tap(...b.window)
  await h.wait()
  await quickLeft(t)
  await turn()
  await h.wait()
  await quickLeft(t)
  same(titles(await fills(t, 'was behind'))[0], 'Terminal 2', 'behind')
  await h.tap(...b.home)
  await h.wait()
  await turn()
  await h.wait()
  await quickLeft(t)
  same(titles(await fills(t, 'was hidden'))[0], 'Terminal 2', 'hidden')
  await h.tap(...b.window)
  await h.wait()
  same(rect((await s()).windows[0]), rect(before), 'restored again')
  await slideUp(t)
  await h.slide(49.5, 0, 500)
  await h.up()
  same(titles(await s())[0], 'Parole', 'other desktop')
  await h.tap(...b.window)
  await h.wait()
  await quickLeft(t)
  same((await s()).desktop, 1, 'away')
  await turn()
  await h.wait()
  await quickLeft(t)
  same((await fills(t, 'was on another desktop')).desktop, 2, 'other desktop')
})

test('triple tap: a maximized window that was moved still goes back in place and to its old size', async t => {
  const { h, b, s } = t
  const before = (await s()).windows[0]
  await h.tap(...b.window)
  await h.wait()
  await h.down(...b.window)
  await h.slide(0, 12, 60)
  await h.slide(30, 50, 400)
  await h.up(200)
  const moved = (await s()).windows[0]
  await triple(t)
  await h.wait()
  same(rect((await s()).windows[0]), rect(moved), 'stays where it was put')
  await h.tap(...b.window)
  await h.wait()
  await fills(t, 'put back')
  await h.tap(...b.window)
  await h.wait()
  same(rect((await s()).windows[0]), rect(before), 'old size')
})

test('triple tap: a window thrown to a side still fills its half', async t => {
  const { h, b, s } = t
  for (const [side, [dx, dy]] of Object.entries(throwSides)) {
    await h.down(...b.window)
    await h.curve(dx, dy, 80, 0.75)
    await h.up(8)
    const fits = async what => {
      const a = await s()
      ok(like(rect(a.windows[0]), halfOf(a, side)), `${side} ${what}`, [rect(a.windows[0]), halfOf(a, side)])
    }
    await fits('thrown')
    await triple(t)
    await fits('switched')
    await h.wait()
    await h.tap(...b.window)
    await h.wait()
    await fills(t, side + ' maximized')
    await triple(t)
    await h.wait()
    await h.tap(...b.window)
    await h.wait()
    await fits('restored')
  }
})

test('triple tap: no title bar ends up out of reach, and nothing else moves', async t => {
  const { h, b, s } = t
  if (ON) {
    await triple(t)
    await h.wait()
  }
  const grab = async () => {
    await h.down(...b.window)
    await h.slide(0, 12, 60)
    await h.slide(0, 900, 900)
    await h.up(300)
  }
  await grab()
  await quickLeft(t)
  await grab()
  const a0 = await s()
  same(
    [a0.reserved, near(a0.windows[0].y, a0.screen.h - 48 - 64, 0.6), near(a0.windows[1].y, a0.screen.h - 48 - 64, 0.6)],
    [48, true, true],
    'two windows as low as they go',
  )
  await triple(t)
  const a1 = await s()
  same(a1.reserved, 96, 'on')
  for (const i of [0, 1])
    ok(
      like(rect(a1.windows[i]), [a0.windows[i].x, a1.screen.h - 96 - 64, a0.windows[i].w, a0.windows[i].h]),
      'moved up, same size',
      rect(a1.windows[i]),
    )
  same(a1.windows.slice(2), a0.windows.slice(2), 'the others stay')
  const [x, y] = [a1.screen.x + a1.windows[0].x + 60, a1.screen.y + a1.windows[0].y + 12]
  await h.wait()
  await h.down(x, y)
  await h.slide(0, -12, 60)
  await h.slide(0, -60, 400)
  await h.up(200)
  ok((await s()).windows[0].y < a1.windows[0].y - 50, 'the title bar can be dragged')
  const a2 = await s()
  await triple(t)
  same((await s()).windows, a2.windows, 'off: nothing moves')
  await h.wait()
})

test('triple tap: off at first, remembered after every reload', async t => {
  const { h, b, s, page } = t
  const now = async () => {
    await page.waitForSelector('.window')
    await h.wait(250)
    const a = await s()
    ok(near(a.bar.h, a.reserved, 0.1) && Boolean(a.row) === (a.reserved === 96), 'bar', a.bar)
    return a.reserved === 96
  }
  const turn = async () => {
    await h.tap(...b.multitasking, 3)
    await h.wait()
    return now()
  }
  const reload = async (query = '') => {
    await page.goto(t.url + query)
    return now()
  }
  if (!ON) same(await reload(), false, 'off by default')
  else {
    same(await turn(), false, 'off')
    same(await reload(), false, 'stays off')
  }
  same(
    [await turn(), await reload(), await reload('?stepPx=20'), await reload()],
    [true, true, true, true],
    'on stays on',
  )
  await h.tap(...b.window)
  await h.wait()
  await fills(t, 'maximized after a reload')
  same([await turn(), await reload(), await reload()], [false, false, false], 'off stays off')
  same(
    [await reload('?alwaysShowApps=1'), await turn(), await reload('?alwaysShowApps=0')],
    [false, true, true],
    'the address has no say',
  )
  same(await page.evaluate(() => Object.keys(localStorage)), ['alwaysShowApps'], 'nothing else is stored')
})

test('triple tap: looks and behaves like after a reload with the same setting', async t => {
  const { h, b, s, page } = t
  const shape = async () => {
    const r = []
    await h.tap(...b.window, 2)
    await h.wait()
    r.push(rect((await s()).windows[0]))
    await h.tap(...b.window, 3)
    await h.wait()
    r.push((await s()).windows.map(rect))
    await h.tap(...b.window)
    await h.wait()
    r.push((await s()).windows.map(rect))
    await openRow2()
    const a = await s()
    r.push([a.row, a.apps, a.bar, a.reserved])
    return r
  }
  const openRow2 = async () => {
    if (!(await s()).row) {
      await h.tap(...b.multitasking)
      await h.wait()
    }
  }
  await triple(t)
  await h.wait()
  const got = await shape()
  await page.reload()
  await page.waitForSelector('.window')
  await h.wait(250)
  const want = await shape()
  same(got, want, 'sizes')
  await page.evaluate(() => localStorage.clear())
  await page.goto(t.url)
  await page.waitForSelector('.window')
  await h.wait(250)
  await triple(t)
  await h.wait()
  let a = await s()
  if (!ON) {
    await h.tap(...(await iconOf(t.mid, 'web')))
    same([titles(await s())[0], Boolean((await s()).row)], ['Web', true], 'an icon')
    await flickIcon(t, 'web')
    a = await s()
    same([names(a), a.view], [['thunar', 'terminal', 'parole', 'mousepad'], null], 'thrown away')
    await h.tap(...b.multitasking)
    await h.wait()
    a = await s()
    same([a.view, Boolean(a.row)], [null, true], 'a tap changes nothing')
  } else {
    same(a.row, null, 'gone')
    await h.tap(...b.multitasking)
    await h.wait()
    a = await s()
    same([a.view, Boolean(a.row)], ['apps', true], 'a tap opens it')
    await h.tap(...(await iconOf(t.mid, 'web')))
    a = await s()
    same([titles(a)[0], a.row, a.view], ['Web', null, null], 'an icon')
    await quickLeft(t)
    same([titles(await s())[0], (await s()).row], ['Terminal 2', null], 'a slide')
  }
})

test('triple tap: without windows, and with one app', async t => {
  const { h, s } = t
  await openRow(t)
  for (const app of ['thunar', 'web', 'parole', 'mousepad']) await flickIcon(t, app)
  await closeRow(t)
  await triple(t)
  let a = await s()
  same([a.reserved, titles(a), a.view], [OTHER, ['Terminal 2', 'Terminal'], null], 'one app')
  await h.wait()
  await triple(t)
  await h.wait()
  await openRow(t)
  await flickIcon(t, 'terminal')
  same(titles(await s()), [], 'none')
  await h.wait()
  for (const want of [OTHER, BAR]) {
    await triple(t)
    a = await s()
    same([a.reserved, Boolean(a.row), a.view, a.apps.length], [want, want === 96, null, 0], 'no windows')
    await h.wait()
  }
})
