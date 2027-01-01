const {
  test,
  ON,
  TICK,
  PULSE,
  OPEN,
  ok,
  same,
  titles,
  flip,
  ALL,
  atOnce,
  names,
  counts,
  framed,
  centerOf,
  above,
  sound,
  openRow,
  openTitles,
  closeRow,
  flickIcon,
  slideUp,
  slideLeft,
  quickLeft,
  quickUp,
  highlighted,
} = require('../helpers')

const WAYS = {
  up: { to: 'Terminal', turn: (x, y) => [x, y], angle: 0 },
  left: { to: 'Thunar', turn: (x, y) => [y, x], angle: -90 },
}
const wants = way => {
  let want = 'Terminal 2'
  return () => (want = want === 'Terminal 2' ? WAYS[way].to : 'Terminal 2')
}
test('slide up: picks the other window of the current app after 10 px, lifting switches, again switches back', async t => {
  const { h, b, s } = t
  await h.down(...b.multitasking)
  await h.slide(0, -9, 90)
  same(framed(await s()), null, 'not yet at 9 px')
  await h.by(0, -2, 30)
  let a = await s()
  sound(a)
  same(
    [framed(a), a.picked, above(a), a.titles.map(x => x.title)],
    ['terminal', 'Terminal', 'terminal', ['Terminal 2', 'Terminal']],
    'picked',
  )
  same(titles(a), ALL, 'not switched yet')
  same(a.buzz, [TICK, TICK], 'buzz')
  await h.up()
  a = await s()
  same([a.view, titles(a)], [null, ['Terminal', 'Terminal 2', 'Thunar', 'Web']], 'switched')
  atOnce(a)
  await slideUp(t)
  a = await s()
  same([framed(a), a.picked, above(a, 0)], ['terminal', 'Terminal 2', 'thunar'], 'back')
  await h.up()
  same(titles(await s()), ['Terminal 2', 'Terminal', 'Thunar', 'Web'], 'and back')
})

test('slide left: picks the previous app after 10 px, lifting switches, again switches back', async t => {
  const { h, b, s } = t
  await h.down(...b.multitasking)
  await h.slide(-9, 0, 90)
  same(framed(await s()), null, 'not yet at 9 px')
  await h.by(-2, 0, 30)
  let a = await s()
  sound(a)
  same([framed(a), a.picked, above(a, 0)], ['thunar', 'Thunar', 'thunar'], 'picked')
  same(titles(a), ALL, 'not switched yet')
  same(a.buzz, [TICK, TICK], 'buzz')
  await h.up()
  a = await s()
  same([a.view, titles(a)], [null, ['Thunar', 'Terminal 2', 'Terminal', 'Web']], 'switched')
  atOnce(a)
  await slideLeft(t)
  a = await s()
  same([framed(a), a.picked, above(a)], ['terminal', 'Terminal 2', 'thunar'], 'back, to the window used last')
  await h.up()
  same(titles(await s()), ALL, 'and back')
})

test('slide up: nothing happens if the app has only one window', async t => {
  const { h, s } = t
  await quickLeft(t)
  const from = titles(await s())
  same(from[0], 'Thunar', 'start')
  await quickUp(t)
  let a = await s()
  same([a.view, titles(a)], [null, from], 'quick')
  await slideUp(t)
  a = await s()
  same([framed(a), a.picked, a.titles.length], ['thunar', 'Thunar', 1], 'the current one')
  await h.up()
  a = await s()
  same([a.view, titles(a)], [null, from], 'slow')
})

test('slide: an 11 px flick of the thumb is enough, also slanted', async t => {
  const { h, b, s } = t
  const flick = async (dx, dy, ms) => {
    await h.down(...b.multitasking)
    await h.slide(dx, dy, ms)
    await h.up(8)
    return titles(await s())[0]
  }
  for (const way of ['up', 'left']) {
    const next = wants(way)
    for (const [dx, dy, ms] of [
      [0, -11, 30],
      [6, -10, 40],
      [-7, -9, 30],
      [5, -10, 40],
      [2, -13, 60],
      [0, -11, 20],
    ]) {
      const want = next()
      same(await flick(...WAYS[way].turn(dx, dy), ms), want, [way, dx, dy, ms].join())
    }
  }
  same(await flick(11, -6, 40), 'Terminal', 'up, far to the right')
  same(await flick(-8, 12, 40), 'Thunar', 'left, far down')
})

for (const way of ['up', 'left'])
  test(`slide ${way}: always switches to the same window and back, whatever the shape`, async t => {
    const { h, b, s } = t
    const { angle, turn } = WAYS[way]
    const next = wants(way)
    const slides = {
      'quick, straight': () => h.arc(45, angle, angle, 110),
      'quick, short': () => h.arc(16, angle, angle, 40),
      'quick, long': () => h.arc(150, angle, angle, 170),
      'slanted to the left': () => h.arc(70, angle - 30, angle - 30, 130),
      'slanted to the right': () => h.arc(70, angle + 30, angle + 30, 130),
      'bent to the left': () => h.arc(70, angle, angle - 50, 130),
      'bent from the left': () => h.arc(70, angle - 50, angle, 130),
      'on a slow screen': () => h.arc(60, angle, angle, 200, 1, 20),
      'slow and steady': () => h.slide(...turn(0, -50), 250),
      'with a pause': async () => {
        await h.by(...turn(0, -20), 50)
        await h.by(...turn(0, -20), 150)
        await h.by(...turn(0, -20), 50)
      },
    }
    for (const [name, slide] of Object.entries(slides)) {
      const want = next()
      await h.down(...b.multitasking)
      await slide()
      await h.up(8)
      const a = await s()
      same([titles(a)[0], a.view], [want, null], name)
    }
  })

for (const way of ['up', 'left'])
  test(`slide ${way}: very quick ones with one or two movements, hidden first pixels and a rolling thumb`, async t => {
    const { h, b, s } = t
    const { turn } = WAYS[way]
    const next = wants(way)
    const run = async (what, ...moves) => {
      await Promise.all([h.down(...b.multitasking), ...moves.map(([x, y, ms]) => h.by(...turn(x, y), ms)), h.up(6)])
      const a = await s()
      same([titles(a)[0], a.view], [next(), null], what)
    }
    for (const px of [12, 30, 60, 120, 200]) {
      await run(`one movement ${px}`, [3, -px, 12])
      await run(`two movements ${px}`, [0, -px / 2, 9], [4, -px / 2, 9])
      await run(`late ${px}`, [0, -px, 90])
      await run(`after holding ${px}`, [0, 0, 600], [-5, -px, 14])
    }
    for (const hide of [8, 12, 15])
      for (const [px, ms] of [
        [30, 60],
        [45, 90],
        [90, 140],
      ]) {
        await h.down(...b.multitasking)
        await h.by(0, 0, 120)
        await h.curve(...turn(4, -px), ms, 0.9, undefined, hide)
        await h.up(8)
        same(titles(await s())[0], next(), `${hide} px hidden, ${px} px`)
      }
    for (const roll of [
      [5, 6],
      [-6, 5],
      [-7, -2],
      [0, 9],
      [8, -3],
    ])
      await run('roll ' + roll, [0, -20, 20], [2, -25, 20], [1, -6, 16], [...roll, 10])
    for (const back of [10, 20, 35]) await run('bounces back ' + back, [0, -25, 16], [2, -30, 16], [0, back, 16])
  })

for (const way of ['up', 'left'])
  test(`slide ${way}: twice and many times in a row, faster than the wait for a second tap`, async t => {
    const { h, b, s } = t
    const go = way === 'up' ? quickUp : quickLeft
    const other = WAYS[way].to
    await Promise.all([go(t), go(t, 40)])
    same([titles(await s())[0], (await s()).view], ['Terminal 2', null], 'there and back')
    await Promise.all([go(t), go(t, 40), go(t, 40)])
    same(titles(await s())[0], other, 'three')
    for (let i = 0; i < 12; i++) {
      await go(t, 60)
      same(titles(await s())[0], i % 2 ? other : 'Terminal 2', 'slide ' + i)
    }
    await Promise.all([h.tap(...b.multitasking), go(t, 60)])
    same([titles(await s())[0], (await s()).view], ['Terminal 2', null], 'right after a tap')
    await h.wait()
    same([titles(await s())[0], (await s()).view], ['Terminal 2', null], 'nothing later')
    await Promise.all([h.tap(...b.back), go(t, 60)])
    same([titles(await s())[0], (await s()).view], [other, null], 'right after Back')
    await h.wait()
    same((await s()).windows.find(w => w.title === 'Terminal 2').page, '~', 'Back ran first, on the old window')
  })

test('slide: up and left one after another', async t => {
  const { s } = t
  for (const [go, want] of [
    [quickUp, 'Terminal'],
    [quickLeft, 'Thunar'],
    [quickUp, 'Thunar'],
    [quickLeft, 'Terminal'],
    [quickUp, 'Terminal 2'],
    [quickLeft, 'Thunar'],
    [quickLeft, 'Terminal 2'],
  ]) {
    await go(t, 60)
    const a = await s()
    same([titles(a)[0], a.view], [want, null], want)
  }
})

test('slide: with the row already open it picks the same way, without closing in between', async t => {
  const { h, s, page } = t
  await openRow(t)
  await page.evaluate(() => (seenViews.length = 0))
  await slideLeft(t)
  const a = await s()
  same([framed(a), !ON && a.seen.includes(null)], ['thunar', false], 'picked')
  await h.up()
  same([titles(await s())[0], (await s()).view], ['Thunar', null], 'switched')
  await openRow(t)
  await quickLeft(t)
  same([titles(await s())[0], (await s()).view], ['Terminal 2', null], 'quick')
  await openTitles(t)
  await quickUp(t)
  same([titles(await s())[0], (await s()).view], ['Terminal', null], 'over open titles')
})

test('slide: right goes to older apps, left to the previous one, in steps of 24 px', async t => {
  const { h, s } = t
  await slideUp(t)
  await h.slide(22, 0, 200)
  same(framed(await s()), 'terminal', '22 px')
  await h.slide(3, 0, 40)
  let a = await s()
  same([framed(a), a.picked], ['web', 'Web'], '25 px')
  await h.slide(24, 0, 200)
  same(framed(await s()), 'parole', 'next')
  await h.slide(24, 0, 200)
  a = await s()
  same([framed(a), a.buzz.length], ['mousepad', 5], 'next')
  await h.slide(90, 0, 500)
  a = await s()
  same([framed(a), a.buzz.length], ['mousepad', 5], 'the end is silent')
  await h.slide(-25, 0, 200)
  same(framed(await s()), 'parole', 'back at once')
  for (const app of ['web', 'terminal', 'thunar']) {
    await h.slide(-24, 0, 200)
    a = await s()
    same(framed(a), app, 'left')
    sound(a, app)
  }
  await h.slide(-70, 0, 400)
  a = await s()
  same([framed(a), a.buzz.length], ['thunar', 9], 'the left end is silent')
  await h.slide(24.5, 0, 200)
  same((await s()).picked, 'Terminal', 'the current app remembers its window')
  await h.slide(0, 24.5, 200)
  same((await s()).picked, 'Terminal 2', 'down to the current one')
  await h.up()
  a = await s()
  same([a.view, titles(a)], [null, ALL], 'lifting on the current window changes nothing')
  await slideUp(t)
  await h.slide(49, 0, 400)
  await h.up()
  a = await s()
  same([a.desktop, titles(a)[0]], [2, 'Parole'], 'a window on another desktop')
  await quickLeft(t)
  a = await s()
  same([a.desktop, titles(a)[0]], [1, 'Terminal 2'], 'and back from there')
})

test('slide: right straight from the button, one step is the app after the current one', async t => {
  const { h, b, s } = t
  await h.down(...b.multitasking)
  await h.slide(22, 2, 200)
  let a = await s()
  same(framed(a), null, '22 px: nothing')
  await h.slide(3, 0, 40)
  same(framed(await s()), 'web', '25 px')
  await h.slide(24, 0, 200)
  same(framed(await s()), 'parole', 'next')
  await h.slide(-24.5, 0, 200)
  await h.slide(-24, 0, 200)
  a = await s()
  same([framed(a), a.picked], ['terminal', 'Terminal 2'], 'back on the current window')
  await h.up()
  same([(await s()).view, titles(await s())], [null, ALL], 'nothing changed')
  await h.down(...b.multitasking)
  await h.slide(30, -4, 80)
  await h.up(10)
  same(titles(await s())[0], 'Web', 'quickly right')
})

test('slide: going back to the current app cancels, also after a slide to the left', async t => {
  const { h, s } = t
  await slideLeft(t, 30)
  same(framed(await s()), 'thunar', 'left')
  await h.slide(24.5, 0, 200)
  const a = await s()
  same([framed(a), a.picked], ['terminal', 'Terminal 2'], 'back')
  await h.up()
  same([(await s()).view, titles(await s())], [null, ALL], 'nothing changed')
  await slideLeft(t, 30)
  await h.slide(73.5, 0, 500)
  same(framed(await s()), 'parole', 'further right')
  await h.up()
  same(titles(await s())[0], 'Parole', 'opened')
})

test('slide: lifting with nothing picked is like a tap', async t => {
  const { h, b, s } = t
  for (const [dx, dy] of [
    [18, 3],
    [-5, 15],
    [3, 15],
    [0, 40],
    [20, 22],
  ]) {
    await h.down(...b.multitasking)
    await h.slide(dx, dy, 150)
    let a = await s()
    same(framed(a), null, 'nothing picked')
    await h.up()
    a = await s()
    same([a.view, titles(a)], [OPEN, ALL], [dx, dy].join())
    await h.wait()
    await h.tap(...b.multitasking)
    same((await s()).view, null, 'closed')
    await h.wait()
  }
  await h.down(...b.multitasking)
  await h.slide(2, 16, 150)
  await h.slide(0, -60, 200)
  same((await s()).picked, 'Terminal', 'down first, then up')
  await h.up()
  same(titles(await s())[0], 'Terminal', 'switched')
})

test('slide: further up goes through the windows of the app, the picked title is framed', async t => {
  const { h, b, s, icon, page } = t
  for (const n of ['Terminal', 'Terminal', 'Settings']) {
    await h.tap(...b.home, 2)
    await icon(n)
  }
  await slideLeft(t)
  let a = await s()
  sound(a)
  same(
    [framed(a), a.picked, a.titles.map(x => x.title)],
    ['terminal', 'Terminal 4', ['Terminal 4', 'Terminal 3', 'Terminal 2', 'Terminal']],
    'titles',
  )
  ok(
    a.titles.every((x, i) => !i || x.y + x.h <= a.titles[i - 1].y + 0.6),
    'from the bottom up',
    a.titles,
  )
  const size = a.bar
  same(await highlighted(page), [true, false, false, false], 'framed')
  await h.slide(0, -23, 200)
  same((await s()).picked, 'Terminal 4', 'not yet at 23 px')
  await h.slide(0, -2, 40)
  a = await s()
  same(
    [a.picked, await highlighted(page), a.bar],
    ['Terminal 3', [false, true, false, false], size],
    'one up, nothing else moves',
  )
  await h.slide(0, -48, 400)
  a = await s()
  same([a.picked, a.buzz.length], ['Terminal', 9 + 2], 'top')
  await h.slide(0, -60, 400)
  a = await s()
  same([a.picked, a.buzz.length], ['Terminal', 11], 'the end is silent')
  await h.slide(0, 25, 200)
  same((await s()).picked, 'Terminal 2', 'down at once')
  await h.slide(25, 0, 200)
  same(framed(await s()), 'settings', 'right')
  await h.slide(-25, 0, 200)
  same((await s()).picked, 'Terminal 2', 'the app remembers its window')
  await h.up()
  a = await s()
  same([a.view, titles(a)[0]], [null, 'Terminal 2'], 'opened')
  await quickLeft(t)
  same(titles(await s())[0], 'Settings', 'back')
  await quickLeft(t)
  same(titles(await s())[0], 'Terminal 2', 'the one used last, not the newest')
  await quickUp(t)
  same(titles(await s())[0], 'Terminal 4', 'up: the one used before it')
  await slideUp(t)
  same((await s()).picked, 'Terminal 2', 'and back')
  await h.slide(0, -24.5, 200)
  same((await s()).picked, 'Terminal 3', 'further up')
  await h.up()
  same(titles(await s())[0], 'Terminal 3', 'opened')
})

test('slide: the steps to other windows count from 0.35 s after picking started', async t => {
  const { h, b, s, icon } = t
  for (const n of ['Terminal', 'Terminal']) {
    await h.tap(...b.home, 2)
    await icon(n)
  }
  await h.down(...b.multitasking)
  await h.slide(0, -10, 60)
  same((await s()).picked, 'Terminal 3', 'picked')
  await h.slide(0, -100, 330)
  same((await s()).picked, 'Terminal 3', 'not before')
  await h.by(0, 0, 40)
  await h.slide(0, -24, 200)
  same((await s()).picked, 'Terminal 2', 'after')
  await h.slide(0, 26, 200)
  same((await s()).picked, 'Terminal 3', 'and back down')
  await h.slide(0, 25, 200)
  same((await s()).picked, 'Terminal 4', 'down to the current one')
  await h.up(60)
  same(titles(await s())[0], 'Terminal 4', 'nothing changed')
  await h.down(...b.multitasking)
  await h.slide(0, -90, 900)
  same((await s()).picked, 'Terminal', 'a slow move goes on to the next window without a stop')
  await h.slide(0, 110, 900)
  same((await s()).picked, 'Terminal 4', 'and back')
  await h.up(60)
  await h.down(...b.multitasking)
  await h.slide(0, -40, 110)
  await h.slide(25, 0, 110)
  same(framed(await s()), 'web', 'sideways counts at once')
  await h.up(60)
  same(titles(await s())[0], 'Web', 'opened')
})

test('slide: a hook up and right, slanted and rolling steps', async t => {
  const { h, b, s } = t
  await h.down(...b.multitasking)
  await h.slide(2, -30, 60)
  await h.slide(40, -4, 130)
  await h.up(20)
  same(titles(await s())[0], 'Web', 'quick hook: one further')
  await quickLeft(t)
  await slideUp(t)
  await h.slide(75, -43, 700)
  same(framed(await s()), 'mousepad', '30 degrees up: three apps right')
  await h.slide(-75, -43, 700)
  same(framed(await s()), 'terminal', 'and back')
  await h.up()
  await quickUp(t)
  same(titles(await s())[0], 'Terminal 2', 'start again')
  await slideLeft(t)
  await h.slide(49, 0, 400)
  const near1 = framed(await s())
  await h.by(0, 0, 200)
  await h.slide(22, 0, 300)
  await h.by(0, 0, 200)
  await h.by(2, 1, 12)
  await h.by(3, 1, 12)
  const rolled = framed(await s())
  ok(near1 !== rolled, 'rolled over', [near1, rolled])
  const want = (await s()).apps.find(x => x.app === near1)
  await h.up(10)
  const a = await s()
  same(a.windows[0].title.toLowerCase().split(' ')[0], want.app, 'the steady pick wins')
})

test('one app: its icon is above the button, both slides and the double tap go to its other window', async t => {
  const { h, b, s } = t
  await openRow(t)
  for (const app of ['thunar', 'web', 'parole', 'mousepad']) await flickIcon(t, app)
  let a = await s()
  sound(a)
  same([names(a), counts(a), above(a), above(a, 0)], [['terminal'], [2], 'terminal', null], 'only terminals')
  await closeRow(t)
  await h.down(...b.multitasking)
  a = await s()
  sound(a, 'alone')
  await h.slide(0, -14, 90)
  a = await s()
  sound(a, 'alone with titles')
  same(
    [framed(a), a.picked, a.titles.map(x => x.title)],
    ['terminal', 'Terminal', ['Terminal 2', 'Terminal']],
    'the other window',
  )
  await h.up()
  same(titles(await s()), ['Terminal', 'Terminal 2'], 'switched')
  await quickUp(t)
  same(titles(await s()), ['Terminal 2', 'Terminal'], 'and back')
  await quickLeft(t)
  same(titles(await s()), ['Terminal', 'Terminal 2'], 'left')
  await flip(h, b)
  same(titles(await s()), ['Terminal 2', 'Terminal'], 'double tap')
  await h.wait()
  await slideUp(t)
  await h.slide(0, 25, 200)
  same((await s()).picked, 'Terminal 2', 'down is the current one')
  await h.up()
  same(titles(await s()), ['Terminal 2', 'Terminal'], 'nothing changed')
  await h.down(...b.multitasking)
  await h.slide(30, 0, 200)
  await h.up()
  same(titles(await s()), ['Terminal 2', 'Terminal'], 'nothing to the right')
  await h.tap(...(await t.mid('.window.active .frame button')))
  same(titles(await s()), ['Terminal'], 'one window')
  for (const go of [quickUp, quickLeft]) {
    await go(t)
    a = await s()
    same([a.view, titles(a)], [null, ['Terminal']], 'a slide with one window changes nothing')
  }
  await flip(h, b)
  same([(await s()).view, titles(await s())], [null, ['Terminal']], 'nor does a double tap')
  await h.wait()
  for (const go of [quickUp, quickLeft]) {
    await h.tap(...b.home)
    await h.wait()
    same(titles(await s()), [], 'hidden')
    await go(t)
    same(titles(await s()), ['Terminal'], 'comes back')
  }
})

test('no apps: the row has only the gear, and nothing breaks', async t => {
  const { h, b, s } = t
  await openRow(t)
  for (const [app, left] of [
    ['terminal', 4],
    ['thunar', 3],
    ['web', 2],
    ['parole', 1],
    ['mousepad', 0],
  ]) {
    await flickIcon(t, app)
    const a = await s()
    same(
      a.apps.reduce((n, x) => n + x.count, 0),
      left,
      app,
    )
    same([a.view, Boolean(a.row)], [left ? OPEN : null, ON || left > 0], 'open until the last one')
  }
  const none = async (what, view) => {
    const a = await s()
    same([a.view, Boolean(a.row), a.apps.length, a.titles.length], [view, ON || Boolean(view), 0, 0], what)
    if (a.row) sound(a, what)
  }
  await h.tap(...b.multitasking)
  await none('tap', OPEN)
  await h.wait()
  await h.tap(...b.multitasking)
  await none('second tap', null)
  await h.wait()
  await flip(h, b)
  await none('double tap', null)
  await quickLeft(t)
  await none('quick slide', OPEN)
  await slideUp(t)
  await none('slide', OPEN)
  await h.slide(30, 0, 200)
  await h.up()
  for (const n of [1, 2, 3]) {
    await h.tap(...b.window, n)
    await h.wait()
  }
  await h.down(...b.window)
  await h.slide(40, -30, 300)
  await h.up()
  await h.tap(...b.back)
  await h.wait()
  ok(!(await s()).buzz.includes(PULSE), 'nothing to grab')
})

test('all windows hidden: the app used last is above the button and comes back first', async t => {
  const { h, b, s } = t
  await h.tap(...b.home, 2)
  let a = await s()
  same(titles(a), [], 'all hidden')
  atOnce(a)
  same(a.buzz, [TICK, TICK], 'buzz')
  await h.wait()
  same(titles(await s()), [], 'stays')
  await h.down(...b.multitasking)
  a = await s()
  sound(a)
  same(
    [names(a), above(a), above(a, 0)],
    [['terminal', 'thunar', 'web', 'parole', 'mousepad'], 'terminal', null],
    'no current app',
  )
  await h.slide(0, -14, 90)
  await h.by(0, 0, 100)
  a = await s()
  same([framed(a), a.picked], ['terminal', 'Terminal 2'], 'the window used last')
  await h.slide(-30, 0, 200)
  same(framed(await s()), 'terminal', 'nothing further left')
  await h.up()
  same(titles(await s()), ['Terminal 2'], 'back')
  await h.tap(...b.home)
  await h.wait()
  await quickUp(t)
  same(titles(await s()), ['Terminal 2'], 'quick slide up')
  await h.tap(...b.home)
  await h.wait()
  await quickLeft(t)
  same(titles(await s()), ['Terminal 2'], 'or left')
  await h.tap(...b.home)
  await h.wait()
  await flip(h, b)
  same(titles(await s()), ['Terminal 2'], 'double tap')
  await h.wait()
  await quickLeft(t)
  same(titles(await s()), ['Thunar', 'Terminal 2'], 'then the one before it')
})

test(
  'buttons reach up to the icons: a slide that starts a bit too high still works like one from the button',
  async t => {
    const { h, b, s } = t
    const top = (await s()).buttons[1].y + (await s()).screen.y
    let want = 'Terminal'
    for (const up of [2, 5, 7.5]) {
      await openRow(t)
      await h.down(b.multitasking[0], top - up)
      same((await s()).bar.pressed, 'multitasking', up + ' px above the button')
      await h.arc(45, 4, 4, 110, 0.9)
      await h.up(8)
      const a = await s()
      same([titles(a)[0], a.view, names(a).length || 5], [want, null, 5], 'switched, nothing closed')
      want = want === 'Terminal' ? 'Terminal 2' : 'Terminal'
    }
    await closeRow(t)
    await quickUp(t)
    for (const name of ['home', 'window', 'back']) {
      await openRow(t)
      await h.down(b[name][0], top - 7)
      same((await s()).bar.pressed, name, name)
      await h.cancel?.call(h).catch(() => {})
      await h.up().catch(() => {})
      await closeRow(t)
    }
    const a = await openRow(t)
    await h.down(centerOf(a.apps[1].icon) + a.screen.x, top - 13)
    same([(await s()).bar.pressed, framed(await s())], [null, 'terminal'], 'the icon starts right above')
    await h.slide(40, 0, 100)
    await h.up()
  },
  { mode: 'touch' },
)
