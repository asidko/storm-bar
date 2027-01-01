import { closeView, openWindow, tick } from './bar.js'
import { config } from './config.js'
import { side } from './gestures.js'
import { Desktop, Page, Title, titlePx } from './mock.js'
import { press } from './pointer.js'
import { act, html } from './store.js'
import { areaHeight, close, columnsByApp } from './windows.js'

const gap = 16

const layOutColumn = (s, column, widthPart) => {
  const covered = config.cardOverlap
  const widest = Math.max(...column.map(win => win.w))
  const stackHeight = column.reduce((sum, win, i) => sum + win.h * (i ? 1 - covered : 1), 0)
  const scale = Math.min(config.cardMaxScale, (s.w * widthPart) / widest, (areaHeight(s) - 2 * gap) / stackHeight)
  let top = 0
  const cards = column.map((win, i) => {
    const height = win.h * scale
    const bottom = i ? top - height * covered : 0
    top = bottom + height
    return { win, scale, width: win.w * scale, height, bottom: bottom + gap }
  })
  return { app: column[0].app, width: widest * scale, cards }
}

const Card = ({ win, scale, width, height, bottom, layer, picked, onPointerDown }) => html`
  <div
    class=${picked ? 'card picked' : 'card'}
    style=${{ width, height, bottom, zIndex: layer }}
    onPointerDown=${onPointerDown}
  >
    <${Title} win=${win} />
    <div class="picture" style=${{ width: win.w, height: win.h - titlePx, transform: `scale(${scale})` }}>
      <${Page} id=${win.id} app=${win.app} page=${win.page} />
    </div>
  </div>
`

const carry = (card, win, { last }) => {
  const offset = stroke => Math.min(stroke.last.y - last.y, 0)
  const drop = () => (card.style.transform = '')
  return {
    move: stroke => (card.style.transform = `translateY(${offset(stroke)}px)`),
    lift: (stroke, liftedAt) => {
      const far = -offset(stroke) >= card.offsetHeight * config.closePart
      drop()
      if (!far && stroke.flick(liftedAt) !== 'up') return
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
  <div class="view overview" style=${{ gap, padding: `0 ${gap}px` }} onPointerDown=${pressOverview}>
    ${columnsByApp(s)
      .map(column => layOutColumn(s, column, config.cardWidth))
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

export const Fan = ({ s }) => {
  const columns = columnsByApp(s).map(column => layOutColumn(s, column, config.fanCardWidth))
  const width = Math.max(...columns.map(column => column.width))
  const step = Math.min(width + gap, (s.w - 2 * gap - width) / Math.max(columns.length - 1, 1))
  return html`
    <div class="view">
      ${columns.map(({ app, cards }, c) => {
        const distance = Math.abs(c - s.view.column)
        return html`
          <div
            key=${app}
            class=${c > s.view.column ? 'column after' : 'column'}
            style=${{ width, left: gap + c * step, zIndex: columns.length - distance }}
          >
            ${cards.map((card, r) => {
              const picked = !distance && r === s.view.row
              const layer = picked ? cards.length + 1 : cards.length - r
              return html`<${Card} key=${card.win.id} ...${card} picked=${picked} layer=${layer} />`
            })}
          </div>
        `
      })}
    </div>
  `
}

export const Desktops = ({ s }) => {
  const scale = config.desktopScale
  const height = areaHeight(s) * scale
  const room = areaHeight(s) - 2 * gap
  const step = Math.min(height + gap, (room - height) / Math.max(config.desktops - 1, 1))
  return html`
    <div class="view">
      ${Array.from({ length: config.desktops }, (_, desktop) => {
        const distance = Math.abs(desktop - s.view.row)
        const place = !distance ? 'picked' : desktop < s.view.row ? 'below' : ''
        return html`
          <div
            key=${desktop}
            class=${`card desktop-card ${place}`}
            style=${{
              width: s.w * scale,
              height,
              bottom: gap + desktop * step,
              zIndex: config.desktops - distance,
            }}
          >
            <b>${desktop + 1}</b>
            <div
              class="picture"
              style=${{ width: s.w, height: areaHeight(s), transform: `scale(${scale})` }}
            >
              <${Desktop} s=${s} desktop=${desktop} />
            </div>
          </div>
        `
      })}
    </div>
  `
}
