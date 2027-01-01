// Plays the packed app on a phone or emulator that adb can see: node device.cjs dist/PawnShopPreview.apk [folder for pictures]
// Touches, the back key, turning, leaving and coming back all go through Android itself.
const { _android } = require('playwright-core'), path = require('path'), fs = require('fs'), { find } = require('./touch.cjs')
const APK = process.argv[2], OUT = process.argv[3] || path.join(__dirname, 'dist/device'), APP = 'com.pawnshopempire.preview'
const problems = [], wait = ms => new Promise(ok => setTimeout(ok, ms))
let device, page
const sh = async c => (await device.shell(c)).toString().trim()
async function open(coldest) {
  const t = Date.now()
  if (coldest) await sh('am force-stop ' + APP)
  await sh(`am start -W -n ${APP}/.MainActivity`)
  page = await (await device.webView({ pkg: APP }, { timeout: 60000 })).page()
  page.on('console', m => { if (m.type() === 'error') problems.push(m.text().slice(0, 400)) })
  page.on('pageerror', e => problems.push(e.message.slice(0, 400)))
  await page.waitForFunction(() => window.pse, null, { timeout: 120000 })
  return Date.now() - t
}
const touch = async ([x, y]) => { const d = await page.evaluate(() => devicePixelRatio); await sh(`input tap ${Math.round(x * d)} ${Math.round(y * d)}`); await wait(150) }
async function tap(name, patience = 0) {
  for (const end = Date.now() + patience; ;) {
    const at = await find(page, name)
    if (at) { await touch(at); return true }
    if (Date.now() >= end) return false
    await wait(200)
  }
}
let n = 0
const shot = async name => {
  const file = path.join(OUT, `${++n}_${name}.png`)
  fs.writeFileSync(file, await device.screenshot())
  // An empty or black 3D view packs into very little; the shop never does.
  console.log('picture', name, Math.round(fs.statSync(file).size / 1024), 'KB')
}
const must = async (name, patience = 15000) => { if (!await tap(name, patience)) { await shot('stuck'); throw new Error('cannot touch ' + name) } }
const state = () => page.evaluate(() => { const s = window.pse.state(); return JSON.stringify([s.upgrades, s.stored, s.shown.length]) })
/** Middle of the first thing on the phone's own screen that matches, outside the game's page too. */
async function onScreen(pattern, patience = 15000) {
  for (const end = Date.now() + patience; Date.now() < end; await wait(500)) {
    await sh('uiautomator dump /sdcard/screen.xml')
    for (const node of (await sh('cat /sdcard/screen.xml')).match(/<node [^>]*>/g) || []) {
      const b = pattern.test(node) && node.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/)
      if (b) return [(+b[1] + +b[3]) / 2, (+b[2] + +b[4]) / 2].map(Math.round)
    }
  }
  return null
}
async function reminders() {
  await must('nav_settings'); await must('toggle_reminders')
  const yes = await onScreen(/permission_allow_button/)
  expect(yes, 'Android asks whether the game may notify'); await shot('permission')
  if (!yes) return
  await sh('input tap ' + yes.join(' ')); await wait(1500)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('pse.settings')).reminders), 'reminders are on after the yes'); await shot('settings')
  await sh('input keyevent 4'); await wait(800)
  // A connected Playwright makes the page believe that it is always in front, so this part runs without one.
  // Android also lists what was taken back, by its tag alone; only what is still waiting appears as Alarm{...}.
  const waiting = async () => (await sh('dumpsys alarm')).split('\n').filter(l => /Alarm\{/.test(l) && l.includes(APP))
  const planned = async () => new Set((await waiting()).map(l => l.match(/Alarm\{(\w+)/)[1])).size
  await wait(8000) // the browser inside the app writes its storage to disk every five seconds
  await sh('am force-stop ' + APP); await sh(`am start -W -n ${APP}/.MainActivity`); await wait(20000)
  await sh('input keyevent 3'); await wait(5000)
  const n = await planned()
  expect(n > 0 && n <= 3, `leaving the game plans ${n} reminders`)
  if (!n) console.log('the app said:', await sh('logcat -d -s PawnShopPreview chromium | tail -12'), '\nalarms:', await sh(`dumpsys alarm | grep -A3 ${APP} | head -40`))
  await sh(`am start -n ${APP}/.MainActivity`); await wait(5000)
  const left = await waiting()
  expect(!left.length, 'opening the game takes the plan back'); if (left.length) console.log(left.join('\n'))
  await open(false)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('pse.settings')).reminders), 'the setting survives a restart')
  await sh('input keyevent 3'); await wait(2000)
  // The planned ones are a day away, so one more that is due at once shows the rest of the way.
  await page.evaluate(() => pseShell.plan(JSON.stringify([{ id: 1, at: Math.floor(Date.now() / 1000) + 8, title: 'Reminder test', body: 'The shop is open.' }])))
  await wait(14000)
  await sh('cmd statusbar expand-notifications'); await wait(1500)
  const at = await onScreen(/text="Reminder test"/)
  await shot('notification'); expect(at, 'the notification arrives while the game is closed')
  if (at) {
    await sh('input tap ' + at.join(' ')); await wait(3000)
    expect((await sh('dumpsys activity activities | grep -i resumed')).includes(APP), 'touching it opens the game')
  } else { await sh('cmd statusbar collapse'); await sh(`am start -n ${APP}/.MainActivity`); await wait(3000) }
}
const expect = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) problems.push(what) }
async function main() {
  fs.mkdirSync(OUT, { recursive: true })
  ;[device] = await _android.devices()
  if (!device) throw new Error('adb sees no device')
  await device.installApk(APK)
  await sh('settings put system accelerometer_rotation 0'); await sh('settings put system user_rotation 0')
  await sh('settings put secure immersive_mode_confirmations confirmed')
  const ms = await open(true)
  console.log('Android', await sh('getprop ro.build.version.release'), '-', await page.evaluate(() => navigator.userAgent.match(/Chrome\/\S+/)[0]), '- ready after', ms, 'ms -', JSON.stringify(await page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio])))
  await wait(3000); await shot('menu')
  await must('play'); await must('ok'); await wait(3000); await shot('shop')
  let deals = 0
  for (const end = Date.now() + 150000; deals < 3 && Date.now() < end;) {
    if (await tap('display_now') || await tap('continue') || await tap('ok')) continue
    if (await find(page, 'accept')) {
      if (!deals) {
        await wait(1500); await shot('customer')
        await must('inspect'); await wait(3000); await shot('inspection')
        const [w, h, d] = await page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio])
        await sh(`input swipe ${Math.round(w * d * 0.2)} ${Math.round(h * d * 0.36)} ${Math.round(w * d * 0.75)} ${Math.round(h * d * 0.37)} 400`); await wait(1500); await shot('turned')
        await sh('input keyevent 4'); await wait(1500)
        expect(await find(page, 'accept'), 'the back key leaves the inspection')
      }
      if (await tap('accept')) { deals++; await wait(800); if (deals === 1) await shot('deal') }
      continue
    }
    if (!await tap('next_customer')) await wait(300)
  }
  expect(deals === 3, deals + ' of 3 deals')
  console.log('state', JSON.stringify(await page.evaluate(() => window.pse.info())))
  for (let i = 0; i < 6 && !await find(page, 'nav_stock'); i++) { await tap('display_now') || await tap('continue') || await tap('ok'); await wait(500) }
  await must('nav_stock'); await wait(1000); await shot('stock')
  await sh('settings put system user_rotation 1'); await wait(4000)
  expect(await page.evaluate(() => innerWidth > innerHeight), 'the page turns with the phone, without a restart'); await shot('stock_wide')
  await sh('input keyevent 4'); await wait(2500); await shot('shop_wide')
  expect(await find(page, 'nav_stock'), 'the back key closes the page')
  await sh('settings put system user_rotation 0'); await wait(2500)
  const before = await state()
  await sh('input keyevent 3'); await wait(2000); await sh(`am start -n ${APP}/.MainActivity`); await wait(3000)
  expect(await state() === before && await find(page, 'nav_stock'), 'leaving and coming back keeps the game open')
  console.log('drawing', JSON.stringify(await page.evaluate(() => new Promise(ok => { let k = 0; const t = performance.now(); const f = () => { k++; performance.now() - t > 3000 ? ok({ frames: Math.round(k / 3), ...window.pse.info() }) : requestAnimationFrame(f) }; f() }))))
  await reminders()
  console.log('restart: answers after', await open(true), 'ms')
  expect(await state() === before, 'the save is there after a full restart')
  expect(!await sh(`logcat -d -b crash | grep ${APP} | head -5`), 'no crash in the system log')
  await device.close()
}
main().catch(async e => { problems.push(e.message); try { await shot('end') } catch {} }).finally(() => { problems.slice(0, 15).forEach(p => console.log('PROBLEM', p)); process.exit(problems.length ? 1 : 0) })
