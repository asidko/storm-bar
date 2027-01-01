const {
  test,
  ON,
  OPEN,
  near,
  ok,
  same,
  titles,
  flip,
  ALL,
  ORDER,
  names,
  counts,
  framed,
  openRow,
  iconOf,
  openTitles,
  closeRow,
  flickIcon,
  slideUp,
  quickLeft,
  OTHER,
  rect,
  like,
  freeOf,
} = require('../helpers')

const onScreen = {
  'an icon on the desktop': async ({ mid }) => mid('.screen > .desktop > .icons > div:first-child .icon'),
  'the title bar': async ({ mid }) => mid('.screen > .desktop > .window.active header'),
  'a window': async ({ mid }) => mid('.screen > .desktop > .window.active .page'),
  'the close button': async ({ mid }) => mid('.screen > .desktop > .window.active .frame button'),
  'the screen beside open titles': async t => {
    const a = await openTitles(t)
    return [a.screen.x + a.screen.w / 2, a.screen.y + 30]
  },
}
const onRow = {
  'an icon of the row': async t => {
    await openRow(t)
    return iconOf(t.mid, 'web')
  },
  'the icon above the button': async t => {
    await openRow(t)
    return iconOf(t.mid, 'thunar')
  },
  'the title of a window': async t => {
    await openTitles(t)
    return t.mid('.titles > button:last-child')
  },
}
const settled = a => [
  a.view,
  titles(a),
  a.desktop,
  framed(a),
  a.bar.pressed,
  a.windows.map(w => w.page),
  names(a),
  counts(a),
]

test(
  'cancelled touch: nothing picked, nothing stuck',
  async t => {
    const { h, b, s, mid } = t
    await slideUp(t)
    await h.slide(26, 0, 200)
    await h.cancel()
    let a = await s()
    same([a.view, titles(a), a.bar.pressed, a.titles.length], [null, ALL, null, 0], 'slide')
    await h.down(...b.multitasking)
    await h.cancel()
    a = await s()
    same([a.view, a.bar.pressed], [null, null], 'touch')
    await quickLeft(t)
    same(titles(await s())[0], 'Thunar', 'works after')
    await quickLeft(t)
    await openRow(t)
    await h.down(...(await iconOf(mid, 'thunar')))
    await h.slide(0, -60, 300)
    await h.cancel()
    a = await s()
    same([a.view, titles(a), framed(a)], [OPEN, ALL, null], 'icon')
    ok(near(a.apps[1].icon.y, a.apps[0].icon.y), 'dropped back')
  },
  { mode: 'touch' },
)

for (const [where, find] of Object.entries({ ...onScreen, ...onRow }))
  test(
    `a hand resting on ${where} never blocks the buttons, and lifting it does nothing`,
    async t => {
      const { b, s, h } = t
      const f = t.h.fingers()
      const reset = async () => {
        await closeRow(t)
        if (titles(await s())[0] !== 'Terminal 2') await flip(h, b)
        same(titles(await s()), ALL, 'start again')
      }
      const uses = {
        home: async () => {
          const open =
            (await s()).view && where !== 'an icon of the row' && where !== 'the icon above the button'
              ? 1
              : !ON && (await s()).view
              ? 1
              : 0
          await f.down(1, ...b.home)
          ok((await s()).bar.pressed === 'home', 'home reacts')
          await f.up(1)
          await h.wait()
          const a = await s()
          same(a.view, null, 'closed')
          ok(open ? titles(a).length === 4 : titles(a).length === 3, 'home works', titles(a))
          return async () => {
            if (titles(await s()).length === 3) await flip(h, b)
          }
        },
        back: async () => {
          const before = (await s()).windows[0].page
          await f.down(1, ...b.back)
          ok((await s()).bar.pressed === 'back', 'back reacts')
          await f.up(1)
          await h.wait()
          const a = await s()
          same(a.view, null, 'closed')
          return async () => {
            if ((await s()).windows[0].page !== before) await h.tap(...b.back, 2)
          }
        },
        window: async () => {
          await f.down(1, ...b.window)
          ok((await s()).bar.pressed === 'window', 'window reacts')
          await f.up(1)
          await h.wait()
          const a = await s()
          same(a.view, null, 'closed')
          ok(near(a.windows[0].w, a.screen.w), 'window works', a.windows[0])
          return async () => h.tap(...b.window)
        },
        grab: async () => {
          const from = (await s()).windows[0]
          await f.down(1, ...b.window)
          await f.by(1, 0, 12)
          await f.by(1, 15, 40)
          await f.by(1, 0, 1)
          f.rest(0.1)
          const a = await s()
          ok(near(a.windows[0].x - from.x, 15, 3) && near(a.windows[0].y - from.y, 41, 4), 'grab works', [
            from,
            a.windows[0],
          ])
          await f.up(1)
          return async () => {}
        },
        multitasking: async () => {
          await f.down(1, ...b.multitasking)
          ok((await s()).bar.pressed === 'multitasking', 'multitasking reacts')
          await f.up(1)
          await h.wait()
          same(titles(await s()), ALL, 'tap works')
          return async () => {}
        },
        slide: async () => {
          await f.down(1, ...b.multitasking)
          await f.by(1, -40, 2, 3)
          same(framed(await s()), 'thunar', 'picks')
          await f.up(1)
          same([(await s()).view, titles(await s())[0]], [null, 'Thunar'], 'slide works')
          return async () => {}
        },
        desktops: async () => {
          await f.down(1, ...b.home)
          await f.by(1, 0, -14, 3)
          same((await s()).view, 'desktops', 'swipe works')
          await f.up(1)
          same((await s()).view, null, 'closed')
          return async () => {}
        },
      }
      for (const [name, use] of Object.entries(uses)) {
        const [x, y] = await find(t)
        await f.down(0, x, y)
        f.rest(0.6)
        const undo = await use()
        const before = await s()
        f.rest(0.5)
        await f.up(0)
        await h.wait(40)
        same(settled(await s()), settled(before), name + ': lifting the hand does nothing')
        await undo()
        await reset()
      }
    },
    { mode: 'touch', slow: true },
  )

for (const [where, find] of Object.entries(onScreen))
  test(
    `a hand resting on ${where} never blocks the icons of the row`,
    async t => {
      const { s, mid, h, b } = t
      const f = t.h.fingers()
      if (!ON && !where.includes('titles')) {
        const spot = await find(t)
        await f.down(0, ...spot)
        await f.down(1, ...b.multitasking)
        await f.up(1)
        f.rest(0.6)
        same((await s()).view, 'apps', 'the row opens')
      } else await f.down(0, ...(await find(t)))
      f.rest(0.6)
      await f.down(1, ...(await iconOf(mid, 'web')))
      same(framed(await s()), 'web', 'reacts')
      await f.up(1)
      let a = await s()
      same([a.view, titles(a)[0]], [null, 'Web'], 'opens')
      const before = await s()
      f.rest(0.5)
      await f.up(0)
      await h.wait(40)
      same(settled(await s()), settled(before), 'lifting the hand does nothing')
      await h.wait()
      await openRow(t)
      await flickIcon(t, 'web')
      a = await s()
      same(names(a), ['thunar', 'terminal', 'parole', 'mousepad'], 'and a flick works after')
    },
    { mode: 'touch' },
  )

test(
  'a second finger does not disturb a gesture, on the screen, the row or the buttons',
  async t => {
    const { b, s, mid, h } = t
    const f = t.h.fingers()
    const a0 = await s()
    const web = a0.windows[3]
    const behind = [a0.screen.x + web.x + 60, a0.screen.y + web.y + 10]
    await f.down(0, ...b.multitasking)
    await f.by(0, -14, 0, 3)
    await f.by(0, -1, 0, 1)
    for (const [what, place] of [
      ['a window behind', behind],
      ['the row', await iconOf(mid, 'parole')],
      ['a title', await mid('.titles > button')],
      ['Home', b.home],
      ['the same button', [b.multitasking[0] + 20, b.multitasking[1]]],
    ]) {
      await f.down(1, ...place)
      let a = await s()
      same([framed(a), names(a), titles(a)], ['thunar', ORDER, ALL], what)
      await f.up(1)
      a = await s()
      same([a.view, framed(a), titles(a)], ['apps', 'thunar', ALL], what + ' lifted')
    }
    await f.up(0)
    same(titles(await s())[0], 'Thunar', 'picked with the first finger')
    await quickLeft(t)
    await h.wait()
    const from = (await s()).windows[0]
    const [x, y] = b.window
    await f.down(0, x, y)
    await f.move(0, x - 12, y)
    await f.move(0, x - 32, y + 5)
    await f.down(1, ...b.home)
    let a = await s()
    same([titles(a)[0], a.bar.pressed], [from.title, 'window'], 'Window')
    await f.move(0, x - 42, y + 5)
    await f.up(1)
    await f.move(0, x - 42, y + 6)
    f.rest(0.1)
    await f.up(0)
    a = await s()
    ok(near(a.windows[0].x, from.x - 30, 2.1) && a.bar.pressed === null, 'still moving with the first', [
      from,
      a.windows[0],
    ])
    await h.wait()
    await openRow(t)
    await f.down(0, ...(await iconOf(mid, 'web')))
    await f.down(1, ...(await iconOf(mid, 'parole')))
    same(framed(await s()), 'web', 'first finger on the row')
    await f.up(1)
    same([(await s()).view, framed(await s())], ['apps', 'web'], 'second ignored')
    await f.up(0)
    same(titles(await s())[0], 'Web', 'opened by the first')
  },
  { mode: 'touch' },
)

test(
  'triple tap: works with a hand resting on the screen',
  async t => {
    const { h, b, s, mid } = t
    const f = t.h.fingers()
    await f.down(0, ...(await mid('.screen > .desktop > .window.active .page')))
    f.rest(0.6)
    for (let i = 0; i < 3; i++) {
      await f.down(1, ...b.multitasking)
      await f.up(1)
    }
    const a = await s()
    same([a.reserved, titles(a), a.view], [OTHER, ALL, null], 'switched')
    f.rest(0.5)
    await f.up(0)
    await h.wait()
    same([(await s()).reserved, titles(await s())], [OTHER, ALL], 'lifting the hand does nothing')
  },
  { mode: 'touch' },
)

test(
  'a second finger during the last tap does not end the count: triple tap on Multitasking, double tap on Window',
  async t => {
    const { h, b, s, mid } = t
    const f = t.h.fingers()
    const [x, y] = await mid('.screen > .desktop > .wallpaper')
    const low = [x, y + 150]
    const n = async (k, times) => {
      for (let i = 0; i < times; i++) {
        await f.down(1, ...k)
        await f.up(1)
      }
    }
    await n(b.multitasking, 2)
    await f.down(1, ...b.multitasking)
    await f.down(0, ...low)
    await f.up(0)
    await f.up(1)
    let a = await s()
    same([a.reserved, titles(a), a.view], [OTHER, ALL, null], 'row switched, no app on the way')
    await h.wait()
    await n(b.window, 1)
    await f.down(1, ...b.window)
    await f.down(0, ...low)
    await f.up(0)
    await f.up(1)
    await h.wait()
    a = await s()
    const free = freeOf(a)
    ok(
      like(rect(a.windows[0]), [0, (free - (free + 48) * 0.75) / 2, a.screen.w, (free + 48) * 0.75], 1.1),
      'made tall',
      rect(a.windows[0]),
    )
  },
  { mode: 'touch' },
)
