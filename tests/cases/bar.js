const { test, ON, BAR, near, ok, same, titles, flip, waited, ALL } = require('../helpers')

test('bar: four buttons in order, at the bottom, one row of 48 px, or two if the apps are always shown', async ({
  s,
}) => {
  const a = await s()
  same(
    a.buttons.map(button => button.name),
    ['home', 'multitasking', 'window', 'back'],
    'order',
  )
  ok(near(a.bar.h, BAR) && near(a.bar.y + a.bar.h, a.screen.h) && near(a.bar.w, a.screen.w), 'bar box', a.bar)
  same([a.view, Boolean(a.row)], [null, ON], 'the app row')
})

test('phone: centered, 80% of the page height, fits', async ({ page }) => {
  const r = await page.evaluate(() => {
    const r = document.querySelector('.phone').getBoundingClientRect()
    return {
      x: r.x,
      y: r.y,
      w: r.width,
      h: r.height,
      W: innerWidth,
      H: innerHeight,
      sw: document.documentElement.scrollWidth,
      sh: document.documentElement.scrollHeight,
    }
  })
  ok(near(r.h, r.H * 0.8), 'height', r)
  ok(near(r.x * 2 + r.w, r.W, 2) && near(r.y * 2 + r.h, r.H, 2), 'center', r)
  ok(r.sw <= r.W && r.sh <= r.H, 'no scroll', r)
})

test('taps: sloppy, long and slow ones', async ({ h, b, s }) => {
  await h.down(...b.home)
  await h.slide(5, -7, 80)
  await h.up(10)
  same(titles(await s())[0], 'Thunar', 'an 8.6 px drift is a tap')
  await flip(h, b)
  await h.down(...b.home)
  await h.by(0, 0, 900)
  await h.up(900)
  same(titles(await s())[0], 'Thunar', 'holding is still a tap')
  await flip(h, b)
  await h.down(...b.home)
  await h.slide(30, 4, 200)
  await h.up()
  same(titles(await s()), ALL, 'sliding sideways off Home cancels')
  await h.down(...b.back)
  await h.slide(-30, 4, 200)
  await h.up()
  await h.wait()
  same((await s()).windows[0].page, '~/projects', 'and off Back')
})

test('taps: a tap followed by a quick grab runs the tap first', async ({ h, b, s }) => {
  await h.tap(...b.window)
  await h.down(...b.window, 80)
  await h.slide(12, 0, 60)
  await h.slide(40, 30, 300)
  await h.up(150)
  const a = await s()
  ok(
    near(a.windows[0].w, a.screen.w) && near(a.windows[0].x, 40, 2.1) && near(a.windows[0].y, 30, 2.1),
    'maximized, then moved',
    a.windows[0],
  )
  await h.tap(...b.window)
  await h.wait()
  ok(near((await s()).windows[0].x, 0), 'tap maximizes again')
  await h.tap(...b.window)
  await h.wait()
  ok((await s()).windows[0].w < a.screen.w - 10, 'and restores the old size', (await s()).windows[0])
})

test('taps: pressing a window or an icon runs the counted tap first', async ({ h, b, s, icon, mid }) => {
  let a = await s()
  const web = a.windows[3]
  const both = [h.tap(...b.window), h.down(a.screen.x + web.x + 60, a.screen.y + web.y + 10, 60)]
  await Promise.all(both)
  await h.up(60)
  a = await s()
  const at = t => a.windows.find(w => w.title === t)
  ok(
    at('Web').active && near(at('Web').w, web.w) && near(at('Terminal 2').w, a.screen.w),
    'the old window is maximized, not the new one',
    a.windows,
  )
  await h.tap(...b.home, 2)
  await icon('Settings')
  const mousepad = await mid('.screen > .desktop > .icons > div:has-text("Mousepad") .icon')
  await Promise.all([h.tap(...b.window), h.tap(...mousepad, 1, 60)])
  a = await s()
  ok(
    at('Mousepad 2').active && at('Mousepad 2').w < a.screen.w && near(at('Settings').w, a.screen.w),
    'same with an icon',
    a.windows,
  )
})

test('taps: another button does not wait for the first', async ({ h, b, s }) => {
  await h.tap(...b.back)
  await h.down(...b.home, 60)
  same((await s()).windows[0].page, '~', 'back ran at once')
  await h.up(50)
  same(titles(await s())[0], 'Thunar', 'then home')
})

test('back: tap is back, double tap is forward only', async ({ h, b, s, page }) => {
  same((await s()).windows[0].page, '~/projects', 'start')
  await h.tap(...b.back)
  await h.wait()
  const a = await s()
  waited(a)
  same(a.windows[0].page, '~', 'back')
  await h.tap(...b.back)
  await h.wait()
  same((await s()).windows[0].page, '~', 'nothing before the first')
  await page.evaluate(() => {
    window.pages = []
    new MutationObserver(() => pages.push(document.querySelector('.window.active .history b').textContent)).observe(
      document,
      { childList: true, subtree: true, characterData: true },
    )
  })
  await h.tap(...b.back, 2)
  same((await s()).windows[0].page, '~/projects', 'forward at once')
  await h.wait()
  await h.tap(...b.back, 2)
  same((await s()).windows[0].page, '~/projects/storm-bar', 'forward')
  await h.wait()
  ok(!(await page.evaluate(() => pages)).includes('~'), 'never back on the way')
})

test('mock: icons open windows, several per app, focus by tap', async ({ h, b, s, icon }) => {
  await h.tap(...b.home, 2)
  await icon('Web')
  await h.tap(...b.home, 2)
  await icon('Web')
  let a = await s()
  same(titles(a), ['Web 3'], 'third web')
  await h.tap(...b.window, 3)
  a = await s()
  same(titles(a), ['Web 3', 'Web 2', 'Terminal 2', 'Thunar', 'Terminal'], 'cascade')
})

test('resize: windows keep their place when the phone changes size', async ({ h, b, s, page }) => {
  await h.tap(...b.window)
  await h.wait()
  const v = page.viewportSize()
  await page.setViewportSize({ width: v.width, height: v.height - 90 })
  await h.wait(200)
  const a = await s()
  const w = a.windows[0]
  ok(near(w.w, a.screen.w) && near(w.y + w.h, a.bar.y), 'still maximized', [w, a.bar])
})

test('pressed button turns white with a black icon', async ({ h, b, page }) => {
  const look = n =>
    page.evaluate(n => {
      const c = getComputedStyle(document.querySelector(`.bar [aria-label=${n}]`))
      return [c.backgroundColor, c.color]
    }, n)
  for (const name of ['home', 'window', 'back', 'multitasking']) {
    await h.down(...b[name])
    same(await look(name), ['rgb(255, 255, 255)', 'rgb(0, 0, 0)'], name)
    await h.up()
    same(await look(name), ['rgba(0, 0, 0, 0)', 'rgb(255, 255, 255)'], name + ' released')
    await h.wait()
  }
})
