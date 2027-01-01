import { Bar, BottomEdge, isBarHidden } from './bar.js'
import { config } from './config.js'
import { Desktop, openSomeApps, resize } from './mock.js'
import { act, html, start } from './store.js'
import { Desktops, Fan, Overview } from './views.js'

const views = { overview: Overview, fan: Fan, desktops: Desktops }

const App = ({ s }) => {
  const View = s.view && views[s.view.kind]
  const barHidden = isBarHidden(s)
  return html`
    <div class="phone" style=${{ '--bar': `${config.barPx}px`, '--edge': `${config.edgePx}px` }}>
      <i class="speaker"></i>
      <div class="screen">
        <${Desktop} s=${s} desktop=${s.desktop} />
        ${View && html`<div class="view"><${View} s=${s} /></div>`}
        ${!barHidden && html`<${Bar} pressed=${s.pressed} />`}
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
