import { load } from './settings.js'

export const html = htm.bind(React.createElement)

const root = ReactDOM.createRoot(document.querySelector('main'))
let App

export let state = {
  ...load(),
  w: 0,
  h: 0,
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
