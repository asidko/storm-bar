import { closeView, openWindow, tick } from './bar.js'
import { config } from './config.js'
import { side } from './gestures.js'
import { Desktop, Page, Title, titlePx } from './mock.js'
import { press } from './pointer.js'
import { act, html } from './store.js'
import { areaHeight, close, columnsByApp } from './windows.js'

const gap = 16
const linePx = 2
const pickedLinePx = 5
const cardTitlePx = 26 + linePx

const layOutColumn = (s, column, maxWidth) => {
  const { cardMaxScale, cardMinPx, cardOverlap } = config
  const scale = Math.min(cardMaxScale, maxWidth / Math.max(...column.map(win => win.w)))
  const fullHeight = win => cardTitlePx + (win.h - titlePx) * scale
  const stackHeight = column.reduce((sum, win, i) => sum + fullHeight(win) * (i ? 1 - cardOverlap : 1), 0)
  const squeeze = Math.min(1, (areaHeight(s) - 2 * gap) / stackHeight)
  let top = 0
  const cards = column.map((win, i) => {
    const height = Math.floor(fullHeight(win) * squeeze)
    const bottom = i ? top - Math.round(height * cardOverlap) : 0
    top = bottom + height
    return { win, width: Math.ceil(Math.max(win.w * scale, cardMinPx)), height, bottom: bottom + gap }
  })
  return { app: column[0].app, width: Math.max(...cards.map(card => card.width)), cards }
}

const Picture = ({ w, h, width, children }) => html`
  <div class="crop">
    <div class="picture" style=${{ width: w, height: h, transform: `scale(${width / w})` }}>${children}</div>
  </div>
`

const Card = ({ win, width, height, bottom, layer, look = '', onPointerDown }) => html`
  <div class=${`card ${look}`} style=${{ width, height, bottom, zIndex: layer }} onPointerDown=${onPointerDown}>
    <${Title} win=${win} />
    <${Picture} w=${win.w} h=${win.h - titlePx} width=${width}>
      <${Page} id=${win.id} app=${win.app} page=${win.page} />
    <//>
  </div>
`

const carry = (card, win, { last }) => {
  const offset = stroke => Math.min(stroke.last.y - last.y, 0)
  const isFar = stroke => -offset(stroke) >= card.offsetHeight * config.closePart
  const put = (y, closing) => {
    card.style.transform = `translateY(${y}px)`
    card.classList.toggle('closing', closing)
  }
  const drop = () => put(0, false)
  return {
    move: stroke => put(offset(stroke), isFar(stroke)),
    lift: (stroke, liftedAt) => {
      const closing = isFar(stroke) || stroke.flick(liftedAt) === 'up'
      drop()
      if (!closing) return
      tick()
      act(s => {
        const next = close(s, win.id)
        return next.windows.length ? next : closeView(next)
      })
    },
    cancel: drop,
  }
}

const scrollByMouse = ({ pointerType, currentTarget }) => {
  const row = currentTarget.closest('.overview')
  return pointerType === 'mouse' && { move: stroke => (row.scrollLeft -= stroke.delta.x) }
}

const pressCard = (event, win) => {
  const card = event.currentTarget
  const scroll = scrollByMouse(event)
  press(event, {
    tap: () => openWindow(win.id),
    drag: stroke => (side(stroke.total) === 'up' ? carry(card, win, stroke) : scroll),
  })
}

const pressOverview = event => {
  const scroll = scrollByMouse(event)
  press(event, { tap: () => act(closeView), drag: () => scroll })
}

export const Overview = ({ s }) => html`
  <div class="overview" style=${{ gap, padding: `0 ${gap}px` }} onPointerDown=${pressOverview}>
    ${columnsByApp(s, s.view.apps)
      .map(column => layOutColumn(s, column, s.w * config.cardWidth))
      .map(
        ({ app, width, cards }) => html`
          <div key=${app} class="column" style=${{ width }}>
            ${cards.map(
              (card, i) => html`
                <${Card}
                  key=${card.win.id}
                  ...${card}
                  layer=${cards.length - i}
                  onPointerDown=${event => pressCard(event, card.win)}
                />
              `,
            )}
          </div>
        `,
      )}
  </div>
`

const layOutFan = (s, windowsByApp) => {
  const { fanCardWidth, cardMinPx, stripMinPx, stripMaxPx } = config
  const room = s.w - 2 * (gap + pickedLinePx)
  const others = windowsByApp.length - 1
  const maxWidth = Math.max(cardMinPx, Math.min(s.w * fanCardWidth, room - others * stripMinPx))
  const columns = windowsByApp.map(column => layOutColumn(s, column, maxWidth))
  const width = Math.max(...columns.map(column => column.width))
  const free = (room - width) / Math.max(others, 1)
  const folded = free < cardMinPx
  return { columns, width, folded, strip: Math.floor(Math.min(free, folded ? stripMaxPx : width)) - linePx }
}

export const Fan = ({ s }) => {
  const { column: pickedColumn, rows } = s.view
  const { columns, width, folded, strip } = layOutFan(s, columnsByApp(s))
  return html`
    <div class="fan" style=${{ gap: linePx }}>
      ${columns.map(({ app, cards }, c) => {
        const open = c === pickedColumn
        return html`
          <div
            key=${app}
            class=${`column ${open ? 'open' : folded ? 'folded' : ''}`}
            style=${{ width: open ? width : strip }}
          >
            ${cards.map((card, r) => {
              const distance = Math.abs(r - rows[c])
              const look = r < rows[c] ? 'below' : r > rows[c] ? 'above' : open ? 'picked' : ''
              return html`
                <${Card}
                  key=${card.win.id}
                  ...${card}
                  width=${width}
                  look=${look}
                  layer=${cards.length - distance}
                />
              `
            })}
          </div>
        `
      })}
    </div>
  `
}

export const Desktops = ({ s }) => {
  const { desktops, desktopScale } = config
  const width = Math.ceil(s.w * desktopScale)
  const height = Math.floor(areaHeight(s) * desktopScale)
  const free = (areaHeight(s) - 2 * (gap + pickedLinePx) - height) / Math.max(desktops - 1, 1)
  const strip = Math.floor(Math.min(free, height)) - linePx
  return html`
    <div class="desktops" style=${{ gap: linePx, paddingBottom: gap }}>
      ${Array.from({ length: desktops }, (_, desktop) => {
        const picked = desktop === s.view.rows[0]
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
