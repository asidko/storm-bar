import { config } from './config.js'

const clamp = (value, min, max) => Math.min(Math.max(value, min), max)

export const areaHeight = s => s.h - config.rowPx * (s.alwaysShowApps ? 2 : 1)
export const current = s => s.windows.find(w => w.desktop === s.desktop && !w.hidden)
export const columnsByApp = s => {
  const { windows } = keepCurrentFirst(s)
  const columns = [...new Set(windows.map(w => w.app))].map(app => windows.filter(w => w.app === app))
  if (!current(s) || columns.length < 2) return columns
  const [now, previous, ...older] = columns
  return [previous, now, ...older]
}

const lowestTop = s => areaHeight(s) - config.keepVisiblePx
const partsOf = s => {
  const { w } = s
  const h = areaHeight(s)
  return {
    all: { x: 0, y: 0, w, h },
    up: { x: 0, y: 0, w, h: h / 2 },
    down: { x: 0, y: h / 2, w, h: h / 2 },
    left: { x: 0, y: 0, w: w / 2, h },
    right: { x: w / 2, y: 0, w: w / 2, h },
  }
}

const update = (s, id, fields) => ({ ...s, windows: s.windows.map(w => (w.id === id ? { ...w, ...fields } : w)) })
const place = (s, id, rect) => update(s, id, { part: null, restore: null, fullscreen: false, ...rect })
export const fill = (s, id, part, restore) => place(s, id, { ...partsOf(s)[part], part, restore })
const bringToFront = (s, win) => ({ ...s, windows: [win, ...s.windows.filter(w => w.id !== win.id)] })
const withCurrent = change => (s, ...args) => {
  const win = current(s)
  return win ? change(s, win, ...args) : s
}
export const keepCurrentFirst = withCurrent(bringToFront)

export const focus = (s, id) => {
  const win = s.windows.find(w => w.id === id)
  return bringToFront({ ...s, desktop: win.desktop }, { ...win, hidden: false })
}

export const columnAboveButton = s => (current(s) && columnsByApp(s).length > 1 ? 1 : 0)

export const quickSlides = s => {
  const columns = columnsByApp(s)
  const button = columnAboveButton(s)
  const lastUsedIn = column => ({ column, row: Math.max(0, columns[column].findIndex(w => w !== current(s))) })
  return { up: lastUsedIn(button), left: lastUsedIn(Math.max(0, button - 1)) }
}

export const previousApp = s => {
  const { column, row } = quickSlides(s).left
  return focus(s, columnsByApp(s)[column][row].id)
}

export const close = (s, id) => keepCurrentFirst({ ...s, windows: s.windows.filter(w => w.id !== id) })

export const closeFirstOf = (s, app) => {
  const [first, next] = s.windows.filter(w => w.app === app)
  const windows = s.windows.filter(w => w !== next).flatMap(w => (w === first ? (next ?? []) : w))
  return keepCurrentFirst({ ...s, windows })
}

export const switchDesktop = (s, desktop) => keepCurrentFirst({ ...s, desktop })

export const hideCurrent = withCurrent((s, win) => update(s, win.id, { hidden: true }))

export const showDesktop = s => ({
  ...s,
  windows: s.windows.map(w => (w.desktop === s.desktop ? { ...w, hidden: true } : w)),
})

export const toggleMaximize = withCurrent((s, win) => {
  if (win.fullscreen) return setFullscreen(s, win.id, false)
  if (win.part === 'all') return place(s, win.id, win.restore)
  const { x, y, w, h, part } = win
  return fill(s, win.id, 'all', win.restore ?? { x, y, w, h, part })
})

const tallHeight = s => (areaHeight(s) + config.rowPx) * config.tallPart

export const makeTall = withCurrent((s, win) =>
  place(s, win.id, { x: 0, y: (areaHeight(s) - tallHeight(s)) / 2, w: s.w, h: tallHeight(s) }),
)

export const cascade = s => {
  const here = s.windows.filter(w => w.desktop === s.desktop)
  const last = Math.min(here.length, config.cascadeMax) - 1
  const free = areaHeight(s) - tallHeight(s)
  const step = free / Math.max(last, 1)
  const arranged = here.reduce((next, { id }, i) => {
    if (i > last) return update(next, id, { hidden: true })
    const rect = { x: i * config.cascadeShiftPx, y: free - i * step, w: s.w, h: tallHeight(s) }
    return place(next, id, { ...rect, hidden: false })
  }, s)
  return keepCurrentFirst(arranged)
}

export const moveBy = (s, id, { x, y }) => {
  const win = s.windows.find(w => w.id === id)
  return place(s, id, {
    x: clamp(win.x + x, config.keepVisiblePx - win.w, s.w - config.keepVisiblePx),
    y: clamp(win.y + y, 0, lowestTop(s)),
    restore: win.restore,
  })
}

const adapt = (s, win) => ({
  ...win,
  ...(partsOf(s)[win.part] ?? { y: Math.min(win.y, lowestTop(s)) }),
  restore: win.restore && adapt(s, win.restore),
})

export const toggleAppRow = s => {
  const next = { ...s, alwaysShowApps: !s.alwaysShowApps }
  return { ...next, windows: next.windows.map(win => adapt(next, win)) }
}

export const setFullscreen = (s, id, fullscreen) => update(s, id, { fullscreen })

export const turnPage = withCurrent((s, win, by) => update(s, win.id, { page: clamp(win.page + by, 0, win.pages - 1) }))
