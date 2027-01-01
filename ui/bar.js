import { config } from './config.js'
import { isOpeningSwipe, isQuickSlide, isSwipeUp, Picker, slideDirection, startsPicking, TapCounter } from './gestures.js'
import { press } from './pointer.js'
import { act, html, state } from './store.js'
import * as windows from './windows.js'

export const tick = () => navigator.vibrate?.(config.tickMs)
const pulse = () => navigator.vibrate?.(config.pulseMs)

export const closeView = s => ({ ...s, view: null })
export const showPicked = (s, kind, picked) => ({ ...s, view: { kind, picked } })
export const openWindow = id => act(s => closeView(windows.focus(s, id)))
const closeViewOrHide = s => (s.view ? closeView(s) : windows.hideCurrent(s))

export const showApps = s => {
  if (s.alwaysShowApps || !s.windows.length) return closeView(s)
  return { ...s, view: { kind: 'apps', wasOpen: Boolean(s.view) } }
}
const closeAppsIfTheyWereOpen = s => (s.view?.wasOpen ? closeView(s) : s)
const openPreviousApp = s => (s.windows.length ? closeView(windows.previousApp(s)) : s)
const switchAppRow = s => {
  const next = windows.toggleAppRow(closeView(s))
  localStorage.alwaysShowApps = next.alwaysShowApps
  return next
}

const turnPage = by => s => windows.turnPage(s, by)
const afterWait = action => ({ now: closeView, later: action })

const tapActions = {
  home: [{ now: closeViewOrHide, later: windows.keepCurrentFirst }, { now: windows.showDesktop }],
  multitasking: [{ now: closeAppsIfTheyWereOpen }, { later: openPreviousApp }, { now: switchAppRow }],
  window: [windows.toggleMaximize, windows.makeTall, windows.cascade].map(afterWait),
  back: [turnPage(-1), turnPage(1)].map(afterWait),
}

const taps = new TapCounter(tapActions, act)

const endWaitBesideButtons = event => {
  if (!state.pressed && !event.target.closest('.bar > button')) taps.endWait()
}
addEventListener('pointerdown', endWaitBesideButtons, true)

const pick = (kind, picker, choose) => {
  const show = () => {
    tick()
    const { column, row } = picker
    act(showPicked, kind, { column, row })
  }
  show()
  return {
    move: stroke => picker.follow(stroke) && show(),
    lift: (stroke, liftedAt) => {
      picker.settle(stroke, liftedAt)
      choose(picker)
    },
  }
}

export const dragWindow = id => {
  pulse()
  act(closeView)
  return {
    move: stroke => act(windows.moveBy, id, stroke.delta),
    lift: (stroke, liftedAt) => {
      const side = stroke.flick(liftedAt)
      if (!side) return
      tick()
      act(windows.fill, id, side)
    },
  }
}

const swipes = {
  home: stroke => {
    if (!isSwipeUp(stroke)) return
    const start = { column: 0, row: state.desktop }
    const opens = stroke => isOpeningSwipe(stroke) && start
    const picker = new Picker(stroke, { sizes: [config.desktops], start, opens })
    return pick('desktops', picker, ({ row }) => act(s => closeView(windows.switchDesktop(s, row))))
  },
  multitasking: stroke => {
    if (!state.windows.length || !startsPicking(stroke)) return
    const columns = windows.columnsByApp(state)
    const slides = windows.quickSlides(state)
    const slideOf = ({ total }) => slides[slideDirection(total)]
    const picker = new Picker(stroke, {
      sizes: columns.map(column => column.length),
      start: slideOf(stroke) ?? { column: windows.columnAboveButton(state), row: 0 },
      opens: stroke => isQuickSlide(stroke) && slideOf(stroke),
      rowsAfterMs: config.slideMs,
    })
    return pick('apps', picker, ({ column, row }) => openWindow(columns[column][row].id))
  },
  window: () => {
    const win = windows.current(state)
    return win && dragWindow(win.id)
  },
}

const isFullscreen = s => windows.current(s)?.fullscreen

let hideTimer
const peek = () => {
  clearTimeout(hideTimer)
  hideTimer = setTimeout(() => act(s => ({ ...s, peeking: false })), config.peekMs)
  if (!state.peeking) act(s => ({ ...s, peeking: true }))
}

const pressButton = (event, name) =>
  press(event, {
    priority: 2,
    start: () => {
      tick()
      taps.press(name)
      act(s => ({ ...(name === 'multitasking' ? showApps(s) : s), pressed: name }))
    },
    tap: () => (name === 'back' && state.view ? act(closeView) : taps.tap()),
    drag: stroke => {
      taps.endWait()
      return swipes[name]?.(stroke)
    },
    cancel: () => {
      taps.endWait()
      act(closeView)
    },
    end: () => {
      if (isFullscreen(state)) peek()
      act(s => ({ ...s, pressed: null }))
    },
  })

const icons = {
  home: 'M4 11.5 12 4l8 7.5V20H4z',
  multitasking: 'M8 5h8v14H8zM4 8v8M20 8v8',
  window: 'M4 5h16v14H4zM4 9.5h16',
  back: 'M15 5l-7 7 7 7',
}

export const isBarHidden = s => isFullscreen(s) && !s.view && !s.pressed && !s.peeking

export const Bar = ({ pressed, children }) => html`
  <nav class="bar" onPointerMove=${() => state.peeking && peek()}>
    ${children}
    ${Object.entries(icons).map(
      ([name, icon]) => html`
        <button
          key=${name}
          class=${pressed === name ? 'pressed' : ''}
          aria-label=${name}
          onPointerDown=${event => pressButton(event, name)}
        >
          <svg viewBox="0 0 24 24"><path d=${icon} /></svg>
        </button>
      `,
    )}
  </nav>
`

const swipeEdge = event =>
  press(event, {
    priority: 2,
    drag: stroke => {
      if (!isSwipeUp(stroke)) return
      peek()
      return { lift: peek }
    },
  })

const pushEdge = event => {
  const pushed = event.clientY > event.currentTarget.getBoundingClientRect().top + config.edgePx - 2
  if (event.pointerType === 'mouse' && pushed) peek()
}

export const BottomEdge = () => html`
  <div class="bottom-edge" onPointerDown=${swipeEdge} onPointerMove=${pushEdge}></div>
`
