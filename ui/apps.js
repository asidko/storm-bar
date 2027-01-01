import { closeView, openWindow, showApps, showPicked, tick } from './bar.js'
import { config } from './config.js'
import { direction } from './gestures.js'
import { Icon, pageTitle, Title } from './mock.js'
import { press } from './pointer.js'
import { act, html } from './store.js'
import { closeFirstOf, columnAboveButton, columnsByApp, current } from './windows.js'

const titleMaxPx = 32

const unpick = s => (s.view ? showApps(s) : s)

const carry = (tile, app, { last: start }) => {
  const rise = ({ last }) => Math.max(start.y - last.y, 0)
  const isFar = px => px >= config.closePx
  const raise = px => {
    tile.style.transform = px ? `translateY(${-px}px)` : ''
    tile.classList.toggle('closing', isFar(px))
  }
  return {
    move: stroke => raise(rise(stroke)),
    lift: (stroke, liftedAt) => {
      raise(0)
      if (!isFar(rise(stroke)) && stroke.flick(liftedAt) !== 'up') return
      tick()
      act(s => unpick(closeFirstOf(s, app)))
    },
    cancel: () => raise(0),
  }
}

const pressIcon = (event, s, column, index) => {
  const [win] = column
  const tile = event.currentTarget.firstElementChild
  const offersTitles = !s.view?.picked && column.length > 1 && win === current(s)
  let keepsTitles = false
  press(event, {
    priority: 1,
    start: () => act(showPicked, 'apps', { column: index, row: 0 }),
    tap: () => {
      keepsTitles = offersTitles
      if (!offersTitles) openWindow(win.id)
    },
    drag: stroke => direction(stroke.total) === 'up' && carry(tile, win.app, stroke),
    end: () => {
      if (!keepsTitles) act(unpick)
    },
  })
}

const pressTitle = (event, win, picked) =>
  press(event, { priority: 1, start: () => act(showPicked, 'apps', picked), tap: () => openWindow(win.id) })

const Titles = ({ s, column, picked }) => {
  const height = Math.min(titleMaxPx, Math.floor((s.h - 3 * config.rowPx) / column.length))
  return html`
    <div class="titles">
      ${column.map(
        (win, row) => html`
          <button
            key=${win.id}
            class=${row === picked.row ? 'picked' : ''}
            style=${{ height }}
            onPointerDown=${event => pressTitle(event, win, { ...picked, row })}
          >
            <${Title} win=${win}><span class="name page-title">${pageTitle(win)}</span><//>
          </button>
        `,
      )}
    </div>
  `
}

const placeOf = (s, index, above, count) => {
  const buttonPx = s.w / 4
  if (index < above) return { left: 0, width: buttonPx }
  const width = Math.min(buttonPx, (2.5 * buttonPx) / (count - above - 0.5))
  return { left: 1.5 * buttonPx + (index - above - 0.5) * width, width }
}

export const AppRow = ({ s }) => {
  const isOpen = s.view?.kind === 'apps'
  if (!isOpen && !s.alwaysShowApps) return null
  const picked = isOpen && s.view.picked
  const columns = columnsByApp(s)
  const above = columnAboveButton(s)
  return html`
    ${isOpen && html`<div class="outside" onPointerDown=${event => press(event, { tap: () => act(closeView) })}></div>`}
    ${picked && html`<${Titles} s=${s} column=${columns[picked.column]} picked=${picked} />`}
    <div class="apps">
      ${columns.map((column, i) => {
        const [win] = column
        return html`
          <button
            key=${win.app}
            class=${i === picked?.column ? 'app picked' : 'app'}
            style=${placeOf(s, i, above, columns.length)}
            onPointerDown=${event => pressIcon(event, s, column, i)}
          >
            <div class="tile">
              <${Icon} app=${win.app} />
              ${column.length > 1 && html`<b>${column.length}</b>`}
              <svg class="cross" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </div>
          </button>
        `
      })}
    </div>
  `
}
