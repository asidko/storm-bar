const { test, change, crosses, iconOf, ok, openSettings, openTitles, same, sound } = require('../helpers')

const readColors = ([selector, part]) => {
  const light = color => {
    const [r, g, b] = color.match(/[\d.]+/g).map(part => {
      const value = part / 255
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const contrast = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05)
  const element = document.querySelector(selector)
  const { color } = getComputedStyle(element)
  const { backgroundColor, opacity } = getComputedStyle(element, part)
  const shown = opacity === '1' && !/^rgba.*, 0\)$/.test(backgroundColor)
  return { color, back: shown && backgroundColor, contrast: shown && contrast(color, backgroundColor) }
}

const differ = (a, b) => a.color !== b.color || a.back !== b.back

for (const style of ['transparent', 'light', 'dark']) {
  for (const screen of ['normal', 'eink']) {
    test(
      `style ${style}, ${screen} screen: everything is in its place and easy to read`,
      async t => {
        const { h, b, s, page, mid } = t
        await change(page, { style, screen })
        const colors = (selector, part) => page.evaluate(readColors, [selector, part])
        const readable = (look, what) => ok(look.contrast >= 4, what + ' is easy to read', look)

        for (const [name, place] of Object.entries(b)) {
          const button = `.bar [aria-label=${name}]`
          const before = await colors(button, '::after')
          await h.down(...place)
          const pressed = await colors(button, '::after')
          await h.cancel()
          readable(pressed, name)
          ok(differ(pressed, before), name + ' looks different while it is pressed', pressed)
        }

        sound(await openTitles(t), 'titles')
        const picked = await colors('.titles > .picked', '::before')
        readable(picked, 'the picked title')
        ok(
          differ(picked, await colors('.titles > :not(.picked)', '::before')),
          'the picked title looks different',
          picked,
        )

        await h.down(...(await iconOf(mid, 'terminal')))
        await h.slide(0, -64, 300)
        same(await crosses(page), 1, 'the cross')
        await h.slide(0, 64, 300)
        await h.up()
        await h.tap(...b.back)

        sound(await openSettings(t), 'settings')
        readable(await colors('.chosen', '::before'), 'a chosen setting')
        await h.tap(...b.back)

        await h.down(...b.home)
        await h.slide(0, -14, 90)
        await h.by(0, 0, 400)
        const a = await s()
        same([a.view, a.desktopCards.length, a.picked], ['desktops', 4, 1], 'the desktops')
        await h.up()
      },
      { mode: 'touch', on: false },
    )
  }
}
