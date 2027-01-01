const onEveryPage = () => {
  const timers = new Map()
  let now = 0
  let lastId = 0
  const nextTimer = to =>
    [...timers.entries()].filter(([, timer]) => timer.at <= to).sort(([, a], [, b]) => a.at - b.at)[0]

  window.setTimeout = (run, ms = 0) => {
    timers.set(++lastId, { run, at: now + ms })
    return lastId
  }
  window.clearTimeout = id => timers.delete(id)

  window.buzz = []
  navigator.vibrate = ms => buzz.push(ms)
  window.seenViews = [null]
  window.times = { down: 0, up: 0, view: 0, window: 0, barHidden: 0 }
  const seen = { window: '', bar: true }
  const look = () => {
    const view = document.querySelector('.desktops') ? 'desktops' : document.querySelector('.outside') ? 'apps' : null
    if (view !== seenViews.at(-1)) {
      seenViews.push(view)
      times.view = now
    }
    const active = document.querySelector('.screen > .desktop > .window.active')
    const shown = active ? active.style.cssText + active.querySelector('.history b').textContent : ''
    if (shown !== seen.window) times.window = now
    const bar = Boolean(document.querySelector('.bar'))
    if (seen.bar && !bar) times.barHidden = now
    Object.assign(seen, { window: shown, bar })
  }
  new MutationObserver(look).observe(document, {
    childList: true,
    subtree: true,
    attributes: true,
    characterData: true,
  })

  window.passTime = to => {
    for (let next; (next = nextTimer(to)); ) {
      const [id, { run, at }] = next
      timers.delete(id)
      now = Math.max(now, at)
      run()
      look()
    }
    now = Math.max(now, to)
  }
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
    const keepTime = event => {
      if (event.timeStamp < now) event.stopImmediatePropagation()
      else passTime(event.timeStamp)
    }
    addEventListener(type, keepTime, true)
  }
  addEventListener('pointerdown', () => (times.down = now), true)
  addEventListener('pointerup', () => (times.up = now), true)
}

const ease = a => 10 * a ** 3 - 15 * a ** 4 + 6 * a ** 5
const radians = degrees => (degrees * Math.PI) / 180

class Hand {
  constructor(devtools, page, mode) {
    this.devtools = devtools
    this.page = page
    this.mode = mode
    this.seconds = Date.now() / 1000 + 3600
    this.at = { x: 0, y: 0 }
    this.fingersAt = new Map()
  }

  pass(ms) {
    this.seconds += ms / 1000
  }

  async wait(ms = 330) {
    this.pass(ms)
    await this.page.evaluate(to => passTime(to - performance.timeOrigin), this.seconds * 1000)
  }

  mouse(type, buttons) {
    const button = type === 'mouseMoved' && !buttons ? 'none' : 'left'
    const clickCount = type === 'mouseMoved' ? 0 : 1
    const event = { type, ...this.at, button, buttons, clickCount, timestamp: this.seconds }
    return this.devtools.send('Input.dispatchMouseEvent', event)
  }

  touch(type, id = 0) {
    const touchPoints = [{ id, ...this.fingersAt.get(id) }]
    return this.devtools.send('Input.dispatchTouchEvent', { type, touchPoints, timestamp: this.seconds })
  }

  async down(x, y, ms = 400) {
    this.pass(ms)
    this.at = { x, y }
    this.fingersAt.set(0, this.at)
    if (this.mode === 'touch') await this.touch('touchStart')
    else await Promise.all([this.mouse('mouseMoved', 0), this.mouse('mousePressed', 1)])
  }

  async by(dx, dy, ms = 16) {
    this.pass(ms)
    this.at = { x: this.at.x + dx, y: this.at.y + dy }
    this.fingersAt.set(0, this.at)
    if (this.mode === 'touch') await this.touch('touchMove')
    else await this.mouse('mouseMoved', 1)
  }

  async up(ms = 120) {
    this.pass(ms)
    if (this.mode === 'touch') await this.touch('touchEnd')
    else await this.mouse('mouseReleased', 0)
  }

  async cancel() {
    this.pass(16)
    const event = { type: 'touchCancel', touchPoints: [], timestamp: this.seconds }
    await this.devtools.send('Input.dispatchTouchEvent', event)
  }

  async hover(x, y) {
    this.pass(16)
    this.at = { x, y }
    await this.mouse('mouseMoved', 0)
  }

  async tap(x, y, times = 1, after = 400) {
    const sent = []
    for (let i = 0; i < times; i++) sent.push(this.down(x, y, i ? 90 : after), this.up(60))
    await Promise.all(sent)
  }

  async slide(dx, dy, ms, steps = Math.max(1, Math.round(ms / 16))) {
    for (let i = 0; i < steps; i++) await this.by(dx / steps, dy / steps, ms / steps)
  }

  async curve(dx, dy, ms, until = 1, steps = Math.max(2, Math.round((ms * until) / 16)), hidden = 0) {
    let last = 0
    let waited = 0
    for (let i = 1; i <= steps; i++) {
      const now = ease((i / steps) * until)
      waited += (ms * until) / steps
      if (Math.hypot(dx, dy) * now < hidden && i < steps) continue
      await this.by(dx * (now - last), dy * (now - last), waited)
      last = now
      waited = 0
    }
  }

  async arc(px, from, to, ms, until = 1, hz = 60) {
    const fine = [[0, 0]]
    for (let i = 1; i <= 200; i++) {
      const part = ease((i / 200) * until)
      const length = px * (part - ease(((i - 1) / 200) * until))
      const angle = radians(from + (to - from) * part)
      const [x, y] = fine.at(-1)
      fine.push([x + Math.sin(angle) * length, y - Math.cos(angle) * length])
    }
    const steps = Math.max(1, Math.round((ms * until * hz) / 1000))
    let last = [0, 0]
    for (let i = 1; i <= steps; i++) {
      const point = fine[Math.round((i / steps) * 200)]
      await this.by(point[0] - last[0], point[1] - last[1], (ms * until) / steps)
      last = point
    }
  }

  fingers() {
    const send = (type, id) => {
      this.pass(20)
      return this.touch(type, id)
    }
    const move = (id, x, y) => {
      this.fingersAt.set(id, { x, y })
      return send('touchMove', id)
    }
    return {
      move,
      rest: seconds => this.pass(seconds * 1000),
      down: (id, x, y) => {
        this.fingersAt.set(id, { x, y })
        return send('touchStart', id)
      },
      by: async (id, dx, dy, steps = 4) => {
        const { x, y } = this.fingersAt.get(id)
        for (let i = 1; i <= steps; i++) await move(id, x + (dx * i) / steps, y + (dy * i) / steps)
      },
      up: id => send('touchEnd', id),
    }
  }
}

const readPage = async () => {
  await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
  const all = selector => [...document.querySelectorAll(selector)]
  const one = selector => document.querySelector(selector)
  const text = element => element.textContent.trim()
  const screen = one('.screen')
  const outer = screen.getBoundingClientRect()
  const line = screen.clientLeft
  const origin = { x: outer.x + line, y: outer.y + line }
  const box = element => {
    const { x, y, width, height } = element.getBoundingClientRect()
    return { x: x - origin.x, y: y - origin.y, w: width, h: height }
  }
  const inside = element => {
    const { x, y, w, h } = box(element)
    const line = element.clientLeft
    return { x: x + line, y: y + line, w: w - 2 * line, h: h - 2 * line }
  }
  const titleOf = element => {
    const parts = [...element.querySelector('header').children].filter(part => !part.matches('.page-title'))
    const title = parts.map(text).filter(Boolean).join(' ')
    return title[0].toUpperCase() + title.slice(1)
  }
  const windowOf = element => ({
    title: titleOf(element),
    ...inside(element),
    z: Number(getComputedStyle(element).zIndex),
    active: element.classList.contains('active'),
    page: text(element.querySelector('.history b')),
    fullscreen: element.classList.contains('fullscreen'),
  })
  const appOf = element => ({
    app: element.querySelector('.icon').classList[1],
    count: Number(element.querySelector('.tile b')?.textContent ?? 1),
    picked: element.classList.contains('picked'),
    ...box(element),
    icon: box(element.querySelector('.tile')),
  })
  const windowTitleOf = element => ({
    title: titleOf(element),
    page: text(element.querySelector('.page-title')),
    picked: element.classList.contains('picked'),
    ...box(element),
  })
  const bar = one('.bar')
  const row = one('.apps')
  const titles = all('.titles > button').map(windowTitleOf)
  const pickedDesktop = one('.card.picked > b')
  return {
    screen: { ...origin, w: outer.width - 2 * line, h: outer.height - 2 * line },
    desktop: Number(one('.screen > .desktop > .wallpaper').textContent),
    windows: all('.screen > .desktop > .window')
      .map(windowOf)
      .sort((a, b) => b.z - a.z),
    bar: bar && { ...box(bar), pressed: one('.bar > .pressed')?.getAttribute('aria-label') ?? null },
    buttons: all('.bar > button').map(button => ({ name: button.getAttribute('aria-label'), ...box(button) })),
    reserved: parseFloat(getComputedStyle(one('.phone')).getPropertyValue('--bar')),
    view: one('.desktops') ? 'desktops' : one('.outside') ? 'apps' : null,
    row: row && box(row),
    apps: all('.app').map(appOf),
    titles,
    picked: pickedDesktop ? Number(pickedDesktop.textContent) : titles.find(title => title.picked)?.title ?? null,
    desktopCards: all('.desktops > .card').map(card => ({ n: Number(text(card.querySelector('b'))), ...inside(card) })),
    buzz: [...buzz],
    seen: [...seenViews],
    times: { ...times },
  }
}

const sizes = { phone: [390, 760, 2], tablet: [800, 1180, 1], small: [360, 620, 2] }

const openPage = async (browser, { mode = 'touch', size = 'phone', on = false }) => {
  const [width, height, deviceScaleFactor] = sizes[size]
  const touch = mode === 'touch'
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: touch,
    isMobile: touch,
    deviceScaleFactor,
  })
  const page = await context.newPage()
  const errors = []
  page.setDefaultTimeout(6000)
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => message.type() === 'error' && errors.push(message.text()))
  await page.addInitScript(onEveryPage)
  if (on) await page.addInitScript(() => (localStorage.alwaysShowApps ??= 'true'))
  const devtools = await context.newCDPSession(page)
  return { context, page, errors, devtools, mode, size }
}

const load = async ({ page, devtools, mode, size }, url) => {
  await page.goto(url)
  await page.waitForSelector('.window')
  const h = new Hand(devtools, page, mode)
  const mid = async selector => {
    const { x, y, width, height } = await page.locator(selector).first().boundingBox()
    return [x + width / 2, y + height / 2]
  }
  const b = {}
  for (const name of ['home', 'multitasking', 'window', 'back']) b[name] = await mid(`.bar [aria-label=${name}]`)
  const icon = async name => h.tap(...(await mid(`.screen > .desktop > .icons > div:has-text("${name}") .icon`)))
  return { h, b, page, mid, icon, s: () => page.evaluate(readPage), mode, size, url }
}

const withLimit = (work, seconds) => {
  const limit = new Promise((_, fail) => {
    setTimeout(() => fail(new Error(`no answer for ${seconds} s`)), seconds * 1000).unref()
  })
  return Promise.race([work, limit])
}

module.exports = { load, openPage, sizes, withLimit }
