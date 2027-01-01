import { config } from '../ui/config.js'
import { appPicker, desktopPicker, Stroke } from '../ui/gestures.js'

const perKind = 4000
const maxWrongPercent = 0.1

const randomFrom = seed => {
  let s = seed
  const next = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648
  return { next, between: (a, b) => a + next() * (b - a), one: list => list[Math.floor(next() * list.length)] }
}

const ease = a => 10 * a ** 3 - 15 * a ** 4 + 6 * a ** 5
const radians = degrees => (degrees * Math.PI) / 180

const pathOf = pieces => {
  const path = [{ x: 0, y: 0, t: 0 }]
  for (const { rest = 0, px = 0, ms = 0, from = 0, to = from, until = 1, steady } of pieces) {
    const start = path.at(-1)
    if (rest) path.push({ ...start, t: start.t + rest })
    const length = Math.round(ms * until)
    let before = 0
    for (let i = 1; i <= length; i++) {
      const last = path.at(-1)
      const part = (i / length) * until
      const done = steady ? part : ease(part)
      const angle = radians(from + (to - from) * done)
      const step = px * (done - before)
      path.push({ x: last.x + Math.sin(angle) * step, y: last.y - Math.cos(angle) * step, t: last.t + 1 })
      before = done
    }
  }
  return path
}

const reportedBy = ({ hz, hidden, round, noise }, path, random) => {
  const liftedAt = path.at(-1).t
  const at = time => path.find(point => point.t >= time) ?? path.at(-1)
  const report = ({ x, y }, t) => {
    const shaken = [x, y].map(value => value + (random.next() - 0.5) * noise)
    const [a, b] = round ? shaken.map(Math.round) : shaken
    return { x: a, y: b, t }
  }
  const points = []
  for (let time = random.next() * (1000 / hz); time < liftedAt; time += 1000 / hz) {
    const point = at(time)
    if (points.length || Math.hypot(point.x, point.y) >= hidden) points.push(report(point, time))
  }
  const end = report(path.at(-1), liftedAt)
  if (points.length || Math.hypot(end.x, end.y) >= hidden) points.push(end)
  return { points, liftedAt }
}

const screenOf = random => ({
  hz: random.one([120, 60, 60, 50, 30, 20]),
  hidden: random.one([0, 0, 0, 8, 12, 15]),
  round: random.one([false, true, true]),
  noise: random.one([0, 1, 2]),
})

const play = (startPicking, { points, liftedAt }) => {
  const stroke = new Stroke({ x: 0, y: 0, t: 0 })
  let picker
  for (const point of points) {
    stroke.add(point)
    if (picker) picker.follow(stroke)
    else if (stroke.reach >= config.swipeStartPx) picker = startPicking(stroke)
  }
  picker?.settle(stroke, liftedAt)
  return picker ? `app ${picker.column}, window ${picker.row}` : 'nothing'
}

const apps = {
  sizes: [3, 4, 3, 2, 1, 1],
  button: 1,
  slides: { up: { column: 1, row: 1 }, left: { column: 0, row: 0 } },
}
const multitasking = stroke => appPicker(stroke, apps)
const home = stroke => desktopPicker(stroke, 2)

const tail = random =>
  random.one([{}, { px: random.between(2, 9), ms: random.between(15, 45), from: random.between(0, 360), steady: true }])
const slide = (middle, slant, bend, px, ms, more) => random => {
  const angle = middle + random.between(-slant, slant)
  const turn = random.between(-bend, bend) / 2
  const until = random.one([1, random.between(0.6, 1)])
  return [
    { rest: random.one([0, 0, random.between(40, 500)]) },
    { px: random.between(...px), ms: random.between(...ms), from: angle - turn, to: angle + turn, until, ...more },
    tail(random),
  ]
}
const arc = (from, to) => random =>
  [
    {
      px: random.between(30, 130),
      ms: random.between(60, 220),
      from: random.between(...from),
      to: random.between(...to),
    },
  ]
const paused = angle => random =>
  [
    { px: random.between(18, 30), ms: random.between(40, 80), from: angle, steady: true },
    { rest: random.between(30, 90) },
    { px: random.between(10, 60), ms: random.between(40, 120), from: angle, steady: true },
  ]
const steady = { steady: true, until: 1 }
const anyLength = [18, 130]
const quick = [50, 220]
const other = 'app 1, window 1'
const previous = 'app 0, window 0'

const kinds = [
  ['up, quick', multitasking, other, slide(0, 30, 20, anyLength, quick)],
  ['up, quick, leaning to the right', multitasking, other, slide(35, 15, 10, anyLength, quick)],
  ['up, relaxed', multitasking, other, slide(0, 25, 20, [30, 70], [200, 320])],
  ['up, slow and steady', multitasking, other, slide(0, 25, 10, [45, 60], [250, 400], steady)],
  ['up, bending to the left', multitasking, other, arc([0, 20], [-60, -40])],
  ['up, coming from the left', multitasking, other, arc([-60, -40], [-10, 20])],
  ['up, with a pause', multitasking, other, paused(0)],
  ['left, quick', multitasking, previous, slide(-90, 30, 20, anyLength, quick)],
  ['left, quick, leaning down', multitasking, previous, slide(-125, 15, 10, anyLength, quick)],
  ['left, relaxed', multitasking, previous, slide(-90, 25, 20, [30, 70], [200, 320])],
  ['left, slow and steady', multitasking, previous, slide(-90, 25, 10, [45, 60], [250, 400], steady)],
  ['left, coming from above', multitasking, previous, arc([-60, -40], [-110, -90])],
  ['left, with a pause', multitasking, previous, paused(-90)],
  ['right, one step', multitasking, 'app 2, window 0', slide(90, 12, 5, [28, 40], [60, 400], { until: 1 })],
  ['Home, quick: stays on the desktop', home, 'app 0, window 2', slide(0, 30, 20, [20, 150], [40, 160])],
]

for (const [name, startPicking, want, make] of kinds) {
  const random = randomFrom(4711)
  const wrong = {}
  for (let i = 0; i < perKind; i++) {
    const got = play(startPicking, reportedBy(screenOf(random), pathOf(make(random)), random))
    if (got !== want) wrong[got] = (wrong[got] ?? 0) + 1
  }
  const count = Object.values(wrong).reduce((a, b) => a + b, 0)
  const percent = (100 * count) / perKind
  const failed = percent > maxWrongPercent
  if (failed) process.exitCode = 1
  console.log(failed ? 'FAIL' : 'ok  ', name.padEnd(36), `${percent.toFixed(2)}% wrong`, count ? wrong : '')
}
