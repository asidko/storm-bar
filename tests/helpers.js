const cases = []
const test = (name, run, options = {}) => cases.push({ name, run, ...options })
const ON = Boolean(process.env.ON)
const TICK = 15
const PULSE = 40
const ROW = 48
const BAR = ON ? 2 * ROW : ROW
const OPEN = ON ? null : 'apps'
const tall = a => (a.screen.h - BAR + ROW) * 0.75
const near = (a, b, tol = 1.1) => Math.abs(a - b) <= tol
const ok = (cond, what, got) => {
  if (!cond) throw new Error(`${what}${got === undefined ? '' : ' - got ' + JSON.stringify(got)}`)
}
const same = (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), `${what}: want ${JSON.stringify(b)}`, a)
const titles = s => s.windows.map(w => w.title)
const flip = async (h, b) => {
  await h.tap(...b.multitasking, 2)
  await h.wait()
}
const waited = ({ times }, what = 'window') =>
  ok(near(times[what] - times.up, 250), 'waits 0.25 s for another tap', times[what] - times.up)
const ALL = ['Terminal 2', 'Thunar', 'Terminal', 'Web']
const atOnce = ({ times }, what = 'window') => ok(near(times[what], times.up), 'acts at once', times[what] - times.up)
const ORDER = ['thunar', 'terminal', 'web', 'parole', 'mousepad']
const COUNTS = [1, 2, 1, 1, 1]
const names = a => a.apps.map(x => x.app)
const counts = a => a.apps.map(x => x.count)
const framed = a =>
  a.apps
    .filter(x => x.picked)
    .map(x => x.app)
    .join(' ') || null
const centerOf = r => r.x + r.w / 2
const above = (a, button = 1) => a.apps.find(k => near(centerOf(k.icon), centerOf(a.buttons[button])))?.app ?? null
const sound = (a, what = 'row', carried = false) => {
  ok(a.row, what + ': shown')
  ok(
    near(a.row.x, 0, 0.6) && near(a.row.w, a.screen.w, 0.6) && near(a.row.h, ROW, 0.1),
    what + ': as wide as the bar',
    a.row,
  )
  ok(
    a.buttons.every(k => near(k.y, a.row.y + a.row.h, 0.1)),
    what + ': no gap to the buttons',
    [a.row, a.buttons],
  )
  ok(near(a.bar.y + a.bar.h, a.screen.h, 0.6), what + ': at the bottom', a.bar)
  ok(
    near(a.bar.h, 2 * ROW + (a.titles.length ? a.titles.reduce((n, x) => n + x.h, 4) : 0), 0.6),
    what + ': as high as its rows',
    [a.bar.h, a.titles.length],
  )
  ok(a.bar.y >= 40, what + ': some screen is left above', a.bar.y)
  const icons = a.apps.map(k => k.icon)
  icons.forEach((k, i) => i && ok(k.x >= icons[i - 1].x + icons[i - 1].w + 3.5, what + ': icons apart', icons))
  ok(
    icons.every(
      k =>
        k.x >= 1.5 && k.x + k.w <= a.screen.w - 1.5 && (carried || (k.y >= a.row.y && k.y + k.h <= a.row.y + a.row.h)),
    ),
    what + ': icons inside',
    icons,
  )
  ok(
    a.titles.every(
      (k, i) =>
        near(k.y + k.h, i ? a.titles[i - 1].y : a.row.y, 0.1) && k.y >= a.bar.y && k.x >= 0 && k.x + k.w <= a.screen.w,
    ),
    what + ': titles stacked on the row',
    a.titles,
  )
  if (a.popup) {
    ok(near(a.popup.y + a.popup.h, a.bar.y - 6, 0.6), what + ': the settings are right above the row', [a.popup, a.bar])
    ok(a.popup.y >= 0 && a.popup.x >= 0 && a.popup.x + a.popup.w <= a.screen.w, what + ': the settings fit', a.popup)
  }
  const last = centerOf(a.gear)
  ok(
    a.gear.x + a.gear.w <= a.screen.w - 1.5 && icons.every(k => k.x + k.w + 3.5 <= a.gear.x),
    what + ': the gear comes last',
    [icons, a.gear],
  )
  const inLine = icons.length - names(a).indexOf(above(a)) <= 2
  if (!icons.length || inLine) ok(near(last, centerOf(a.buttons[3])), what + ': the gear above Back', a.gear)
  if (!icons.length) return
  ok(above(a), what + ': one icon above Multitasking', icons)
  const first = names(a).indexOf(above(a))
  ok(first < 2 && (!first || above(a, 0) === names(a)[0]), what + ': the previous one above Home', icons)
  const centers = [...icons.slice(first).map(centerOf), ...(inLine ? [] : [last])]
  const gaps = centers.slice(1).map((x, i) => x - centers[i])
  ok(
    gaps.every(g => near(g, gaps[0], 0.2)),
    what + ': evenly spaced',
    gaps,
  )
  if (inLine)
    ok(
      icons.every((k, i) => near(centerOf(k), centerOf(a.buttons[i + 1 - first]))),
      what + ': in line with the buttons',
      icons,
    )
}
const openRow = async ({ h, b, s }) => {
  if (!ON) {
    await h.tap(...b.multitasking)
    await h.wait()
  }
  const a = await s()
  same([a.view, framed(a), Boolean(a.row), a.bar.pressed], [OPEN, null, true, null], 'the row is there, nothing picked')
  return a
}
const iconOf = (mid, app) => mid(`.app:has(.${app}) .icon`)
const openSettings = async t => {
  await openRow(t)
  await t.h.tap(...(await t.mid('.gear .tile')))
  const a = await t.s()
  same([a.view, a.gear.picked, Boolean(a.popup)], ['apps', true, true], 'settings open')
  return a
}
const change = (page, settings) =>
  page.evaluate(async settings => {
    const { act } = await import(new URL('store.js', location.href).href)
    act(s => ({ ...s, ...settings }))
  }, settings)
const crosses = page =>
  page.evaluate(
    () => [...document.querySelectorAll('.cross')].filter(e => getComputedStyle(e).display !== 'none').length,
  )
const highlighted = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('.titles > button')].map(
      el => getComputedStyle(el, '::before').backgroundColor !== 'rgba(0, 0, 0, 0)',
    ),
  )
const openTitles = async t => {
  await openRow(t)
  await t.h.tap(...(await iconOf(t.mid, 'terminal')))
  const a = await t.s()
  same([a.view, framed(a), a.picked], ['apps', 'terminal', 'Terminal 2'], 'titles open')
  return a
}
const closeRow = async ({ h, b, s }) => {
  if ((await s()).view) await h.tap(...b.back)
  await h.wait()
}
const flickIcon = async ({ h, mid }, app, dx = 0, px = 64, ms = 120) => {
  await h.down(...(await iconOf(mid, app)))
  await h.slide(dx, -px, ms)
  await h.up(8)
}
const slideUp = async ({ h, b }, px = 14, ms = 90) => {
  await h.down(...b.multitasking)
  await h.slide(0, -px, ms)
  await h.by(0, 0, 400)
}
const slideLeft = async ({ h, b }, px = 14, ms = 90) => {
  await h.down(...b.multitasking)
  await h.slide(-px, 0, ms)
  await h.by(0, 0, 400)
}
const quickSlide = ({ h, b }, x, y, after = 400) => {
  const down = h.down(...b.multitasking, after)
  const moves = [3, 9, 15, 12, 5].map(px => h.by(x * px, y * px, 18))
  return Promise.all([down, ...moves, h.up(8)])
}
const quickLeft = (t, after) => quickSlide(t, -1, -0.07, after)
const quickUp = (t, after) => quickSlide(t, 0.07, -1, after)
const OTHER = 144 - BAR
const triple = ({ h, b }) => h.tap(...b.multitasking, 3)
const rect = w => [w.x, w.y, w.w, w.h]
const like = (got, want, tol = 0.6) => got.length === want.length && got.every((v, i) => near(v, want[i], tol))
const freeOf = a => a.screen.h - a.reserved
const fills = async ({ s }, what) => {
  const a = await s()
  const [w] = a.windows
  ok(like(rect(w), [0, 0, a.screen.w, freeOf(a)]), what + ': fills the free space', [rect(w), a.screen, a.reserved])
  return a
}

module.exports = {
  test,
  cases,
  ON,
  TICK,
  PULSE,
  ROW,
  BAR,
  OPEN,
  tall,
  near,
  ok,
  same,
  titles,
  flip,
  waited,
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
  openSettings,
  change,
  crosses,
  highlighted,
  closeRow,
  flickIcon,
  slideUp,
  slideLeft,
  quickLeft,
  quickUp,
  OTHER,
  triple,
  rect,
  like,
  freeOf,
  fills,
}
