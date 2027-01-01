// Starts the C# game and the 3D shop, shows the game's element tree as real elements and passes touches back.
import * as world from './world.js'
import * as sound from './sound.js'

const panel = document.getElementById('panel'), canvas = document.getElementById('view'), loading = document.getElementById('loading')
const nodes = new Map()
let scale = 1, text = 100, game, rootId = 0, worldId = 0

// ---------------------------------------------------------------- elements

function dom(json) {
  for (const o of JSON.parse(json)) {
    let e = nodes.get(o.i)
    if (o.n) {
      e = document.createElement('div')
      e.dataset.i = o.i
      if (o.n === 'input') {
        const box = document.createElement('input')
        box.className = 've unity-text-field__input pick'
        box.autocapitalize = 'characters'; box.autocomplete = 'off'; box.spellcheck = false
        box.addEventListener('input', () => game.Input(o.i, box.value))
        e.append(box); e.box = box
      }
      nodes.set(o.i, e)
      if (!rootId) { rootId = o.i; panel.append(e) }
    } else if (o.x) { e.remove(); nodes.delete(o.i) } else if (o.max) e.box.maxLength = o.max
    else if ('m' in o) e.dataset.name = o.m
    else if ('c' in o) { e.className = o.c } else if ('s' in o) e.style.cssText = o.s
    else if ('t' in o) { if (e.box) { if (e.box.value !== o.t) e.box.value = o.t } else e.textContent = o.t } else if (o.k) {
      const want = o.k.map(i => nodes.get(i)), keep = new Set(want)
      for (const c of [...e.children]) if (!keep.has(c)) c.remove()
      want.forEach((c, i) => { if (e.children[i] !== c) e.insertBefore(c, e.children[i] ?? null) })
      if (o.i === rootId) worldId = o.k[0]
    }
  }
}

function bounds(id) {
  const e = nodes.get(id)
  if (!e || !e.isConnected) return [0, 0, 0, 0]
  const r = e.getBoundingClientRect()
  return [r.left / scale, r.top / scale, r.width / scale, r.height / scale]
}

const page = {
  dom, bounds,
  scroll: id => nodes.get(id)?.scrollTop ?? 0,
  scrollTo: (id, y) => { const e = nodes.get(id); if (e) e.scrollTop = y },
  store: (key, value) => { if (key === 'settings') document.documentElement.lang = JSON.parse(value).language ?? 'en'; try { localStorage.setItem('pse.' + key, value) } catch (e) { console.error(e) } },
  buzz: () => navigator.vibrate?.(12),
  textSize: percent => { if (percent !== text) { text = percent; if (game) fit() } },
  // The Android shell plans the notifications; a browser has none of this.
  canRemind: () => !!window.pseShell,
  askRemind: () => { if (window.pseShell) pseShell.ask(); else setTimeout(() => game.MayRemind(false)) },
  remind: plan => window.pseShell?.plan(plan)
}

// ---------------------------------------------------------------- touch

const held = new Map()
function send(kind, e) {
  const id = held.get(e.pointerId)
  if (id === undefined) return
  const [x] = bounds(id)
  game.Pointer(id, kind, e.pointerId, e.clientX / scale, e.clientY / scale, e.clientX / scale - x)
}
panel.addEventListener('pointerdown', e => {
  sound.unlock()
  const slider = e.target.closest('.slider'), id = slider ? +slider.dataset.i : +e.target.dataset.i === worldId ? worldId : undefined
  if (id === undefined) return
  held.set(e.pointerId, id)
  nodes.get(id).setPointerCapture(e.pointerId)
  send('down', e)
})
panel.addEventListener('pointermove', e => send('move', e))
panel.addEventListener('pointerup', e => { send('up', e); held.delete(e.pointerId) })
panel.addEventListener('pointercancel', e => { send('cancel', e); held.delete(e.pointerId) })
panel.addEventListener('click', e => { sound.unlock(); const t = e.target.closest('.tap'); if (t) game.Click(+t.dataset.i) })
addEventListener('contextmenu', e => e.preventDefault())

// ---------------------------------------------------------------- screen

function fit() {
  const w = innerWidth, h = innerHeight
  scale = Math.min(w, h) / game.ShortSide(w, h, text)
  panel.style.width = w / scale + 'px'; panel.style.height = h / scale + 'px'; panel.style.transform = `scale(${scale})`
  const s = getComputedStyle(document.documentElement), inset = k => (parseFloat(s.getPropertyValue('padding-' + k)) || 0) / scale
  game.Resize(w / scale, h / scale, inset('left'), inset('top'), inset('right'), inset('bottom'))
  world.resize(w, h)
}

/** The preview has no server to report to, so the player sees the first error and can pass it on. */
function trouble(error) {
  if (!game || document.querySelector('#trouble')) return
  const words = { de: ['Da ging etwas schief. Ein Bildschirmfoto davon hilft uns. Der Spielstand ist gespeichert.', 'Weiter'], tr: ['Bir şeyler ters gitti. Bunun ekran görüntüsü bize yardımcı olur. Oyunun kayıtlı.', 'Devam'] }[document.documentElement.lang]
    ?? ['Something went wrong. A screenshot of this helps us. Your game is saved.', 'Continue']
  const box = document.createElement('div'), text = document.createElement('p'), detail = document.createElement('small'), on = document.createElement('button')
  box.id = 'trouble'; text.textContent = words[0]; on.textContent = words[1]
  detail.textContent = String(error?.stack ?? error?.message ?? error).slice(0, 420)
  on.onclick = () => box.remove()
  box.append(text, detail, on); document.body.append(box)
}
addEventListener('error', e => { if (e.error) trouble(e.error) })
addEventListener('unhandledrejection', e => trouble(e.reason))

/** The Android back button. False when nothing was open. */
window.pseBack = () => game ? game.Back() : false
/** The answer to the question whether the phone may show notifications. */
window.pseMayRemind = allowed => game?.MayRemind(allowed)

async function start() {
  const bar = loading.querySelector('span'), read = async p => (await fetch('assets/' + p)).text()
  let shop = 0, code = 0
  const show = () => { bar.style.width = (shop * 0.7 + code * 0.3) * 100 + '%' }
  const runtime = (async () => {
    const { dotnet } = await import('./_framework/dotnet.js')
    const api = await dotnet.withModuleConfig({ onDownloadResourceProgress: (n, all) => { code = n / all; show() } }).create()
    api.setModuleImports('page', page)
    api.setModuleImports('sound', { play: n => { sound.play(n) }, music: n => { sound.music(n) }, configure: sound.configure })
    api.setModuleImports('world', { order: world.order, quality: world.quality, hotspot: world.hotspot, pick: world.pick, hasView: world.hasView })
    return (await api.getAssemblyExports(api.getConfig().mainAssemblyName)).PawnShopEmpire.Preview.Host
  })()
  const [host, , economy, en, de, tr] = await Promise.all([runtime, world.start(canvas, v => { shop = v; show() }, n => { sound.play(n) }), read('data/economy.json'), read('text/en.json'), read('text/de.json'), read('text/tr.json')])
  world.connect(host)
  game = host
  const language = (navigator.language || 'en').slice(0, 2)
  host.Start(economy, en, de, tr, language, localStorage.getItem('pse.settings') ?? '', localStorage.getItem('pse.save') ?? '', new URL('assets/', location.href).href)
  host.Resume()
  fit()
  addEventListener('resize', fit)
  // A browser tells the page when it is hidden. The WebView in the app does not do so reliably, so the Android shell calls these itself.
  let away = false
  window.pseLeave = () => { if (!away) { away = true; host.Pause(); sound.pause() } }
  window.pseReturn = () => { if (away) { away = false; host.Resume(); sound.unlock() } }
  document.addEventListener('visibilitychange', () => document.hidden ? pseLeave() : pseReturn())
  let last = performance.now()
  const loop = now => {
    requestAnimationFrame(loop)
    if (!world.due(now)) return
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    host.Frame(now / 1000)
    world.frame(now, innerWidth, innerHeight)
    sound.tick(dt)
  }
  requestAnimationFrame(loop)
  loading.classList.add('gone')
  setTimeout(() => loading.remove(), 600)
  window.pse = { info: world.info, ratio: world.ratio, show: v => world.order('camera', JSON.stringify(v)), state: () => JSON.parse(host.State()) }
}

start().catch(e => { console.error(e); loading.querySelector('p').textContent = 'This phone could not start the preview: ' + e.message + '. Updating "Android System WebView" in the Play Store usually helps.' })
