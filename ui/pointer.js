import { config } from './config.js'
import { Stroke } from './gestures.js'

const pointOf = event => ({ x: event.clientX, y: event.clientY, t: event.timeStamp })

let active = null

export function press(down, { priority = 0, start, tap, drag, cancel, end }) {
  const otherFinger = active && active.pointerId !== down.pointerId
  if (down.button || (otherFinger && active.priority >= priority)) return
  active?.stop()
  down.stopPropagation()
  down.currentTarget.setPointerCapture(down.pointerId)
  const stroke = new Stroke(pointOf(down))
  const listening = new AbortController()
  let dragging

  const listen = (type, handle) =>
    addEventListener(type, event => event.pointerId === down.pointerId && handle(event), { signal: listening.signal })
  const move = event => {
    stroke.add(pointOf(event))
    if (dragging) dragging.move?.(stroke)
    else if (stroke.reach >= config.swipeStartPx) dragging = drag?.(stroke)
  }

  const release = () => {
    active = null
    listening.abort()
  }
  const stop = () => {
    release()
    dragging?.cancel?.()
    cancel?.()
    end?.()
  }

  active = { pointerId: down.pointerId, priority, stop }
  start?.()
  listen('pointermove', move)
  listen('pointerup', event => {
    if (event.clientX !== stroke.last.x || event.clientY !== stroke.last.y) move(event)
    release()
    if (dragging) dragging.lift?.(stroke, event.timeStamp)
    else if (stroke.reach < config.swipeStartPx) tap?.()
    end?.()
  })
  listen('pointercancel', stop)
}
