export const settings = [
  {
    name: 'style',
    label: 'Style',
    initial: 'transparent',
    options: { transparent: 'Transparent', light: 'Light', dark: 'Dark' },
  },
  { name: 'screen', label: 'Screen', initial: 'normal', options: { normal: 'Normal', eink: 'E-ink' } },
  { name: 'alwaysShowApps', label: 'Always show apps', initial: false },
  { name: 'vibration', label: 'Vibration', initial: true },
  { name: 'coverPanel', label: 'Cover the bottom panel', initial: false },
  {
    name: 'size',
    label: 'Size',
    initial: 0,
    steps: [0, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4],
    text: size => (size ? `${size}x` : 'Auto'),
  },
  {
    name: 'bottomMargin',
    label: 'Bottom margin',
    initial: 0,
    steps: [0, 8, 16, 24, 32, 40, 48],
    text: px => `${px} px`,
  },
]

const names = settings.map(({ name }) => name)
const defaults = Object.fromEntries(settings.map(({ name, initial }) => [name, initial]))

export const load = () => ({ ...defaults, ...JSON.parse(localStorage.settings ?? '{}') })

export const save = s => {
  localStorage.settings = JSON.stringify(s, names)
  return s
}
