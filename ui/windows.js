import { config } from './config.js'

const clamp = (value, min, max) => Math.min(Math.max(value, min), max)

export const areaHeight = s => s.h - config.barPx
export const current = s => s.windows.find(w => w.desktop === s.desktop && !w.hidden)
export const appsByUse = s => [...new Set(s.windows.map(w => w.app))]
export const columnsByApp = (s, apps = appsByUse(s)) =>
  apps.map(app => s.windows.filter(w => w.app === app)).filter(column => column.length)

const rectOf = ({ x, y, w, h }) => ({ x, y, w, h })
const fullArea = s => ({ x: 0, y: 0, w: s.w, h: areaHeight(s) })
const update = (s, id, fields) => ({ ...s, windows: s.windows.map(w => (w.id === id ? { ...w, ...fields } : w)) })
const place = (s, id, rect) => update(s, id, { ...rect, maximized: false, fullscreen: false })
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

export const previousApp = s => {
  const now = current(s)
  const next = now ? s.windows.find(w => w.app !== now.app) || s.windows[1] : s.windows[0]
  return next ? focus(s, next.id) : s
}

export const close = (s, id) => keepCurrentFirst({ ...s, windows: s.windows.filter(w => w.id !== id) })

export const switchDesktop = (s, desktop) => keepCurrentFirst({ ...s, desktop })

export const hideCurrent = withCurrent((s, win) => update(s, win.id, { hidden: true }))

export const showDesktop = s => ({
  ...s,
  windows: s.windows.map(w => (w.desktop === s.desktop ? { ...w, hidden: true } : w)),
})

export const toggleMaximize = withCurrent((s, win) => {
  if (win.fullscreen) return setFullscreen(s, win.id, false)
  if (win.maximized) return place(s, win.id, win.restore)
  const area = fullArea(s)
  const restore = win.w === area.w && win.h === area.h ? win.restore : rectOf(win)
  return update(s, win.id, { ...area, restore, maximized: true })
})

const tallHeight = s => s.h * config.tallPart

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
    y: clamp(win.y + y, 0, areaHeight(s) - config.keepVisiblePx),
  })
}

export const throwTo = (s, id, side) => {
  const { w, h } = fullArea(s)
  const halves = {
    up: { x: 0, y: 0, w, h: h / 2 },
    down: { x: 0, y: h / 2, w, h: h / 2 },
    left: { x: 0, y: 0, w: w / 2, h },
    right: { x: w / 2, y: 0, w: w / 2, h },
  }
  return place(s, id, halves[side])
}

export const setFullscreen = (s, id, fullscreen) => update(s, id, { fullscreen })

export const turnPage = withCurrent((s, win, by) => update(s, win.id, { page: clamp(win.page + by, 0, win.pages - 1) }))
