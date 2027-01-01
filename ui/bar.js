import { config } from './config.js'
import { Picker, TapCounter } from './gestures.js'
import { press } from './pointer.js'
import { act, html, store } from './store.js'
import * as windows from './windows.js'

export const tick = () => navigator.vibrate?.(config.tickMs)
const pulse = () => navigator.vibrate?.(config.pulseMs)

export const closeView = s => ({ ...s, view: null })
export const openWindow = id => act(s => closeView(windows.focus(s, id)))
const closingView = change => s => closeView(change(s))
const openOverview = s => (s.windows.length ? { ...s, view: { kind: 'overview', apps: windows.appsByUse(s) } } : s)
const closeViewOr = change => s => (s.view ? closeView(s) : change(s))
const turnPage = by => closeViewOr(s => windows.turnPage(s, by))
const afterWait = action => ({ later: action })

const tapActions = {
  home: [{ now: closeViewOr(windows.hideCurrent), later: windows.keepCurrentFirst }, { now: windows.showDesktop }],
  multitasking: [closeViewOr(openOverview), closingView(windows.previousApp)].map(afterWait),
  window: [windows.toggleMaximize, windows.makeTall, windows.cascade].map(closingView).map(afterWait),
  back: [turnPage(-1), turnPage(1)].map(afterWait),
}

const taps = new TapCounter(tapActions, act)

const endWaitOutsideBar = event => {
  if (!event.target.closest('.bar')) taps.endWait()
}
addEventListener('pointerdown', endWaitOutsideBar, true)

const isUp = stroke => stroke.total.y <= -config.swipeStartPx

const pick = (kind, picker, stroke, choose) => {
  const show = () => {
    tick()
    act(s => ({ ...s, view: { kind, column: picker.column, rows: [...picker.rows] } }))
  }
  picker.follow(stroke)
  show()
  return {
    move: stroke => picker.follow(stroke) && show(),
    lift: (stroke, liftedAt) => {
      picker.settle(stroke, liftedAt)
      choose(picker)
    },
    cancel: () => act(closeView),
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
      act(windows.throwTo, id, side)
    },
  }
}

const swipes = {
  home: stroke => {
    if (!isUp(stroke)) return
    const picker = new Picker([config.desktops], store.state.desktop)
    return pick('desktops', picker, stroke, ({ row }) => act(s => closeView(windows.switchDesktop(s, row))))
  },
  multitasking: stroke => {
    const columns = windows.columnsByApp(store.state)
    if (!isUp(stroke) || !columns.length) return
    const picker = new Picker(columns.map(column => column.length))
    return pick('fan', picker, stroke, ({ column, row }) => openWindow(columns[column][row].id))
  },
  window: () => {
    const win = windows.current(store.state)
    return win && dragWindow(win.id)
  },
}

const isFullscreen = s => windows.current(s)?.fullscreen

let hiding
const peek = () => {
  clearTimeout(hiding)
  hiding = setTimeout(() => act(s => ({ ...s, peeking: false })), config.peekMs)
  if (!store.state.peeking) act(s => ({ ...s, peeking: true }))
}

const pressButton = (event, name) =>
  press(event, {
    start: () => {
      tick()
      taps.press(name)
      act(s => ({ ...s, pressed: name }))
    },
    tap: () => taps.tap(),
    drag: stroke => {
      taps.endWait()
      return swipes[name]?.(stroke)
    },
    cancel: () => taps.endWait(),
    end: () => {
      if (isFullscreen(store.state)) peek()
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

export const Bar = ({ pressed }) => html`
  <nav class="bar" onPointerMove=${() => store.state.peeking && peek()}>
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
    drag: stroke => {
      if (!isUp(stroke)) return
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
