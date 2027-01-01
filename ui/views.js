import { closeView, openWindow, tick } from './bar.js'
import { config } from './config.js'
import { direction } from './gestures.js'
import { Desktop, Icon, pageTitle, Title } from './mock.js'
import { press } from './pointer.js'
import { act, html } from './store.js'
import { aboveButton, areaHeight, closeFirstOf, columnsByApp, current } from './windows.js'

const gap = 16
const linePx = 2
const pickedLinePx = 5

const buttonCenter = 1.5 / 4
const bubbleEdgePx = 12
const tileMaxPx = 40
const tileGapPx = 6
const titlePx = 32
const titlesWidth = 216

const layOutBubble = (s, columns) => {
  const { slotMinPx, slotMaxPx } = config
  const { slotsToTheRight, picked } = s.view
  const above = aboveButton(s).column
  const button = s.w * buttonCenter
  const roomLeft = button - bubbleEdgePx
  const roomRight = s.w - bubbleEdgePx - button
  const fitting = Math.floor(Math.min(roomLeft / (above + 0.5), roomRight / slotsToTheRight))
  const slot = Math.max(slotMinPx, Math.min(slotMaxPx, fitting))
  const shown = above + Math.floor(roomRight / slot + 0.5)
  const first = Math.max(0, Math.min((picked?.column ?? 0) + 2, columns.length) - shown)
  const left = Math.round(button - (above + 0.5) * slot)
  const tile = Math.min(tileMaxPx, slot - tileGapPx)
  const rows = picked ? columns[picked.column].length : 0
  return {
    left,
    slot,
    tile,
    first,
    shown,
    width: Math.min(titlesWidth, s.w - bubbleEdgePx - left),
    row: Math.min(titlePx, Math.floor((areaHeight(s) - tile - 3 * gap) / rows)),
  }
}

const pickInBubble = (s, picked) => (s.view ? { ...s, view: { ...s.view, picked } } : s)

const carry = (tile, column, { last }) => {
  const rise = stroke => Math.max(last.y - stroke.last.y, 0)
  const isFar = px => px >= config.closePx
  const lift = px => {
    tile.style.transform = `translateY(${-px}px)`
    tile.classList.toggle('closing', isFar(px))
  }
  return {
    move: stroke => lift(rise(stroke)),
    lift: (stroke, liftedAt) => {
      lift(0)
      if (!isFar(rise(stroke)) && stroke.flick(liftedAt) !== 'up') return
      tick()
      act(s => {
        const next = closeFirstOf(s, column)
        return next.windows.length ? pickInBubble(next, null) : closeView(next)
      })
    },
    cancel: () => lift(0),
  }
}

const pressIcon = (event, column, index, offersTitles) => {
  const tile = event.currentTarget.firstElementChild
  let keepsTitles = false
  press(event, {
    start: () => act(pickInBubble, { column: index, row: 0 }),
    tap: () => (offersTitles ? (keepsTitles = true) : openWindow(column[0].id)),
    drag: stroke => direction(stroke.total) === 'up' && carry(tile, column, stroke),
    end: () => keepsTitles || act(pickInBubble, null),
  })
}

const pressTitle = (event, win, picked) =>
  press(event, { start: () => act(pickInBubble, picked), tap: () => openWindow(win.id) })

export const Bubble = ({ s }) => {
  const { picked } = s.view
  const columns = columnsByApp(s)
  const { left, slot, tile, first, shown, width, row } = layOutBubble(s, columns)
  return html`
    <div class="outside" onPointerDown=${event => press(event, { tap: () => act(closeView) })}>
      <div class="bubble" style=${{ left, '--slot': `${slot}px`, '--tile': `${tile}px` }} onPointerDown=${event => press(event, {})}>
        ${picked &&
        html`
          <div class="titles" style=${{ width }}>
            ${columns[picked.column].map(
              (win, i) => html`
                <div
                  key=${win.id}
                  class=${i === picked.row ? 'picked' : ''}
                  style=${{ height: row }}
                  onPointerDown=${event => pressTitle(event, win, { ...picked, row: i })}
                >
                  <${Title} win=${win}><span class="page-title">${pageTitle(win)}</span><//>
                </div>
              `,
            )}
          </div>
        `}
        <div class="apps">
          ${columns.slice(first, first + shown).map((column, i) => {
            const [win] = column
            const index = first + i
            const offersTitles = !picked && column.length > 1 && win === current(s)
            return html`
              <div
                key=${win.app}
                class=${index === picked?.column ? 'app picked' : 'app'}
                onPointerDown=${event => pressIcon(event, column, index, offersTitles)}
              >
                <div class="tile">
                  <${Icon} app=${win.app} />
                  ${column.length > 1 && html`<b>${column.length}</b>`}
                  <svg class="cross" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg>
                </div>
              </div>
            `
          })}
        </div>
      </div>
    </div>
  `
}

const Picture = ({ w, h, width, children }) => html`
  <div class="crop">
    <div class="picture" style=${{ width: w, height: h, transform: `scale(${width / w})` }}>${children}</div>
  </div>
`

export const Desktops = ({ s }) => {
  const { desktops, desktopScale } = config
  const width = Math.ceil(s.w * desktopScale)
  const height = Math.floor(areaHeight(s) * desktopScale)
  const free = (areaHeight(s) - 2 * (gap + pickedLinePx) - height) / Math.max(desktops - 1, 1)
  const strip = Math.floor(Math.min(free, height)) - linePx
  return html`
    <div class="desktops" style=${{ gap: linePx, paddingBottom: gap }}>
      ${Array.from({ length: desktops }, (_, desktop) => {
        const picked = desktop === s.view.picked.row
        return html`
          <div
            key=${desktop}
            class=${picked ? 'card picked' : 'card'}
            style=${{ width, height: picked ? height : strip }}
          >
            <b>${desktop + 1}</b>
            <${Picture} w=${s.w} h=${areaHeight(s)} width=${width}>
              <${Desktop} s=${s} desktop=${desktop} />
            <//>
          </div>
        `
      })}
    </div>
  `
}
