import { config } from './config.js'

const length = ({ x, y }) => Math.hypot(x, y)
const between = (a, b) => ({ x: b.x - a.x, y: b.y - a.y })

export const side = ({ x, y }) =>
  Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up'

export class Stroke {
  constructor(point) {
    this.origin = point
    this.points = [point]
    this.reach = 0
  }

  get last() {
    return this.points[this.points.length - 1]
  }

  get total() {
    return between(this.origin, this.last)
  }

  get delta() {
    return between(this.points[this.points.length - 2], this.last)
  }

  add(point) {
    const { origin, points } = this
    const movesLate = points.length === 1 && point.t - origin.t > config.restMs
    if (movesLate) points.push({ ...origin, t: point.t - config.restMs })
    points.push(point)
    while (points.length > 2 && points[1].t < point.t - config.averageMs) points.shift()
    this.reach = Math.max(this.reach, length(this.total))
  }

  positionAt(time) {
    const next = this.points.findIndex(point => point.t > time)
    if (next === 0) return this.points[0]
    const [a, b] = this.points.slice(next - 1, next + 1)
    const part = (time - a.t) / (b.t - a.t)
    return { x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part }
  }

  travel(ms) {
    return between(this.positionAt(this.last.t - ms), this.last)
  }

  speed(ms) {
    return length(this.travel(ms)) / ms
  }

  flick(liftedAt) {
    const rested = liftedAt - this.last.t > config.restMs
    if (rested || this.reach < config.flickMinPx) return null
    const speed = this.speed(config.releaseMs)
    const trend = speed / this.speed(config.averageMs)
    if (trend < config.slowingDown) return null
    const needed = trend > config.speedingUp ? config.gentleSpeed : config.steadySpeed
    return speed >= needed ? side(this.travel(config.releaseMs)) : null
  }
}

export class Picker {
  constructor(sizes, row = 0) {
    this.sizes = sizes
    this.column = 0
    this.rows = sizes.map((_, i) => (i ? 0 : row))
    this.opening = true
  }

  get row() {
    return this.rows[this.column]
  }

  countFrom(x, y) {
    this.low = { x, y }
    this.high = { x, y }
  }

  follow(stroke) {
    const { last } = stroke
    if (!this.openedAt) {
      this.openedAt = last.t
      this.countFrom(last.x, stroke.origin.y - config.swipeStartPx)
    }
    if (this.opening) {
      const { releaseMs, openingSpeed } = config
      const swiping = stroke.speed(releaseMs) > openingSpeed && side(stroke.travel(releaseMs)) === 'up'
      if (swiping) this.countFrom(last.x, last.y)
      else this.opening = last.t - this.openedAt < releaseMs
    }
    const { column, row } = this
    while (this.step(last));
    const changed = column !== this.column || row !== this.row
    if (changed) this.before = { column, row, t: last.t }
    return changed
  }

  step({ x, y }) {
    const { low, high, sizes, column, row } = this
    low.x = Math.min(low.x, x)
    low.y = Math.min(low.y, y)
    high.x = Math.max(high.x, x)
    high.y = Math.max(high.y, y)

    const sideways = sizes.length > 1 ? Math.max(x - low.x, high.x - x) : 0
    const upright = Math.max(y - low.y, high.y - y)
    if (Math.max(sideways, upright) < config.stepPx) return false
    if (sideways > upright) {
      const way = x - low.x > high.x - x ? 1 : -1
      if (sizes[column + way]) this.column += way
      this.countFrom(way > 0 ? low.x + config.stepPx : high.x - config.stepPx, y)
    } else {
      const way = high.y - y > y - low.y ? 1 : -1
      if (row + way >= 0 && row + way < sizes[column]) this.rows[column] += way
      this.countFrom(x, way > 0 ? high.y - config.stepPx : low.y + config.stepPx)
    }
    return true
  }

  settle(stroke, liftedAt) {
    const { before } = this
    const rolled =
      before && liftedAt - before.t < config.restMs && length(stroke.travel(config.restMs)) < config.swipeStartPx
    if (!rolled) return
    this.column = before.column
    this.rows[before.column] = before.row
  }
}

export class TapCounter {
  constructor(actions, run) {
    this.actions = actions
    this.runAction = run
    this.count = 0
  }

  press(button) {
    if (button !== this.button) this.run()
    clearTimeout(this.timer)
    this.button = button
  }

  tap() {
    this.count++
    if (this.count === this.actions[this.button].length) this.run()
    else this.timer = setTimeout(() => this.run(), config.tapWaitMs)
  }

  run() {
    clearTimeout(this.timer)
    const { count } = this
    this.count = 0
    if (count) this.runAction(this.actions[this.button][count - 1])
  }
}
