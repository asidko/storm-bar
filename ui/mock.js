import { dragWindow } from './bar.js'
import { press } from './pointer.js'
import { act, html } from './store.js'
import { areaHeight, close, focus, setFullscreen } from './windows.js'

const titlePx = 26

const apps = {
  terminal: {
    icon: 'M4 7l5 5-5 5M12 17h8',
    pages: {
      '~': ['$ ls', 'Documents  Music', 'Pictures  projects', '$ cd projects'],
      '~/projects': ['$ ls', 'storm-bar', '$ cd storm-bar'],
      '~/projects/storm-bar': ['$ ls', 'CLAUDE.md', 'concept.md', 'ui', '$ _'],
    },
  },
  thunar: {
    icon: 'M3 6h6l2 3h10v10H3z',
    pages: {
      Home: ['Documents', 'Music', 'Pictures', 'projects'],
      Documents: ['Letters', 'Recipes', 'Travel'],
      Travel: ['Alps.pdf', 'Lisbon.pdf', 'Tickets.pdf'],
    },
  },
  web: {
    icon: 'M12 3a9 9 0 100 18 9 9 0 000-18M3 12h18M12 3c-5 5-5 13 0 18M12 3c5 5 5 13 0 18',
    pages: {
      'Start page': ['News', 'Weather', 'Maps'],
      News: ['Storm passes the coast', 'Old lighthouse opens again', 'Ferry is back on time'],
      Lighthouse: ['Built in 1874, the tower is open every day until sunset.', 'Plan a visit'],
    },
  },
  mousepad: {
    icon: 'M6 3h9l4 4v14H6zM9 11h7M9 15h7',
    pages: {
      'Shopping.txt': ['Milk', 'Bread', 'Apples'],
      'Ideas.txt': ['A bar for one thumb', 'Small moves', 'No waiting'],
      'Books.txt': ['The Waves', 'Dune', 'Solaris'],
    },
  },
  parole: {
    icon: 'M7 4l13 8-13 8z',
    pages: {
      'Harbor.mp4': 'M50 58h60l-10 14H60zM80 58V12l28 38H80M8 84q18-9 36 0t36 0 36 0 36 0',
      'Storm.mp4': 'M56 46a12 12 0 010-24 18 18 0 0134-6 15 15 0 0116 30zM82 50L72 62h12l-8 12M8 84q18-9 36 0t36 0 36 0 36 0',
      'Sunrise.mp4': 'M54 66a26 26 0 0152 0M80 28V12M50 40L39 29M110 40l11-11M16 66h128M36 80h88',
    },
  },
  settings: {
    icon: 'M4 7h8M18 7h2M15 4v6M4 17h2M12 17h8M9 14v6',
    pages: {
      'All settings': ['Display', 'Keyboard', 'Sound'],
      Display: ['Resolution', 'Scale', 'Night light'],
      Scale: ['100 %', '150 %', '200 %'],
    },
  },
}

const pagesOf = app => Object.entries(apps[app].pages)

const nextNumber = (windows, field) => Math.max(0, ...windows.map(win => win[field])) + 1

const openApp = (s, app) => {
  const shift = s.windows.filter(win => win.desktop === s.desktop).length % 5
  const win = {
    id: nextNumber(s.windows, 'id'),
    app,
    number: nextNumber(s.windows.filter(win => win.app === app), 'number'),
    desktop: s.desktop,
    page: 1,
    pages: pagesOf(app).length,
    x: 10 + shift * 7,
    y: 10 + shift * (titlePx + 2),
    w: s.w * 0.8,
    h: areaHeight(s) * 0.45,
  }
  return { ...s, windows: [win, ...s.windows] }
}

export const resize = (s, w, h) => {
  const next = { ...s, w, h }
  const fit = rect => ({
    x: (rect.x * w) / s.w,
    y: (rect.y * areaHeight(next)) / areaHeight(s),
    w: (rect.w * w) / s.w,
    h: (rect.h * areaHeight(next)) / areaHeight(s),
  })
  return {
    ...next,
    windows: s.windows.map(win => ({ ...win, ...fit(win), restore: win.restore && fit(win.restore) })),
  }
}

export const openSomeApps = s =>
  [['mousepad', 1], ['parole', 1], ['web', 0], ['terminal', 0], ['thunar', 0], ['terminal', 0]].reduce(
    (next, [app, desktop]) => openApp({ ...next, desktop }, app),
    s,
  )

export const pageTitle = win => pagesOf(win.app)[win.page][0]

export const Icon = ({ app }) => html`
  <span class=${`icon ${app}`}><svg viewBox="0 0 24 24"><path d=${apps[app].icon} /></svg></span>
`

export const Title = ({ win, children }) => html`
  <header>
    <${Icon} app=${win.app} />
    <span class="name">${win.app}</span>
    ${win.number > 1 && html`<span>${win.number}</span>`}
    ${children}
  </header>
`

const Arrow = ({ path, works }) => html`
  <svg class=${works ? '' : 'useless'} viewBox="0 0 24 24"><path d=${path} /></svg>
`

const Page = React.memo(({ id, app, page, fullscreen }) => {
  const pages = pagesOf(app)
  const [title, content] = pages[page]
  const toggle = event => press(event, { tap: () => act(setFullscreen, id, !fullscreen) })
  return html`
    <div class=${`page ${app}`}>
      <div class="history">
        <${Arrow} path="M15 5l-7 7 7 7" works=${page > 0} />
        <${Arrow} path="M9 5l7 7-7 7" works=${page < pages.length - 1} />
        <b class="name">${title}</b>
      </div>
      ${app === 'parole'
        ? html`
            <div class="video">
              <svg viewBox="0 0 160 90"><path d=${content} /></svg>
              <button onPointerDown=${toggle}>${fullscreen ? 'Exit fullscreen' : 'Fullscreen'}</button>
            </div>
          `
        : content.map(line => html`<p key=${line}>${line}</p>`)}
    </div>
  `
})

const Window = React.memo(({ win, active, layer }) => {
  const { id, x, y, w, h, fullscreen } = win
  const style = fullscreen ? { inset: 0, zIndex: layer } : { left: x, top: y, width: w, height: h, zIndex: layer }
  return html`
    <section
      class=${`window ${active ? 'active' : ''} ${fullscreen ? 'fullscreen' : ''}`}
      style=${style}
      onPointerDownCapture=${() => act(focus, id)}
    >
      <div class="frame" onPointerDown=${event => press(event, { drag: () => dragWindow(id) })}>
        <${Title} win=${win} />
        <button aria-label="close" onPointerDown=${event => press(event, { tap: () => act(close, id) })}>
          <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      <${Page} id=${id} app=${win.app} page=${win.page} fullscreen=${fullscreen} />
    </section>
  `
})

const Icons = React.memo(
  () => html`
    <div class="icons">
      ${Object.keys(apps).map(
        app => html`
          <div key=${app} onPointerDown=${event => press(event, { tap: () => act(openApp, app) })}>
            <${Icon} app=${app} />
            ${app}
          </div>
        `,
      )}
    </div>
  `,
)

export const Desktop = ({ s, desktop }) => {
  const shown = s.windows.filter(win => win.desktop === desktop && !win.hidden)
  return html`
    <div class=${`desktop ${shown[0]?.fullscreen ? 'covered' : ''}`}>
      <b class="wallpaper">${desktop + 1}</b>
      <${Icons} />
      ${shown
        .map((win, i) => html`<${Window} key=${win.id} win=${win} active=${!i} layer=${shown.length - i} />`)
        .sort((a, b) => a.key - b.key)}
    </div>
  `
}
