export const html = htm.bind(React.createElement)

const root = ReactDOM.createRoot(document.querySelector('main'))
let App

export let state = {
  w: 0,
  h: 0,
  alwaysShowApps: localStorage.alwaysShowApps === 'true',
  desktop: 0,
  windows: [],
  view: null,
  pressed: null,
  peeking: false,
}

export const act = (change, ...args) => {
  state = change(state, ...args)
  ReactDOM.flushSync(() => root.render(html`<${App} s=${state} />`))
}

export const start = component => {
  App = component
  act(s => s)
}
