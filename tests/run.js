const { spawnSync } = require('node:child_process')
const { readdirSync } = require('node:fs')
const { join } = require('node:path')
const { chromium } = require('playwright')
const { load, openPage, withLimit } = require('./hand')
const { cases, ON } = require('./helpers')
const { serve } = require('./serve')

const only = new RegExp(process.argv[2] ?? '')
const workers = Number(process.env.WORKERS ?? 20)

const jobsFor = list =>
  list
    .filter(({ name, on, off }) => only.test(name) && (ON ? on : off) !== false)
    .sort((a, b) => Boolean(b.slow) - Boolean(a.slow))
    .flatMap(test =>
      ['touch', 'mouse']
        .filter(mode => !test.mode || test.mode === mode)
        .flatMap(mode => ['phone', 'tablet'].map(size => ({ test, mode, size }))),
    )

const runOne = async (tab, { test }, url) => {
  const viewport = tab.page.viewportSize()
  const t = await load(tab, url)
  await test.run(t)
  await tab.page.evaluate(() => localStorage.clear())
  await tab.page.unrouteAll()
  await tab.page.setViewportSize(viewport)
  if (tab.errors.length) throw new Error(`page errors: ${tab.errors.join(' | ')}`)
}

const runSetting = async () => {
  for (const file of readdirSync(join(__dirname, 'cases'))) require(`./cases/${file}`)
  const started = Date.now()
  const jobs = jobsFor(cases)
  const all = jobs.length
  const { url, close } = await serve()
  const browser = await chromium.launch()
  let failed = 0
  const work = async () => {
    let tab
    while (jobs.length) {
      const fits = job => tab && job.mode === tab.mode && job.size === tab.size
      const [job] = jobs.splice(Math.max(0, jobs.findIndex(fits)), 1)
      if (!fits(job)) {
        await tab?.context.close()
        tab = await openPage(browser, { ...job, on: ON })
      }
      let broken = job.test.changesFiles
      try {
        await withLimit(runOne(tab, job, url), 30)
      } catch (error) {
        failed++
        broken = true
        console.log(
          `FAIL ${job.test.name} (${job.mode}, ${job.size})\n     ${error.message.split('\n')[0].slice(0, 500)}`,
        )
      }
      if (broken) {
        await tab.context.close()
        tab = null
      }
    }
    await tab?.context.close()
  }
  await Promise.all(Array.from({ length: workers }, work))
  await browser.close()
  close()
  const seconds = Math.round((Date.now() - started) / 1000)
  console.log(`row ${ON ? 'always visible' : 'shown on touch'}: ${all - failed} passed, ${failed} failed, ${seconds} s`)
  process.exitCode = failed ? 1 : 0
}

const runBoth = () => {
  const codes = ['', '1'].map(on => {
    const env = { ...process.env, ON: on }
    return spawnSync(process.execPath, process.argv.slice(1), { env, stdio: 'inherit' }).status
  })
  process.exitCode = Math.max(...codes)
}

if (process.env.ON === undefined) runBoth()
else runSetting()
