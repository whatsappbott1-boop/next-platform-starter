// Plays the preview like a person, with real touches on what is really on top: node play.cjs [folder for pictures] [portrait|landscape] [language] [days]
// Fails on any error in the console, a customer who never arrives, or a lost save.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), touch = require('./touch.cjs')
const WEB = path.join(__dirname, 'dist/web'), OUT = process.argv[2] || path.join(__dirname, 'dist/shots'), PORTRAIT = process.argv[3] !== 'landscape', LANG = process.argv[4] || 'en', DAYS = process.argv[5] === 'days' // whole days, without stopping for pictures
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.jpg': 'image/jpeg', '.png': 'image/png' }
const server = http.createServer((q, r) => fs.readFile(path.join(WEB, decodeURIComponent(q.url.split('?')[0])), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[path.extname(q.url)] || 'application/octet-stream' }); r.end(b) }))
const problems = []
async function main() {
  fs.mkdirSync(OUT, { recursive: true })
  await new Promise(ok => server.listen(0, ok))
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
  const page = await browser.newPage({ viewport: PORTRAIT ? { width: 400, height: 867 } : { width: 867, height: 400 }, hasTouch: true, locale: LANG })
  page.on('console', m => { if (m.type() === 'error') problems.push(m.text().slice(0, 400)) })
  page.on('pageerror', e => problems.push(e.message.slice(0, 400)))
  page.on('response', r => { if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) problems.push(r.status() + ' ' + r.url()) })
  const url = `http://127.0.0.1:${server.address().port}/index.html`
  await page.goto(url)
  await page.waitForFunction(() => window.pse, null, { timeout: 30000 })
  const find = name => touch.find(page, name)
  const tap = async (name, patience = 0) => {
    for (const end = Date.now() + patience; ;) {
      const at = await find(name)
      if (at) { await page.touchscreen.tap(...at); await page.waitForTimeout(120); return true }
      if (Date.now() >= end) return false
      await page.waitForTimeout(100)
    }
  }
  const must = async (name, patience = 4000) => { if (!await tap(name, patience)) { await shot('stuck'); throw new Error('cannot touch ' + name) } }
  const ratio = r => page.evaluate(v => window.pse.ratio(v), r)
  const shot = async name => { if (DAYS && !name.includes('day') && name !== 'stuck') return; await ratio(1); await page.waitForTimeout(350); await page.screenshot({ path: path.join(OUT, `${LANG}_${PORTRAIT ? 'p' : 'l'}_${name}.png`) }); await ratio(DAYS ? 0.1 : 0.25) }
  const settle = ms => page.waitForTimeout(ms)
  const info = () => page.evaluate(() => window.pse.info())
  await ratio(DAYS ? 0.1 : 0.25); await settle(500); await shot('1_menu')
  await must('play'); await settle(300); await must('ok'); await settle(1500); await shot('2_shop')
  let deals = 0, inspected = DAYS, started = Date.now(), photos = new Set(), days = 0
  while (days < (DAYS ? 1 : 2) && Date.now() - started < (DAYS ? 95000 : 60000)) {
    if (await tap('continue') || await tap('ok') || await tap('display_now') || await tap('keep')) { await settle(200); continue }
    if (await find('accept')) {
      if (!photos.has('talk')) { photos.add('talk'); await settle(900); await shot('3_talk') }
      if (!inspected && await tap('inspect')) {
        await settle(1600)
        const check = await page.evaluate(() => [...document.querySelectorAll('[data-name^="check_"]')].find(e => !e.classList.contains('blocked'))?.dataset.name)
        if (check) await tap(check)
        await settle(900); await shot('4_inspect')
        const w = PORTRAIT ? [60, 330, 190] : [70, 330, 200]
        await page.mouse.move(w[0], w[1]); await page.mouse.down(); await page.mouse.move(w[2], w[1] + 10, { steps: 6 }); await page.mouse.up()
        await settle(900); await shot('5_turned')
        inspected = true
        await must('back'); await settle(900)
        continue
      }
      const slider = await page.evaluate(() => { const r = document.querySelector('.slider')?.getBoundingClientRect(); return r && [r.left + r.width * 0.55, r.top + r.height / 2] })
      if (slider && deals === 1) { await page.touchscreen.tap(...slider); await tap('offer'); await settle(700); if (!photos.has('offer')) { photos.add('offer'); await shot('6_offer') } }
      if (await tap('accept')) { deals++; await settle(500); if (!photos.has('deal')) { photos.add('deal'); await shot('7_deal') } }
      continue
    }
    // Out of money, or nothing to agree on: send them away like a person would.
    if (await find('tactic_decline')) { await settle(1500); if (!await find('accept')) await tap('tactic_decline'); continue }
    if (await tap('next_day')) { days++; await settle(300); continue }
    if (await tap('next_customer')) { await settle(700); if (deals === 1 && !photos.has('walk')) { photos.add('walk'); await settle(500); await shot('8_arriving') } const c = await info(); if (!c.arrived) { await page.touchscreen.tap(PORTRAIT ? 200 : 430, PORTRAIT ? 330 : 150) } continue }
    if (await tap('end_day')) { await settle(500); if (!photos.has('day')) { photos.add('day'); await shot('9_day') } continue }
    if (await tap('display') || await tap('back')) continue
    await settle(100)
  }
  // Finish the visit that is under way.
  for (let i = 0; i < 40 && !await find('next_customer') && !await find('end_day'); i++) { for (const n of ['continue', 'ok', 'keep', 'accept', 'tactic_decline', 'back', 'next_day']) if (await tap(n)) break; await settle(250) }
  const spent = Math.round((Date.now() - started) / 1000)
  if (DAYS && !days) problems.push('no day was finished')
  if (deals < 3) problems.push('only ' + deals + ' deals in ' + spent + ' s')
  if (!DAYS) for (const nav of ['nav_stock', 'nav_upgrades', 'nav_missions', 'nav_store', 'nav_settings']) { if (await tap(nav, 6000)) { await settle(350); await shot(nav); await must('back') } else problems.push('no ' + nav) }
  if (!DAYS) for (let i = 0; i < 6; i++) { await tap('camera_next'); await settle(1100); await shot('view_' + (await info()).view) }
  const before = await page.evaluate(() => window.pse.state()), count = JSON.stringify([before.upgrades, before.stored, before.shown.length])
  await page.reload(); await page.waitForFunction(() => window.pse, null, { timeout: 30000 })
  const after = await page.evaluate(() => window.pse.state())
  if (JSON.stringify([after.upgrades, after.stored, after.shown.length]) !== count) problems.push('the save did not come back')
  console.log(`${LANG} ${PORTRAIT ? 'portrait' : 'landscape'}: ${deals} deals, ${days} days in ${spent} s; ${after.shown.length} things on display, ${after.stored} stored`)
  await browser.close()
}
main().catch(e => problems.push(e.message)).finally(() => { problems.slice(0, 12).forEach(p => console.log('PROBLEM', p)); process.exit(problems.length ? 1 : 0) })
