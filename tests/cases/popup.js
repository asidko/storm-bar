const {
  test,
  ON,
  OPEN,
  TICK,
  ROW,
  near,
  ok,
  same,
  titles,
  ALL,
  sound,
  openRow,
  iconOf,
  flickIcon,
  openSettings,
  change,
  fills,
} = require('../helpers')

const tapSetting = async ({ h, mid }, name, nth = 1, times = 1) =>
  h.tap(...(await mid(`[data-name=${name}] button:nth-of-type(${nth})`)), times)
const stored = page => page.evaluate(() => JSON.parse(localStorage.settings ?? '{}'))
const chosen = page =>
  page.evaluate(() => ({
    style: document.documentElement.dataset.style,
    screen: document.documentElement.dataset.screen,
    options: [...document.querySelectorAll('.chosen')].map(element => element.textContent.trim()),
    on: [...document.querySelectorAll('.switch.on')].map(element => element.closest('.setting').dataset.name),
    steps: [...document.querySelectorAll('.steps > span')].map(element => element.textContent),
  }))

test('gear: always the last one, also when apps close', async t => {
  let a = await openRow(t)
  sound(a)
  for (const app of ['mousepad', 'parole', 'web', 'thunar']) {
    await flickIcon(t, app)
    a = await t.s()
    sound(a, 'without ' + app)
  }
  same([titles(a).length, near(a.gear.x + a.gear.w / 2, a.screen.w * 0.875)], [2, true], 'above Back')
})

test('gear: the icons and the settings take turns, and a slide on the gear does nothing', async t => {
  const { h, s, mid } = t
  await openSettings(t)
  await h.down(...(await iconOf(mid, 'terminal')))
  let a = await s()
  same([a.popup, a.titles.length], [null, 2], 'titles')
  await h.up()
  await h.tap(...(await mid('.gear .tile')))
  a = await s()
  same([Boolean(a.popup), a.titles.length], [true, 0], 'settings')
  await h.tap(...(await mid('.gear .tile')))
  await h.down(...(await mid('.gear .tile')))
  await h.slide(0, -80, 200)
  await h.up()
  a = await s()
  same([a.popup, a.view, a.apps.length, titles(a)], [null, OPEN, 5, ALL], 'a slide')
})

test('settings: each one applies at once and is there after a reload', async t => {
  const { h, s, page, mid } = t
  const first = await openSettings(t)
  same(
    await chosen(page),
    {
      style: 'transparent',
      screen: 'normal',
      options: ['Transparent', 'Normal'],
      on: ON ? ['alwaysShowApps', 'vibration'] : ['vibration'],
      steps: ['Auto', '0 px'],
    },
    'at first',
  )
  for (const [nth, style] of [
    [2, 'light'],
    [1, 'transparent'],
    [3, 'dark'],
  ]) {
    await tapSetting(t, 'style', nth)
    const now = await chosen(page)
    same([now.style, now.options[0].toLowerCase(), (await stored(page)).style], [style, style, style], style)
  }
  await tapSetting(t, 'screen', 2)
  await tapSetting(t, 'coverPanel')
  await tapSetting(t, 'size', 2)
  await tapSetting(t, 'size', 2)
  await tapSetting(t, 'bottomMargin', 2)
  await tapSetting(t, 'alwaysShowApps')
  const a = await s()
  same([a.reserved, Boolean(a.popup), titles(a)], [ON ? ROW : 2 * ROW, true, titles(first)], 'the row')
  sound(a, 'settings')
  const want = {
    style: 'dark',
    screen: 'eink',
    options: ['Dark', 'E-ink'],
    on: [...(ON ? [] : ['alwaysShowApps']), 'vibration', 'coverPanel'],
    steps: ['1.25x', '8 px'],
  }
  same(await chosen(page), want, 'changed')
  await page.reload()
  await page.waitForSelector('.window')
  if (!(await s()).row) await h.tap(...(await mid('.bar [aria-label=multitasking]')))
  await h.tap(...(await mid('.gear .tile')))
  same(await chosen(page), want, 'after a reload')
})

test('settings: the app row makes room for itself like a triple tap does', async t => {
  const { h, b } = t
  await h.tap(...b.window)
  await h.wait()
  await fills(t, 'maximized')
  await openSettings(t)
  for (const what of ['switched', 'switched back']) {
    await tapSetting(t, 'alwaysShowApps')
    await fills(t, what)
  }
})

test('settings: without vibration nothing buzzes', async t => {
  const { h, b, s, page } = t
  await openSettings(t)
  await page.evaluate(() => (buzz.length = 0))
  await tapSetting(t, 'vibration')
  await h.tap(...b.back)
  await h.down(...b.window)
  await h.slide(20, 0, 100)
  await h.up(300)
  same((await s()).buzz, [], 'off')
  await openSettings(t)
  await tapSetting(t, 'vibration')
  same((await s()).buzz, [TICK], 'on again')
})

test('settings: steps stop at both ends and go on from a value in between', async t => {
  const { page } = t
  await openSettings(t)
  const size = async () => (await chosen(page)).steps[0]
  await tapSetting(t, 'size', 1)
  same(await size(), 'Auto', 'nothing below')
  await tapSetting(t, 'size', 2, 10)
  same(await size(), '4x', 'nothing above')
  await tapSetting(t, 'size', 1)
  same(await size(), '3x', 'one back')
  for (const [nth, next] of [
    [1, '1.25x'],
    [2, '1.5x'],
  ]) {
    await change(page, { size: 1.4 })
    await tapSetting(t, 'size', nth)
    same(await size(), next, 'from 1.4')
  }
})

test(
  'settings: a finger resting between them does not block the others',
  async t => {
    const { h, page, mid } = t
    await openSettings(t)
    const f = h.fingers()
    await f.down(0, ...(await mid('[data-name=style] > span')))
    await f.down(1, ...(await mid('[data-name=style] button:nth-of-type(3)')))
    await f.up(1)
    same((await chosen(page)).style, 'dark', 'changed')
    await f.up(0)
  },
  { mode: 'touch' },
)

test('settings: they fit on a low screen', async t => {
  const { b, page, mid } = t
  await page.addStyleTag({ content: '.phone { aspect-ratio: 2 }' })
  await page.setViewportSize({ width: 700, height: 420 })
  b.multitasking = await mid('.bar [aria-label=multitasking]')
  const a = await openSettings(t)
  sound(a, 'settings')
  const spills = await page.evaluate(() => {
    const popup = document.querySelector('.popup').getBoundingClientRect()
    return [...document.querySelectorAll('.setting, .setting > *')]
      .filter(element => {
        const { left, top, right, bottom } = element.getBoundingClientRect()
        return left < popup.left || top < popup.top || right > popup.right || bottom > popup.bottom
      })
      .map(element => element.textContent)
  })
  same(spills, [], 'all inside')
})
