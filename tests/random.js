const { chromium } = require('playwright')
const { load, openPage, sizes, withLimit } = require('./hand')
const { sound } = require('./helpers')
const { serve } = require('./serve')

const gestures = Number(process.argv[2] ?? 150)
const firstSeed = Number(process.argv[3] ?? 1)

const randomFrom = seed => {
  let s = seed
  const next = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648
  return {
    chance: part => next() < part,
    between: (a, b) => a + next() * (b - a),
    one: list => list[Math.floor(next() * list.length)],
  }
}

const centerOf = ({ x, y, w, h }) => [x + w / 2, y + h / 2]

const placeOn = (a, random) => {
  const { screen, buttons, apps, titles, windows, gear, popup } = a
  const places = {
    button: () => centerOf(random.one(buttons)),
    multitasking: () => [screen.w * 0.375 + random.between(-25, 25), screen.h - random.between(4, 44)],
    app: () => centerOf(random.one(apps).icon),
    title: () => centerOf(random.one(titles)),
    gear: () => centerOf(gear),
    setting: () => [popup.x + random.between(4, popup.w - 4), popup.y + random.between(4, popup.h - 4)],
    header: () => [windows[0].x + random.between(10, windows[0].w - 10), windows[0].y + 12],
    icon: () => [random.between(2, screen.w - 2), screen.h - a.reserved - random.between(30, 130)],
    edge: () => [random.between(2, screen.w - 2), screen.h + random.between(-8, 12)],
    screen: () => [random.between(2, screen.w - 2), random.between(2, screen.h - 2)],
  }
  const kinds = ['multitasking', 'icon', 'edge', 'screen']
  if (buttons.length) kinds.push('button', 'button', 'button')
  if (apps.length) kinds.push('app', 'app', 'app')
  if (titles.length) kinds.push('title', 'title')
  if (windows.length) kinds.push('header')
  if (gear) kinds.push('gear')
  if (popup) kinds.push('setting', 'setting', 'setting', 'setting')
  const kind = random.one(kinds)
  const [x, y] = places[kind]()
  return { kind, x: screen.x + x, y: screen.y + y }
}

const movesOf = (kind, random) => {
  const line = (px, py, ms, steps) => Array.from({ length: steps }, () => [px / steps, py / steps, ms / steps])
  const angle = random.between(0, 2 * Math.PI)
  const px = random.between(15, 120)
  if (kind === 'flick') return line(Math.cos(angle) * px, Math.sin(angle) * px, random.between(40, 160), 5)
  const parts = { swipe: 2, wander: 6, cancel: 2 }[kind] ?? 0
  return Array.from({ length: parts }, () =>
    line(random.between(-120, 120), random.between(-160, 60), random.between(40, 500), 5),
  ).flat()
}

const secondFinger = (h, a, random, steps) => {
  const fingers = h.fingers()
  const place = placeOn(a, random)
  const from = Math.floor(random.between(0, steps))
  const to = from + Math.floor(random.between(1, 8))
  const moving = random.chance(0.5)
  let down = false
  return {
    name: `second finger on ${place.kind} from step ${from} to ${to}${moving ? ', moving' : ''}`,
    at: async step => {
      if (step === from) {
        await fingers.down(1, place.x, place.y)
        down = true
      } else if (down && step === to) {
        await fingers.up(1)
        down = false
      } else if (down && moving) await fingers.by(1, random.between(-15, 15), random.between(-25, 10), 1)
    },
    end: () => down && fingers.up(1),
    drop: () => (down = false),
  }
}

const gesture = async ({ h, mode }, a, random) => {
  const kind = random.one(['tap', 'tap', 'double', 'triple', 'swipe', 'swipe', 'flick', 'wander', 'cancel'])
  const place = placeOn(a, random)
  const presses = { double: 2, triple: 3 }[kind] ?? 1
  const moves = movesOf(kind, random)
  const steps = presses * (moves.length + 2)
  const second = mode === 'touch' && random.chance(0.4) ? secondFinger(h, a, random, steps) : null
  let step = 0
  const next = () => second?.at(step++)
  for (let i = 0; i < presses; i++) {
    await next()
    await h.down(place.x, place.y, i ? 90 : 400)
    for (const move of moves) {
      await next()
      await h.by(...move)
    }
    await next()
    if (kind === 'cancel' && mode === 'touch') {
      await h.cancel()
      second?.drop()
    } else await h.up(random.one([8, 20, 60, 120]))
  }
  await second?.end()
  if (random.chance(0.5)) await h.wait(random.one([20, 290]))
  const where = `${kind} on ${place.kind} ${Math.round(place.x - a.screen.x)},${Math.round(place.y - a.screen.y)}`
  return second ? `${where}, ${second.name}` : where
}

const readState = async () => {
  const { state } = await import(new URL('store.js', location.href).href)
  const remembered = Object.entries(JSON.parse(localStorage.settings ?? '{}'))
  return {
    windows: state.windows,
    w: state.w,
    forgotten: remembered.filter(([name, value]) => state[name] !== value).map(([name]) => name),
    inTheAir: [...document.querySelectorAll('.tile')].some(
      tile => tile.style.transform || tile.classList.contains('closing'),
    ),
  }
}

const problemsOf = (a, state) => {
  const problems = []
  const check = (fine, what) => fine || problems.push(what)
  const always = a.reserved === 96
  const free = a.screen.h - a.reserved
  const [front] = a.windows
  check(a.bar || front?.fullscreen, 'bar missing')
  check(!a.bar?.pressed, `button stuck: ${a.bar?.pressed}`)
  check(a.view !== 'desktops', 'desktops stuck')
  check(!a.bar || Boolean(a.row) === (always || a.view === 'apps'), 'row wrongly shown or hidden')
  check(!always || a.view !== 'apps' || a.titles.length || a.popup, 'open without titles or settings')
  check(Boolean(a.popup) === Boolean(a.gear?.picked), 'settings open without the gear')
  check(!a.apps.some(app => app.picked) || a.titles.length > 1, 'pick stuck')
  check(!state.inTheAir, 'icon left in the air')
  check(
    a.windows.every((win, i) => win.active === !i),
    'the active window is not the front one',
  )
  if (a.row) {
    try {
      sound(a)
    } catch (error) {
      problems.push(error.message)
    }
  }
  const parts = {
    all: [0, 0, state.w, free],
    up: [0, 0, state.w, free / 2],
    down: [0, free / 2, state.w, free / 2],
    left: [0, 0, state.w / 2, free],
    right: [state.w / 2, 0, state.w / 2, free],
  }
  for (const top of state.windows) {
    const name = `${top.app} ${top.number}`
    check(!top.restore?.restore, `${name}: restore of a restore`)
    for (const win of [top, top.restore].filter(Boolean)) {
      const fits = !win.part || [win.x, win.y, win.w, win.h].every((v, i) => Math.abs(v - parts[win.part][i]) < 0.01)
      check(fits, `${name}: does not fill its part`)
      const inReach = win.y >= 0 && win.y <= free - 63.9 && win.x <= state.w - 63.9 && win.x + win.w >= 63.9
      check(inReach, `${name}: out of reach`)
    }
  }
  check(!state.forgotten.length, `not remembered: ${state.forgotten}`)
  return problems
}

const runPage = async (browser, url, setting, seed) => {
  const random = randomFrom(seed)
  const tab = await openPage(browser, setting)
  const t = await load(tab, url)
  const log = []
  let failed = 0
  let a = await t.s()
  for (let i = 0; i < gestures && failed < 3; i++) {
    log.push(await withLimit(gesture(t, a, random), 15))
    a = await t.s()
    const problems = [...problemsOf(a, await t.page.evaluate(readState)), ...tab.errors.splice(0)]
    if (!problems.length) continue
    failed++
    const { mode, size, on } = setting
    console.log(`FAIL ${problems.join('; ')}\n     ${mode}, ${size}, row ${on ? 'always' : 'on touch'}, seed ${seed}`)
    console.log(`     after gesture ${i}: ${log.slice(-4).join(' | ')}`)
  }
  await tab.context.close()
  return { done: log.length, second: log.filter(line => line.includes('second finger')).length, failed }
}

const run = async () => {
  const { url, close } = await serve()
  const browser = await chromium.launch()
  const settings = [false, true].flatMap(on =>
    ['touch', 'mouse'].flatMap(mode => Object.keys(sizes).map(size => ({ on, mode, size }))),
  )
  const pages = await Promise.all(settings.map((setting, i) => runPage(browser, url, setting, firstSeed * 1000 + i)))
  await browser.close()
  close()
  const sum = key => pages.reduce((n, page) => n + page[key], 0)
  console.log(`${sum('done')} random gestures, ${sum('second')} with a second finger, ${sum('failed')} problems`)
  process.exitCode = sum('failed') ? 1 : 0
}

run()
