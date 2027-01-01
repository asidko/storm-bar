import { lineHeight, tick } from './bar.js'
import { press } from './pointer.js'
import { save, settings } from './settings.js'
import { act, html, state } from './store.js'
import { toggleAppRow } from './windows.js'

const lineMaxPx = 44
const paddingPx = 8

const change = (name, value) => {
  if (state[name] === value) return
  act(s => save(name === 'alwaysShowApps' ? toggleAppRow(s) : { ...s, [name]: value }))
  tick()
}

const pressSetting = (event, name, value) => press(event, { priority: 1, tap: () => change(name, value) })

const Options = ({ name, options, value }) => html`
  <div class="options">
    ${Object.entries(options).map(
      ([option, text]) => html`
        <button
          key=${option}
          class=${option === value ? 'chosen' : ''}
          onPointerDown=${event => pressSetting(event, name, option)}
        >
          ${text}
        </button>
      `,
    )}
  </div>
`

const Steps = ({ name, steps, text, value }) => {
  const button = (label, path, next = value) => html`
    <button
      aria-label=${label}
      class=${next === value ? 'useless' : ''}
      onPointerDown=${event => pressSetting(event, name, next)}
    >
      <svg viewBox="0 0 24 24"><path d=${path} /></svg>
    </button>
  `
  return html`
    <div class="steps">
      ${button('less', 'M6 12 L18 12', steps.findLast(step => step < value))}
      <span>${text(value)}</span>
      ${button('more', 'M6 12 L18 12 M12 6 L12 18', steps.find(step => step > value))}
    </div>
  `
}

const Switch = ({ name, value }) => html`
  <button
    class=${value ? 'switch on' : 'switch'}
    role="switch"
    aria-checked=${value}
    onPointerDown=${event => pressSetting(event, name, !value)}
  ></button>
`

export const Popup = ({ s }) => {
  const height = lineHeight(s, settings.length, lineMaxPx, 2 * paddingPx)
  return html`
    <div class="popup" style=${{ '--line': `${height}px`, padding: paddingPx }}>
      ${settings.map(setting => {
        const Control = setting.options ? Options : setting.steps ? Steps : Switch
        return html`
          <div key=${setting.name} class="setting" data-name=${setting.name}>
            <span>${setting.label}</span>
            <${Control} ...${setting} value=${s[setting.name]} />
          </div>
        `
      })}
    </div>
  `
}
