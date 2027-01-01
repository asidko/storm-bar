import { spawnSync } from 'node:child_process'
import { config } from '../ui/config.js'
import { appPicker, desktopPicker, Stroke } from '../ui/gestures.js'
import * as windows from '../ui/windows.js'

const cases = Number(process.argv[3] ?? 20000)
const seed = Number(process.argv[2] ?? 1)

let s = seed
const next = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648
const between = (a, b) => a + next() * (b - a)
const whole = (a, b) => Math.floor(between(a, b + 1))
const one = list => list[whole(0, list.length - 1)]

const stroke = () => {
  const button = one(['home', 'apps', 'apps'])
  const points = [{ x: whole(0, 400), y: whole(700, 800), t: whole(1000, 2000) }]
  for (let i = whole(1, 5); i > 0; i--) {
    const [angle, speed, step] = [between(0, 2 * Math.PI), between(0, 1.5), one([4, 8, 16, 33])]
    for (let j = whole(1, 15); j > 0; j--) {
      const last = points.at(-1)
      const t = last.t + step + one([0, 0, 0, 0, 0, 0, 120])
      const px = speed * step
      points.push({ x: Math.round(last.x + Math.cos(angle) * px), y: Math.round(last.y + Math.sin(angle) * px), t })
    }
  }
  const liftedAt = points.at(-1).t + one([0, 5, 20, 60, 200])
  const line = ['stroke', button, liftedAt, ...points.flatMap(({ x, y, t }) => [x, y, t])].join(' ')

  const slides = { up: { column: 1, row: 1 }, left: { column: 0, row: 0 } }
  const start = {
    home: stroke => desktopPicker(stroke, 2),
    apps: stroke => appPicker(stroke, { sizes: [3, 4, 3, 2, 1, 1], button: 1, slides }),
  }[button]
  const moving = new Stroke(points[0])
  let picker
  const picked = () => (picker ? `${picker.column}/${picker.row}` : '-')
  const told = points.slice(1).map(point => {
    moving.add(point)
    if (picker) picker.follow(moving)
    else if (moving.reach >= config.swipeStartPx) picker = start(moving)
    return picked()
  })
  picker?.settle(moving, liftedAt)
  return { line, want: [...told, picked(), moving.flick(liftedAt) ?? 'none'].join(' ') }
}

const px = value => Math.round(Number((value * 100).toFixed(4)))
const placeOf = ({ x, y, w, h, part }) => [px(x), px(y), px(w), px(h), part ?? '-'].join(' ')
const shown = s => {
  const list = s.windows.map(win =>
    [win.id, win.desktop, win.hidden, win.fullscreen, placeOf(win), win.restore ? placeOf(win.restore) : '-'].join(' '),
  )
  return `${s.desktop} ${windows.columnsByApp(s).length} ${list.join(' ')} | `
}

const arrangement = () => {
  const list = Array.from({ length: whole(1, 9) }, (_, id) => ({
    id,
    app: one(['a', 'b', 'c', 'd']),
    desktop: one([0, 0, 1]),
    hidden: false,
    fullscreen: false,
    part: null,
    restore: null,
    x: whole(-50, 500),
    y: whole(0, 300),
    w: whole(200, 900),
    h: whole(200, 700),
  }))
  let s = { w: whole(400, 1300), h: whole(500, 900), alwaysShowApps: false, desktop: 0, windows: list }
  const words = ['windows', s.w, s.h, list.length]
  words.push(...list.flatMap(({ app, desktop, x, y, w, h }) => [app, desktop, x, y, w, h]))
  let want = ''
  for (let i = whole(1, 12); i > 0; i--) {
    const id = one(s.windows)?.id
    const changes = [['switchDesktop', whole(0, 2)], ['hideCurrent'], ['showDesktop'], ['toggleMaximize']]
    changes.push(['toggleMaximize'], ['makeTall'], ['cascade'], ['toggleAppRow'])
    if (id !== undefined) {
      changes.push(['focus', id], ['focus', id], ['previousApp'], ['close', id], ['closeApp', one(s.windows).app])
      changes.push(['moveBy', id, whole(-900, 900), whole(-900, 900)], ['moveBy', id, whole(-90, 90), whole(-90, 90)])
      changes.push(['fill', id, one(['up', 'down', 'left', 'right'])], ['setFullscreen', id, one([true, false])])
    }
    const [name, ...args] = one(changes)
    words.push(name, ...args)
    s = windows[name](s, ...(name === 'moveBy' ? [args[0], { x: args[1], y: args[2] }] : args))
    want += shown(s)
  }
  return { line: words.join(' '), want }
}

const all = Array.from({ length: cases }, (_, i) => (i % 2 ? arrangement() : stroke()))
const manifest = new URL('../Cargo.toml', import.meta.url).pathname
const command = ['run', '-q', '--manifest-path', manifest, '-p', 'storm-bar-shared', '--example', 'replay']
const input = all.map(({ line }) => line + '\n').join('')
const { stdout, stderr } = spawnSync('cargo', command, { input, encoding: 'utf8', maxBuffer: 2 ** 30 })
const got = stdout.split('\n')
const wrong = all.map(({ line, want }, i) => ({ line, want, got: got[i] })).filter(({ want, got }) => want.trim() !== got?.trim())
console.log(stderr)
for (const { line, want, got } of wrong.slice(0, 3)) console.log(`${line}\n  prototype ${want}\n  native    ${got}\n`)
console.log(`${cases} cases, ${wrong.length} differ`)
process.exitCode = wrong.length || got.length <= cases ? 1 : 0
