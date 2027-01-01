const {
  test,
  ON,
  TICK,
  BAR,
  near,
  ok,
  same,
  titles,
  flip,
  ALL,
  atOnce,
  names,
  above,
  sound,
  quickLeft,
} = require('../helpers')

test('home tap: hides only the current window, at once, and the next one becomes current', async ({ h, b, s }) => {
  same(titles(await s()), ALL, 'start')
  await h.tap(...b.home)
  const a = await s()
  atOnce(a)
  same(titles(a), ['Thunar', 'Terminal', 'Web'], 'windows')
  ok(a.windows[0].active, 'next one is current')
  same(a.buzz, [TICK], 'buzz')
})

test('home taps: hide the windows one by one, then nothing more happens', async ({ h, b, s }) => {
  for (const left of [['Thunar', 'Terminal', 'Web'], ['Terminal', 'Web'], ['Web'], [], []]) {
    await h.tap(...b.home)
    const a = await s()
    same(titles(a), left, 'left')
    if (left.length) atOnce(a)
    await h.wait()
    same(titles(await s()), left, 'nothing more after the wait')
  }
  await flip(h, b)
  same(titles(await s()), ['Web'], 'the last one that was visible comes back')
  await h.wait()
  await flip(h, b)
  same(titles(await s()), ['Terminal', 'Web'], 'then the one before it')
})

test('home double tap: the other desktops keep their windows', async ({ h, b, s }) => {
  await h.tap(...b.home, 2)
  await h.down(...b.home)
  await h.slide(0, -12, 150)
  await h.slide(0, -25, 250)
  await h.up()
  const a = await s()
  same([a.desktop, titles(a)], [2, ['Parole', 'Mousepad']], 'desktop 2')
})

test('home tap followed by something quick runs once', async ({ h, b, s }) => {
  await Promise.all([h.tap(...b.home), h.tap(...b.window, 1, 60)])
  await h.wait()
  let a = await s()
  same(titles(a), ['Thunar', 'Terminal', 'Web'], 'then Window')
  ok(near(a.windows[0].w, a.screen.w), 'acts on the next window', a.windows[0])
  await h.tap(...b.home)
  await h.down(...b.home, 60)
  await h.slide(0, -14, 100)
  a = await s()
  same([a.view, a.picked], ['desktops', 1], 'then a swipe')
  await h.up()
  await h.wait()
  same(titles(await s()), ['Terminal', 'Web'], 'hidden once')
  a = await s()
  const web = a.windows[1]
  await Promise.all([h.tap(...b.home), h.down(a.screen.x + web.x + 60, a.screen.y + web.y + 10, 60)])
  await h.up(60)
  await h.wait()
  same(titles(await s()), ['Web'], 'then a window')
})

test('home swipe: opens after 10 px, desktop 1 at the bottom, current picked, 24 px per step, lift switches', async ({
  h,
  b,
  s,
}) => {
  await h.down(...b.home)
  await h.slide(0, -9, 90)
  ok(!(await s()).view, 'not open at 9 px')
  await h.by(0, -2, 30)
  let a = await s()
  same([a.view, a.picked], ['desktops', 1], 'open')
  const ys = a.desktopCards.sort((p, q) => p.n - q.n).map(c => c.y)
  ok(ys.length === 4 && ys[0] > ys[1] && ys[1] > ys[2] && ys[2] > ys[3], 'stack order', ys)
  ok(
    a.desktopCards.every(c => c.y >= 0 && c.y + c.h <= a.screen.h - BAR + 1),
    'all fit',
  )
  await h.slide(0, -22, 200)
  same((await s()).picked, 1, '33 px: still 1')
  await h.slide(0, -2, 40)
  same((await s()).picked, 2, '35 px: 2')
  await h.slide(0, -24, 200)
  same((await s()).picked, 3, '59 px: 3')
  await h.slide(0, 25.5, 200)
  same((await s()).picked, 2, 'one back: 2')
  await h.up()
  a = await s()
  same([a.desktop, a.view, titles(a)], [2, null, ['Parole', 'Mousepad']], 'switched')
  same(a.buzz, [TICK, TICK, TICK, TICK, TICK], 'buzz: press, open, 3 steps')
})

test('home swipe: end of the stack is silent and moving back works at once', async ({ h, b, s }) => {
  await h.down(...b.home)
  await h.slide(0, -12, 150)
  await h.slide(0, -72, 500)
  let a = await s()
  same(a.picked, 4, 'top')
  same(a.buzz.length, 5, 'ticks')
  await h.slide(0, -150, 900)
  a = await s()
  same([a.picked, a.buzz.length], [4, 5], 'nothing past the end')
  await h.slide(0, 25, 200)
  same((await s()).picked, 3, 'one step back at once')
  await h.slide(0, 48, 400)
  same((await s()).picked, 1, 'down to 1')
  await h.slide(0, 60, 400)
  a = await s()
  same([a.picked, a.buzz.length], [1, 8], 'nothing below 1')
  await h.slide(0, -25, 200)
  same((await s()).picked, 2, 'up again at once')
  await h.up()
  same((await s()).desktop, 2, 'switched')
})

test('home swipe: from desktop 3 down to 1 using only movement above the bar', async ({ h, b, s }) => {
  await h.down(...b.home)
  await h.slide(0, -12, 150)
  await h.slide(0, -49, 400)
  await h.up()
  same((await s()).desktop, 3, 'on 3')
  await h.down(...b.home)
  await h.slide(0, -100, 800)
  await h.slide(0, 74, 600)
  same((await s()).picked, 1, 'picked 1')
  await h.up()
  same((await s()).desktop, 1, 'on 1')
})

test('home swipe: quick swipe of any length and lift keeps the desktop', async ({ h, b, s }) => {
  for (const [len, ms] of [
    [16, 50],
    [30, 60],
    [60, 90],
    [90, 110],
    [140, 140],
    [200, 170],
  ]) {
    await h.down(...b.home)
    await h.curve(0, -len, ms, 0.9)
    const a = await s()
    same([a.view, a.picked], ['desktops', 1], `open after ${len}px/${ms}ms`)
    await h.up(8)
    same((await s()).desktop, 1, `stays after ${len}px/${ms}ms`)
  }
})

test('home swipe: after a long quick swipe each slow 24 px is a step', async ({ h, b, s }) => {
  await h.down(...b.home)
  await h.curve(0, -90, 130)
  same((await s()).picked, 1, 'swipe swallowed')
  await h.slide(0, -26, 200)
  same((await s()).picked, 2, 'then one step')
  await h.up()
  same((await s()).desktop, 2, 'switched')
})

test('home swipe: all desktops are in sight with their numbers, whichever is picked', async ({ h, b, s, page }) => {
  await h.down(...b.home)
  await h.slide(0, -12, 150)
  for (const n of [1, 2, 3, 4]) {
    const a = await s()
    const cards = a.desktopCards.sort((p, q) => p.n - q.n)
    same(a.picked, n, 'picked')
    ok(
      cards.every((c, i) => !i || c.y + c.h <= cards[i - 1].y),
      'nothing overlaps',
      cards,
    )
    ok(
      cards.every(c => c.h > 40 && c.y > 8 && c.y + c.h < a.screen.h - BAR - 8),
      'in sight',
      cards,
    )
    ok(near(cards[0].x - 38, a.screen.w - cards[0].x - cards[0].w, 2.1), 'centered with the numbers', cards[0])
    const numbers = await page.evaluate(() =>
      [...document.querySelectorAll('.desktops > .card > b')].map(b => {
        const r = b.getBoundingClientRect()
        return [
          [6, 6],
          [r.width - 6, 6],
          [6, r.height - 6],
          [r.width - 6, r.height - 6],
        ].every(([x, y]) => document.elementFromPoint(r.x + x, r.y + y) === b)
      }),
    )
    same(numbers, [true, true, true, true], 'numbers')
    await h.slide(0, -24.2, 200)
  }
  await h.up()
})

test('home swipe: a slanted thumb still moves through the desktops', async ({ h, b, s }) => {
  await h.down(...b.home)
  await h.slide(8, -12, 150)
  await h.slide(40, -25, 300)
  same((await s()).picked, 2, '58 degrees right is still up')
  await h.up()
})

test('home tap: the hidden window is the previous one, and the order stays right', async t => {
  const { h, b, s } = t
  const next = ['terminal', 'thunar', 'web', 'parole', 'mousepad']
  await h.tap(...b.home)
  if (ON) {
    const now = await s()
    same([names(now), above(now, 0), above(now)], [next, 'terminal', 'thunar'], 'at once')
  }
  await h.wait()
  await h.down(...b.multitasking)
  let a = await s()
  sound(a)
  same([names(a), above(a)], [next, 'thunar'], 'order')
  await h.slide(-14, 0, 90)
  same((await s()).picked, 'Terminal 2', 'the hidden one')
  await h.up()
  same(titles(await s()), ['Terminal 2', 'Thunar', 'Terminal', 'Web'], 'back')
  await flip(h, b)
  same(titles(await s())[0], 'Thunar', 'flips')
  await h.wait()
  await h.tap(...b.home)
  await h.tap(...b.window, 3)
  a = await s()
  same(titles(a), ['Terminal 2', 'Thunar', 'Terminal', 'Web'], 'cascade keeps the current one in front')
  await h.tap(...b.home)
  await quickLeft(t, 60)
  a = await s()
  same(titles(a), ['Terminal 2', 'Thunar', 'Terminal', 'Web'], 'hide and bring back right away')
})
