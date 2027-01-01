import { closeView, keepBar, lineHeight, openWindow, showApps, showPicked, tick } from './bar.js'
import { config } from './config.js'
import { direction } from './gestures.js'
import { Icon, pageTitle, Title } from './mock.js'
import { press } from './pointer.js'
import { Popup } from './popup.js'
import { act, html } from './store.js'
import { closeApp, columnAboveButton, columnsByApp, current } from './windows.js'

const titleMaxPx = 32
const rowEndPx = 8

const gear =
  'M10.2 5.3 L10.4 2.9 L13.6 2.9 L13.8 5.3 L15.4 6 L17.3 4.5 L19.5 6.7 L18 8.6 L18.7 10.2 L21.1 10.4 L21.1 13.6 L18.7 13.8 L18 15.4 L19.5 17.3 L17.3 19.5 L15.4 18 L13.8 18.7 L13.6 21.1 L10.4 21.1 L10.2 18.7 L8.6 18 L6.7 19.5 L4.5 17.3 L6 15.4 L5.3 13.8 L2.9 13.6 L2.9 10.4 L5.3 10.2 L6 8.6 L4.5 6.7 L6.7 4.5 L8.6 6 Z M15 12 Q15 13.2 14.1 14.1 Q13.2 15 12 15 Q10.8 15 9.9 14.1 Q9 13.2 9 12 Q9 10.8 9.9 9.9 Q10.8 9 12 9 Q13.2 9 14.1 9.9 Q15 10.8 15 12 Z'

const unpick = s => (s.view && s.windows.length ? showApps(s) : closeView(s))
const switchSettings = s => (s.view?.settings ? showApps(s) : { ...s, view: { kind: 'apps', settings: true } })

const carry = (tile, app) => {
  const rise = ({ origin, last }) => Math.max(origin.y - config.swipeStartPx - last.y, 0)
  const isFar = px => px >= config.closePx
  const raise = px => {
    tile.style.transform = px ? `translateY(${-px}px)` : ''
    tile.classList.toggle('closing', isFar(px))
  }
  return {
    move: stroke => raise(rise(stroke)),
    lift: stroke => {
      raise(0)
      if (!isFar(rise(stroke))) return
      tick()
      act(s => unpick(closeApp(s, app)))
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
    drag: stroke => direction(stroke.total) === 'up' && carry(tile, win.app),
    end: () => {
      if (!keepsTitles) act(unpick)
    },
  })
}

const pressTitle = (event, win, picked) =>
  press(event, { priority: 1, start: () => act(showPicked, 'apps', picked), tap: () => openWindow(win.id) })

const Titles = ({ s, column, picked }) => {
  const height = lineHeight(s, column.length, titleMaxPx)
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

const placeOf = (s, index, above, apps) => {
  const buttonPx = s.w / 4
  if (index < above) return { left: 0, width: buttonPx }
  const cells = apps + 1 - above
  const width = cells > 3 ? (2.5 * buttonPx - rowEndPx) / (cells - 0.5) : buttonPx
  return { left: 1.5 * buttonPx + (index - above - 0.5) * width, width }
}

const Gear = ({ picked, place }) => html`
  <button
    class=${picked ? 'gear picked' : 'gear'}
    aria-label="settings"
    style=${place}
    onPointerDown=${event => press(event, { priority: 1, start: keepBar, tap: () => act(switchSettings) })}
  >
    <div class="tile"><svg viewBox="0 0 24 24"><path d=${gear} /></svg></div>
  </button>
`

export const AppRow = ({ s }) => {
  const isOpen = s.view?.kind === 'apps'
  if (!isOpen && !s.alwaysShowApps) return null
  const picked = isOpen && s.view.picked
  const columns = columnsByApp(s)
  const above = columnAboveButton(s)
  return html`
    ${isOpen && html`<div class="outside" onPointerDown=${event => press(event, { tap: () => act(closeView) })}></div>`}
    ${picked && html`<${Titles} s=${s} column=${columns[picked.column]} picked=${picked} />`}
    ${isOpen && s.view.settings && html`<${Popup} s=${s} />`}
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
      <${Gear} picked=${s.view?.settings} place=${placeOf(s, Math.max(columns.length, above + 2), above, columns.length)} />
    </div>
  `
}
