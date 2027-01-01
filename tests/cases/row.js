const {
  test,
  ON,
  TICK,
  ROW,
  BAR,
  OPEN,
  near,
  ok,
  same,
  titles,
  flip,
  ALL,
  atOnce,
  ORDER,
  COUNTS,
  names,
  counts,
  framed,
  centerOf,
  above,
  sound,
  openRow,
  iconOf,
  openTitles,
  closeRow,
  flickIcon,
  slideLeft,
  quickLeft,
  quickUp,
} = require('../helpers')

const crosses = page =>
  page.evaluate(
    () => [...document.querySelectorAll('.cross')].filter(e => getComputedStyle(e).display !== 'none').length,
  )
const iconOf2 = async (t, app) => {
  await openRow(t)
  return iconOf(t.mid, app)
}

test('row: there as soon as the button is touched, the current app above it, the previous one above Home', async ({
  h,
  b,
  s,
  page,
}) => {
  same(Boolean((await s()).row), ON, 'before the touch')
  await h.down(...b.multitasking)
  const a = await s()
  if (!ON) ok(a.times.view >= a.times.down && a.times.view - a.times.down < 60, 'at once', a.times.view - a.times.down)
  sound(a)
  same([names(a), counts(a)], [ORDER, COUNTS], 'apps')
  same(
    [above(a, 0), above(a), framed(a), a.titles.length],
    ['thunar', 'terminal', null, 0],
    'in line, nothing picked yet',
  )
  same(titles(a), ALL, 'the windows stay visible')
  same(a.buzz, [TICK], 'buzz')
  const seen = await page.evaluate(() =>
    [...document.querySelectorAll('.app')].map(el => {
      const i = el.querySelector('.icon').getBoundingClientRect()
      return el.contains(document.elementFromPoint(i.x + i.width / 2, i.y + i.height / 2))
    }),
  )
  ok(seen.every(Boolean), 'icons on top', seen)
  await h.wait(600)
  ok((await s()).row, 'stays while the finger is down')
  await h.up(700)
  const after = await s()
  same([after.view, Boolean(after.row), titles(after)], [OPEN, true, ALL], 'a long press is a tap')
})

test('row: one panel with the buttons, one background, a line only on top', async t => {
  const { page } = t
  await openTitles(t)
  const look = await page.evaluate(() => {
    const css = (sel, p) => [...document.querySelectorAll(sel)].map(e => getComputedStyle(e)[p])
    const clear = 'rgba(0, 0, 0, 0)'
    return {
      bar: css('.bar', 'backgroundColor'),
      inside: [
        ...new Set([
          ...css('.apps', 'backgroundColor'),
          ...css('.app', 'backgroundColor'),
          ...css('.titles', 'backgroundColor'),
          ...css('.titles > button', 'backgroundColor'),
          ...css('.bar > button', 'backgroundColor'),
        ]),
      ],
      lines: [
        ...css('.apps', 'borderWidth'),
        ...css('.titles', 'borderWidth'),
        ...css('.bar', 'borderTopWidth'),
        ...css('.bar', 'borderBottomWidth'),
      ],
      clear,
    }
  })
  same(look.bar, ['rgb(0, 0, 0)'], 'black')
  same(look.inside, [look.clear], 'nothing inside has its own background')
  same(look.lines, ['0px', '0px', '1px', '0px'], 'lines')
})

test(
  'row, off: covers the windows and does not resize them',
  async t => {
    const { h, b, s } = t
    await h.tap(...b.window)
    await h.wait()
    const before = (await s()).windows
    await h.down(...b.multitasking)
    await h.slide(0, -14, 90)
    const a = await s()
    sound(a)
    same(a.windows, before, 'windows')
    ok(near(a.windows[0].y + a.windows[0].h, a.bar.y + ROW + 68), 'covered', [a.windows[0], a.bar])
    await h.by(0, 0, 400)
    await h.slide(0, 26, 200)
    await h.up()
    same((await s()).windows, before, 'after')
  },
  { on: false },
)

test(
  'row, off: a tap leaves it open, the button again after a moment closes it at once',
  async t => {
    const { h, b, s } = t
    await openRow(t)
    await h.tap(...b.multitasking)
    let a = await s()
    same([a.view, Boolean(a.row), titles(a)], [null, false, ALL], 'closed')
    atOnce(a, 'view')
    await h.wait()
    same((await s()).view, null, 'stays closed')
    await openRow(t)
    await h.down(...b.multitasking)
    same((await s()).view, 'apps', 'still there while pressing')
    await h.up()
    same((await s()).view, null, 'closed by lifting')
  },
  { on: false },
)

test(
  'row, on: always there and its space is reserved, a tap on the button changes nothing',
  async t => {
    const { h, b, s } = t
    const first = await s()
    const row = first.row
    sound(first)
    same([first.view, names(first)], [null, ORDER], 'start')
    const there = async (what, view = null) => {
      const a = await s()
      same([a.view, a.row], [view, row], what)
      sound(a, what)
      return a
    }
    await h.tap(...b.multitasking)
    await there('tap')
    await h.wait()
    same(titles(await there('after the wait')), ALL, 'nothing changed')
    await h.tap(...b.window)
    await h.wait()
    let a = await there('maximized')
    ok(near(a.windows[0].y + a.windows[0].h, a.row.y, 1.1), 'ends above the row', a.windows[0])
    await quickLeft(t)
    await there('slide')
    await h.down(...b.home)
    await h.slide(0, -14, 150)
    await there('desktops', 'desktops')
    await h.up()
    await h.tap(...b.home, 2)
    a = await there('all hidden')
    same([titles(a), above(a, 0), above(a)], [[], null, 'thunar'], 'no current app')
    for (const app of ['thunar', 'terminal', 'web', 'parole', 'mousepad']) {
      await flickIcon(t, app)
      await there(app + ' closed')
    }
    a = await there('empty')
    same([a.apps, near(a.bar.h, 96, 0.1)], [[], true], 'no apps, same height')
    await h.tap(...(await t.mid('.apps')))
    await there('tap on the empty row')
  },
  { off: false },
)

test(
  'row, on: an icon can be tapped at any time',
  async t => {
    const { h, b, s, mid } = t
    const go = async (app, title) => {
      await h.tap(...(await iconOf(mid, app)))
      const a = await s()
      same([titles(a)[0], a.view], [title, null], app)
      atOnce(a)
      return a
    }
    await go('web', 'Web')
    await go('terminal', 'Terminal 2')
    await go('mousepad', 'Mousepad')
    await go('thunar', 'Thunar')
    await h.tap(...b.home, 2)
    await go('parole', 'Parole')
    await h.tap(...b.window)
    await go('web', 'Web')
    let a = await s()
    await h.wait()
    a = await go('parole', 'Parole')
    ok(near(a.windows[0].w, a.screen.w), 'the tap on Window before it was for the old window', a.windows[0])
    await quickLeft(t)
    same(titles(await s())[0], 'Web', 'slide')
    await go('parole', 'Parole')
    await h.tap(...b.back)
    await go('terminal', 'Terminal 2')
  },
  { off: false },
)

test('open row or titles: a tap outside closes them and does nothing else, a drag outside leaves them', async t => {
  const { h, s, mid } = t
  for (const open of ON ? [openTitles] : [openRow, openTitles]) {
    for (const place of [
      '.window:not(.active) header',
      '.window.active .frame button',
      '.icons > div:last-child .icon',
      '.window.active .page',
    ]) {
      const a0 = await open(t)
      const [x, y] = await mid(`.screen > .desktop > ${place}`)
      await h.tap(x, Math.min(y, a0.screen.y + a0.bar.y - 20))
      const a = await s()
      same([a.view, a.titles.length, titles(a)], [null, 0, ALL], place)
      same(
        a.windows.map(w => w.page),
        a0.windows.map(w => w.page),
        'pages',
      )
    }
    const a = await open(t)
    await h.down(a.screen.x + 60, a.screen.y + 100)
    await h.slide(60, 50, 200)
    await h.up()
    same([(await s()).view, titles(await s())], ['apps', ALL], 'drag')
    await closeRow(t)
  }
})

test('open row or titles: Back closes at once, Window closes and acts, Home only closes, twice hides all', async t => {
  const { h, b, s } = t
  const page0 = (await s()).windows[0].page
  for (const open of ON ? [openTitles] : [openRow, openTitles]) {
    await open(t)
    await h.tap(...b.back)
    let a = await s()
    same([a.view, a.titles.length, titles(a)], [null, 0, ALL], 'Back')
    atOnce(a, 'view')
    await h.wait()
    same((await s()).windows[0].page, page0, 'page untouched')
    await open(t)
    await h.tap(...b.home)
    a = await s()
    same([a.view, titles(a)], [null, ALL], 'Home')
    atOnce(a, 'view')
    await h.wait()
    same(titles(await s()), ALL, 'nothing more')
    const size = (await s()).windows[0]
    await open(t)
    await h.tap(...b.window)
    a = await s()
    same(a.view, null, 'Window')
    atOnce(a, 'view')
    await h.wait()
    a = await s()
    same(titles(a), ALL, 'same order')
    ok(near(a.windows[0].w, a.screen.w) && near(a.windows[0].h, a.screen.h - BAR), 'maximized', a.windows[0])
    await h.tap(...b.window)
    await h.wait()
    same((await s()).windows[0], size, 'and back')
    await open(t)
    await h.down(...b.window)
    await h.slide(0, 12, 100)
    const from = (await s()).windows[0]
    await h.slide(20, 30, 500)
    a = await s()
    same(a.view, null, 'closed by the drag')
    ok(near(a.windows[0].x - from.x, 20) && near(a.windows[0].y - from.y, 30), 'moves', [from, a.windows[0]])
    await h.up(120)
    await open(t)
    await h.down(...b.home)
    await h.slide(0, -14, 120)
    same((await s()).view, 'desktops', 'Home swipe')
    await h.up()
    same([(await s()).view, (await s()).desktop], [null, 1], 'closed')
    await open(t)
    await h.tap(...b.home, 2)
    a = await s()
    same([a.view, titles(a)], [null, []], 'Home twice')
    await flip(h, b)
    await h.tap(...b.window, 3)
    same(titles(await s()), ALL, 'all back')
  }
  await openTitles(t)
  await h.tap(...b.multitasking)
  let a = await s()
  same([a.view, a.titles.length, Boolean(a.row), titles(a)], [null, 0, ON, ALL], 'Multitasking closes the titles')
})

test('icon: a tap opens the window used last in that app, also on another desktop', async t => {
  const { h, s, mid } = t
  await openRow(t)
  await h.tap(...(await iconOf(mid, 'web')))
  let a = await s()
  same([a.view, a.desktop, titles(a)], [null, 1, ['Web', 'Terminal 2', 'Thunar', 'Terminal']], 'web')
  atOnce(a)
  a = await openRow(t)
  same(
    [names(a), above(a, 0), above(a)],
    [['terminal', 'web', 'thunar', 'parole', 'mousepad'], 'terminal', 'web'],
    'new order',
  )
  await h.tap(...(await iconOf(mid, 'terminal')))
  same(titles(await s())[0], 'Terminal 2', 'the terminal used last')
  await openRow(t)
  await h.tap(...(await iconOf(mid, 'mousepad')))
  a = await s()
  same([a.view, a.desktop, titles(a)[0]], [null, 2, 'Mousepad'], 'other desktop')
  a = await openRow(t)
  same(
    [names(a), above(a)],
    [['terminal', 'mousepad', 'web', 'thunar', 'parole'], 'mousepad'],
    'order over all desktops',
  )
  await h.tap(...(await iconOf(mid, 'mousepad')))
  a = await s()
  same([a.view, a.desktop, titles(a)[0]], [null, 2, 'Mousepad'], 'the current app with one window: only closes')
})

test('icon: touching it frames it at once and shows its titles', async t => {
  const { h, s, mid } = t
  await openRow(t)
  await h.down(...(await iconOf(mid, 'parole')))
  let a = await s()
  sound(a)
  same(
    [framed(a), a.titles.map(x => x.title + '|' + x.page), titles(a)],
    ['parole', ['Parole|Storm.mp4'], ALL],
    'framed',
  )
  await h.slide(30, 3, 200)
  await h.up()
  a = await s()
  same([a.view, framed(a), a.titles.length, titles(a)], [OPEN, null, 0, ALL], 'sliding off sideways does nothing')
  await h.down(...(await iconOf(mid, 'web')))
  await h.slide(0, 25, 200)
  await h.up()
  a = await s()
  same([a.view, framed(a), titles(a)], [OPEN, null, ALL], 'and down')
})

test('icon: a tap on the current app shows its windows to tap', async t => {
  const { h, b, s, mid } = t
  const before = await openRow(t)
  await h.tap(...(await iconOf(mid, 'terminal')))
  await h.wait()
  let a = await s()
  sound(a, 'with titles')
  same(
    [a.view, framed(a), a.picked, a.titles.map(x => x.title)],
    ['apps', 'terminal', 'Terminal 2', ['Terminal 2', 'Terminal']],
    'titles stay',
  )
  ok(a.titles[0].y > a.titles[1].y, 'most recent at the bottom')
  same(
    a.apps.map(x => [x.icon.x, x.icon.y]),
    before.apps.map(x => [x.icon.x, x.icon.y]),
    'the icons do not move',
  )
  await h.tap(...(await mid('.titles > button:has-text("Terminal"):not(:has-text("Terminal2"))')))
  a = await s()
  same([a.view, titles(a)], [null, ['Terminal', 'Terminal 2', 'Thunar', 'Web']], 'opened')
  await openRow(t)
  await h.tap(...(await iconOf(mid, 'terminal')))
  await h.tap(...(await iconOf(mid, 'terminal')))
  a = await s()
  same([a.view, titles(a)[0]], [null, 'Terminal'], 'a second tap on the icon only closes it')
  await openRow(t)
  await h.tap(...(await iconOf(mid, 'terminal')))
  await h.tap(...(await iconOf(mid, 'web')))
  same([(await s()).view, titles(await s())[0]], [null, 'Web'], 'another app still opens at once')
  await openRow(t)
  await h.tap(...(await iconOf(mid, 'web')))
  await h.tap(...b.multitasking)
  await h.wait()
})

test('throw an icon away: closes the whole app, also on other desktops', async t => {
  const { h, b, s, icon } = t
  await h.down(...b.home)
  await h.slide(0, -12, 150)
  await h.slide(0, -25, 250)
  await h.up()
  same((await s()).desktop, 2, 'desktop 2')
  await icon('Terminal')
  await h.tap(...(await iconOf2(t, 'web')))
  let a = await openRow(t)
  same(
    [names(a), counts(a), a.desktop],
    [['terminal', 'web', 'parole', 'thunar', 'mousepad'], [3, 1, 1, 1, 1], 1],
    'three terminals on two desktops',
  )
  await flickIcon(t, 'terminal')
  a = await s()
  same(
    [a.view, names(a), titles(a), framed(a), a.titles.length],
    [OPEN, ['parole', 'web', 'thunar', 'mousepad'], ['Web', 'Thunar'], null, 0],
    'all gone',
  )
  sound(a, 'four apps')
  same(a.buzz.at(-1), TICK, 'tick')
  await flickIcon(t, 'mousepad', 20)
  a = await s()
  same([names(a), a.desktop], [['parole', 'web', 'thunar'], 1], 'slanted, on another desktop')
  sound(a, 'three apps')
  await closeRow(t)
  await h.down(...b.home)
  await h.slide(0, -12, 150)
  await h.slide(0, -25, 250)
  await h.up()
  same([(await s()).desktop, titles(await s())], [2, ['Parole']], 'none left there')
})

test('throw the current app away: the next visible window becomes the current one', async t => {
  const { h, b, s } = t
  await openRow(t)
  await flickIcon(t, 'terminal')
  let a = await s()
  same(
    [names(a), above(a, 0), above(a), titles(a)],
    [['web', 'thunar', 'parole', 'mousepad'], 'web', 'thunar', ['Thunar', 'Web']],
    'thunar',
  )
  sound(a)
  await closeRow(t)
  await quickLeft(t)
  same(titles(await s())[0], 'Web', 'and the slide goes to the one before it')
  await h.tap(...b.home)
  await h.wait()
  a = await openRow(t)
  same([names(a), above(a)], [['web', 'thunar', 'parole', 'mousepad'], 'thunar'], 'web hidden')
  await flickIcon(t, 'thunar')
  a = await s()
  same([names(a), above(a), titles(a)], [['web', 'parole', 'mousepad'], 'web', []], 'no current app left')
  await closeRow(t)
  await quickUp(t)
  same(titles(await s()), ['Web'], 'the slide brings the last one back')
  await openRow(t)
  await flickIcon(t, 'parole')
  await flickIcon(t, 'mousepad')
  a = await s()
  same([names(a), above(a)], [['web'], 'web'], 'the last app is above the button')
  await flickIcon(t, 'web')
  same([(await s()).view, Boolean((await s()).row)], [null, ON], 'the row closes with the last app')
})

test('throw an icon away: only the distance counts, no matter how fast', async t => {
  const { h, s, mid, page } = t
  await openRow(t)
  const at = (await s()).apps.map(x => x.icon.y)
  const kept = async what => {
    const a = await s()
    same(
      [a.view, names(a), titles(a), framed(a), a.titles.length, await crosses(page)],
      [OPEN, ORDER, ALL, null, 0, 0],
      what,
    )
    same(
      a.apps.map(x => x.icon.y),
      at,
      what + ': dropped back',
    )
  }
  for (const [px, ms, steps] of [
    [20, 20, 1],
    [40, 30, 1],
    [40, 60],
    [56, 20, 1],
    [56, 50],
    [56, 400],
    [30, 200],
  ])
    for (const app of ['terminal', 'web']) {
      await h.down(...(await iconOf(mid, app)))
      await h.slide(0, -px, ms, steps)
      await h.up(6)
      await kept(`${px} px in ${ms} ms`)
    }
  await h.down(...(await iconOf(mid, 'web')))
  await h.slide(0, -80, 200)
  await h.slide(0, 40, 200)
  await h.up()
  await kept('up and back')
  for (const [app, px, ms, steps] of [
    ['web', 60, 20, 1],
    ['parole', 60, 900],
    ['thunar', 120, 60],
    ['terminal', 60, 100],
  ]) {
    await h.down(...(await iconOf(mid, app)))
    await h.slide(0, -px, ms, steps)
    await h.up(6)
    ok(!names(await s()).includes(app), `${app} closed by ${px} px in ${ms} ms`)
  }
})

test('throw an icon away: it follows the finger, and the cross shows when letting go would close', async t => {
  const { h, s, page, mid } = t
  const frames = () =>
    page.evaluate(
      () =>
        [...document.querySelectorAll('.titles > button')].filter(
          el => getComputedStyle(el).borderTopColor === 'rgb(255, 255, 255)',
        ).length,
    )
  const first = await openRow(t)
  const at = first.apps[1].icon.y
  const y = async () => (await s()).apps.find(x => x.app === 'terminal').icon.y
  await h.down(...(await iconOf(mid, 'terminal')))
  await h.slide(0, -10, 100)
  ok(near(await y(), at), 'starts without a jump', await y())
  await h.slide(0, -46, 500)
  let a = await s()
  ok(near(await y(), at - 46), 'follows', [at, await y()])
  same([await crosses(page), a.titles.length, await frames()], [0, 2, 1], '46 px, its windows are listed')
  await h.slide(0, -3, 60)
  same([await crosses(page), await frames()], [1, 0], '49 px')
  sound(await s(), 'carried', true)
  await h.slide(0, 5, 100)
  same(await crosses(page), 0, 'back to 44 px')
  await h.slide(0, 80, 300)
  ok(near(await y(), at), 'never below its place')
  await h.slide(0, -60, 400)
  await h.up(200)
  a = await s()
  same([names(a), framed(a)], [ORDER, null], 'kept')
  await h.down(...(await iconOf(mid, 'terminal')))
  await h.slide(0, -60, 500)
  await h.by(0, 0, 900)
  await h.up(200)
  a = await s()
  same(
    [names(a), titles(a), await crosses(page)],
    [['web', 'thunar', 'parole', 'mousepad'], ['Thunar', 'Web'], 0],
    'closed, also after a rest',
  )
  ok(
    a.apps.every(x => near(x.icon.y, at)),
    'nothing left in the air',
  )
})

test('many apps: six fit, and the picked one shows its icon, count and title', async t => {
  const { h, b, s, icon, page } = t
  await h.tap(...b.home, 2)
  await icon('Settings')
  await h.tap(...b.home, 2)
  await icon('Mousepad')
  await h.down(...b.multitasking)
  let a = await s()
  sound(a)
  same(
    [names(a), counts(a), above(a)],
    [['settings', 'mousepad', 'terminal', 'thunar', 'web', 'parole'], [1, 2, 2, 1, 1, 1], 'mousepad'],
    'six',
  )
  const whole = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.tile b, .titles span')]
        .filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline')
        .map(e => e.textContent),
    )
  await h.slide(-14, 0, 90)
  await h.by(0, 0, 100)
  for (const app of ['settings', 'mousepad', 'terminal', 'thunar', 'web', 'parole']) {
    a = await s()
    sound(a, app)
    same([framed(a), a.apps.length, await whole()], [app, 6, []], app)
    const r = await page.evaluate(() => {
      const k = document.querySelector('.app.picked .tile')
      const i = k.getBoundingClientRect()
      return [
        [0.12, 0.12],
        [0, 0.5],
        [0.5, 0],
        [0.99, 0.5],
      ].map(([x, y]) =>
        k.contains(document.elementFromPoint(i.x + 1 + (i.width - 2) * x, i.y + 1 + (i.height - 2) * y)),
      )
    })
    ok(r.every(Boolean), 'nothing covers it', r)
    await h.slide(24.5, 0, 200)
  }
  await h.up()
  same([(await s()).desktop, titles(await s())[0]], [2, 'Parole'], 'opened')
})

test(
  'many apps: twelve get closer and smaller, all in sight, all reachable',
  async t => {
    const { h, b, s, page, mid } = t
    await page.route('**/mock.js', async route => {
      const r = await route.fetch()
      const body = (await r.text())
        .replace(
          'const apps = {',
          "const apps = {\n  ...Object.fromEntries(['ant', 'bee', 'cat', 'dog', 'elk', 'fox'].map(name => [name, { icon: 'M5 5h14v14H5z', pages: { a: ['a'], b: ['b'], c: ['c'] } }])),",
        )
        .replace(
          "[['mousepad', 1],",
          "[['ant', 0], ['bee', 1], ['cat', 2], ['dog', 3], ['elk', 0], ['fox', 1], ['settings', 2], ['mousepad', 1],",
        )
      await route.fulfill({ response: r, body })
    })
    await page.goto(t.url)
    await page.waitForSelector('.window')
    await h.wait(600)
    const all = [...ORDER, 'settings', 'fox', 'elk', 'dog', 'cat', 'bee', 'ant']
    await h.down(...b.multitasking)
    let a = await s()
    same(names(a), all, 'twelve')
    const gaps = a.apps.slice(2).map((x, i) => centerOf(x.icon) - centerOf(a.apps[i + 1].icon))
    ok(
      gaps.every(g => near(g, gaps[0], 0.2)) && a.apps.every(x => x.icon.w >= 12 && x.icon.x + x.icon.w <= a.screen.w),
      'evenly',
      gaps,
    )
    same([above(a, 0), above(a)], ['thunar', 'terminal'], 'the first two in line')
    await h.slide(-14, 0, 90)
    await h.by(0, 0, 400)
    for (const app of all) {
      a = await s()
      same(framed(a), app, app)
      await h.slide(24.5, 0, 200)
    }
    await h.up()
    same(titles(await s())[0], 'Ant', 'the oldest')
    await openRow(t)
    await h.tap(...(await iconOf(mid, 'dog')))
    a = await s()
    same([titles(a)[0], a.desktop], ['Dog', 4], 'a small one can be tapped')
  },
  { changesFiles: true },
)

test('many windows of one app: all titles fit above the icons and can be reached', async t => {
  const { h, b, s, icon, page } = t
  for (let i = 0; i < 12; i++) {
    await h.tap(...b.home, 2)
    await icon('Web')
  }
  await flip(h, b)
  same(titles(await s())[0], 'Terminal 2', 'start')
  await slideLeft(t)
  let a = await s()
  sound(a)
  same([framed(a), a.apps[0].count, a.titles.length, a.picked], ['web', 13, 13, 'Web 13'], 'thirteen')
  ok(
    a.titles.every(x => x.h >= 15),
    'readable',
    a.titles[0].h,
  )
  const cut = await page.evaluate(
    () =>
      [...document.querySelectorAll('.titles > button')].filter(e => {
        const r = e.querySelector('.name').getBoundingClientRect()
        const o = e.getBoundingClientRect()
        return r.top < o.top - 2 || r.bottom > o.bottom + 2
      }).length,
  )
  same(cut, 0, 'text inside')
  await h.slide(0, -24.2 * 12, 1900)
  same((await s()).picked, 'Web', 'the oldest')
  await h.up()
  same(titles(await s())[0], 'Web', 'opened')
})
