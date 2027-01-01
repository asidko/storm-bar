import { config } from './config.js'
import { Desktop } from './mock.js'
import { html } from './store.js'
import { areaHeight } from './windows.js'

const gap = 16
const linePx = 2
const pickedLinePx = 5

export const Desktops = ({ s }) => {
  const { desktops, desktopScale } = config
  const width = Math.ceil(s.w * desktopScale)
  const height = Math.floor(areaHeight(s) * desktopScale)
  const picture = { width: s.w, height: areaHeight(s), transform: `scale(${width / s.w})` }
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
            style=${{ width, height: picked ? height : strip, '--whole': `${height}px`, '--layer': picked ? desktops + 1 : desktops - desktop }}
          >
            <b>${desktop + 1}</b>
            <div class="crop">
              <div class="picture" style=${picture}><${Desktop} s=${s} desktop=${desktop} /></div>
            </div>
          </div>
        `
      })}
    </div>
  `
}
