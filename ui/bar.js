import { config } from './config.js'
import { isOpeningSwipe, isQuickSlide, Picker, startsPicking, TapCounter } from './gestures.js'
import { press } from './pointer.js'
import { act, html, state } from './store.js'
import * as windows from './windows.js'

export const tick = () => navigator.vibrate?.(config.tickMs)
const pulse = () => navigator.vibrate?.(config.pulseMs)

export const closeView = s => ({ ...s, view: null })
export const openWindow = id => act(s => closeView(windows.focus(s, id)))
const closeViewOr = change => s => (s.view ? closeView(s) : change(s))

const showBubble = s => {
  if (!s.windows.length) return s
  const { slotsToTheRight = windows.columnsByApp(s).length - windows.aboveButton(s).column - 0.5 } = s.view ?? {}
  return { ...s, view: { kind: 'bubble', slotsToTheRight, wasOpen: Boolean(s.view) } }
}
const closeBubbleIfItWasOpen = s => (s.view?.wasOpen ? closeView(s) : s)
const openPreviousApp = s => (s.view ? closeView(windows.previousApp(s)) : s)

const turnPage = by => s => windows.turnPage(s, by)
const afterWait = action => ({ now: closeView, later: action })

const tapActions = {
  home: [{ now: closeViewOr(windows.hideCurrent), later: windows.keepCurrentFirst }, { now: windows.showDesktop }],
  multitasking: [{ now: closeBubbleIfItWasOpen }, { now: openPreviousApp }],
  window: [windows.toggleMaximize, windows.makeTall, windows.cascade].map(afterWait),
  back: [turnPage(-1), turnPage(1)].map(afterWait),
}

const taps = new TapCounter(tapActions, act)

const endWaitOutsideBar = event => {
  if (!event.target.closest('.bar')) taps.endWait()
}
addEventListener('pointerdown', endWaitOutsideBar, true)

const isSwipeUp = stroke => stroke.total.y <= -config.swipeStartPx

const pick = (kind, picker, choose) => {
  const show = () => {
    tick()
    const { column, row } = picker
    act(s => ({ ...s, view: { ...s.view, kind, picked: { column, row } } }))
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
      act(windows.throwTo, id, side)
    },
  }
}

const swipes = {
  home: stroke => {
    if (!isSwipeUp(stroke)) return
    const picker = new Picker(stroke, { sizes: [config.desktops], row: state.desktop, isOpening: isOpeningSwipe })
    return pick('desktops', picker, ({ row }) => act(s => closeView(windows.switchDesktop(s, row))))
  },
  multitasking: stroke => {
    if (!state.view || !startsPicking(stroke)) return
    const columns = windows.columnsByApp(state)
    const sizes = columns.map(column => column.length)
    const picker = new Picker(stroke, { sizes, ...windows.aboveButton(state), isOpening: isQuickSlide })
    return pick('bubble', picker, ({ column, row }) => openWindow(columns[column][row].id))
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
    onBar: true,
    start: () => {
      tick()
      taps.press(name)
      act(s => ({ ...(name === 'multitasking' ? showBubble(s) : s), pressed: name }))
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

const lookOf = (name, { pressed, view }) => {
  if (name === 'multitasking' && view?.kind === 'bubble') return 'pressed has-bubble'
  return pressed === name ? 'pressed' : ''
}

export const Bar = ({ s }) => html`
  <nav class="bar" onPointerMove=${() => state.peeking && peek()}>
    ${Object.entries(icons).map(
      ([name, icon]) => html`
        <button
          key=${name}
          class=${lookOf(name, s)}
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
    onBar: true,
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
