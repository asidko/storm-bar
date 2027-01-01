import { AppRow } from './apps.js'
import { Bar, BottomEdge, isBarHidden } from './bar.js'
import { config } from './config.js'
import { Desktops } from './desktops.js'
import { Desktop, openSomeApps, resize } from './mock.js'
import { act, html, start } from './store.js'
import { areaHeight } from './windows.js'

const App = ({ s }) => {
  const barHidden = isBarHidden(s)
  const sizes = { '--row': `${config.rowPx}px`, '--bar': `${s.h - areaHeight(s)}px`, '--edge': `${config.edgePx}px` }
  return html`
    <div class="phone" style=${sizes}>
      <i class="speaker"></i>
      <div class="screen">
        <${Desktop} s=${s} desktop=${s.desktop} />
        ${s.view?.kind === 'desktops' && html`<${Desktops} s=${s} />`}
        ${!barHidden && html`<${Bar} pressed=${s.pressed}><${AppRow} s=${s} /><//>`}
      </div>
      ${barHidden && html`<${BottomEdge} />`}
    </div>
  `
}

start(App)
const screen = document.querySelector('.screen')
const fitScreen = () => act(resize, screen.clientWidth, screen.clientHeight)
fitScreen()
act(openSomeApps)
new ResizeObserver(fitScreen).observe(screen)
document.addEventListener('contextmenu', event => event.preventDefault())
