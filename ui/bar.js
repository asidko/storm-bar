import { config } from './config.js'
import { appPicker, desktopPicker, isSwipeUp, TapCounter } from './gestures.js'
import { press } from './pointer.js'
import { save } from './settings.js'
import { act, html, state } from './store.js'
import * as windows from './windows.js'

const vibrate = ms => state.vibration && navigator.vibrate?.(ms)
export const tick = () => vibrate(config.tickMs)
const pulse = () => vibrate(config.pulseMs)

export const closeView = s => ({ ...s, view: null })
export const showPicked = (s, kind, picked) => ({ ...s, view: { kind, picked } })
export const openWindow = id => act(s => closeView(windows.focus(s, id)))
const closeViewOrHide = s => (s.view ? closeView(s) : windows.hideCurrent(s))

export const showApps = s => {
  if (s.alwaysShowApps) return closeView(s)
  return { ...s, view: { kind: 'apps', wasOpen: Boolean(s.view) } }
}
const closeAppsIfTheyWereOpen = s => (s.view?.wasOpen ? closeView(s) : s)
const openPreviousApp = s => closeView(s.windows.length ? windows.previousApp(s) : s)
const switchAppRow = s => save(windows.toggleAppRow(closeView(s)))
export const lineHeight = (s, count, maxPx, paddingPx = 0) =>
  Math.min(maxPx, Math.floor((s.h - 3 * config.rowPx - paddingPx) / count))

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
    const picker = desktopPicker(stroke, state.desktop)
    const choose = ({ row }) => act(s => closeView(windows.switchDesktop(s, row)))
    return picker && pick('desktops', picker, choose)
  },
  multitasking: stroke => {
    if (!state.windows.length) return
    const columns = windows.columnsByApp(state)
    const sizes = columns.map(column => column.length)
    const button = windows.columnAboveButton(state)
    const picker = appPicker(stroke, { sizes, button, slides: windows.quickSlides(state) })
    const choose = ({ column, row }) => openWindow(columns[column][row].id)
    return picker && pick('apps', picker, choose)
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
export const keepBar = () => isFullscreen(state) && peek()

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
      keepBar()
      act(s => ({ ...s, pressed: null }))
    },
  })

const icons = {
  home: 'M4 10.9 Q4 10 4.7 9.4 L10.7 4.3 Q12 3.2 13.3 4.3 L19.3 9.4 Q20 10 20 10.9 L20 17.5 Q20 20 17.5 20 L6.5 20 Q4 20 4 17.5 Z M9.5 16 L14.5 16',
  multitasking:
    'M9.5 4.5 L14.5 4.5 Q16.5 4.5 16.5 6.5 L16.5 17.5 Q16.5 19.5 14.5 19.5 L9.5 19.5 Q7.5 19.5 7.5 17.5 L7.5 6.5 Q7.5 4.5 9.5 4.5 Z M3.5 8.5 L3.5 15.5 M20.5 8.5 L20.5 15.5',
  window: 'M6.5 4.5 L17.5 4.5 Q20.5 4.5 20.5 7.5 L20.5 16.5 Q20.5 19.5 17.5 19.5 L6.5 19.5 Q3.5 19.5 3.5 16.5 L3.5 7.5 Q3.5 4.5 6.5 4.5 Z M3.5 9.5 L20.5 9.5',
  back: 'M14.5 5.5 L8 12 L14.5 18.5',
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
