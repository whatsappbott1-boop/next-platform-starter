// The 3D shop, a port of ShopWorld.cs, CameraRig.cs, CustomerView.cs and Arrange.cs. Unity's x axis points the other way: positions from the
// data files change sign in x, turns around y change direction.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Film, Look, json } from './look.js'

const V = a => new THREE.Vector3(-a[0], a[1], a[2])
const rad = THREE.MathUtils.degToRad, clamp = THREE.MathUtils.clamp
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0)
/** Quaternion.Euler(x, y, 0) */
const euler = (x, y) => new THREE.Quaternion().setFromAxisAngle(Y, rad(-y)).multiply(new THREE.Quaternion().setFromAxisAngle(X, rad(x)))
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t) }
const towards = (a, b, step) => Math.abs(b - a) <= step ? b : a + Math.sign(b - a) * step
/** Looks along a direction with the model's front, which is +Z. */
const facing = d => new THREE.Quaternion().setFromAxisAngle(Y, Math.atan2(d.x, d.z))
/** Looks at a point with a camera, whose front is -Z. */
const aim = (from, to) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(from, to, Y))

let look, film, renderer, scene, camera, rig, key, layout, sound = () => {}, bridge
const products = new Map(), people = new Map(), set = new Map(), props = new Map(), tasks = new Set()
const loader = new GLTFLoader()
const models = new Map()
let stock, stage, veil, now = 0, dt = 0

const load = path => new Promise((ok, no) => loader.load('assets/models/' + path + '.glb', ok, undefined, no))
function* wait(s) { for (let t = 0; t < s; t += dt) yield }
function run(g) { if (!g.next().done) tasks.add(g) }

// ---------------------------------------------------------------- camera

class Rig {
  shots = new Map(); frame = [0, 0, 1, 1]; frameNow = [0, 0, 1, 1]; blend = 1; portrait = null; zoomNow = 1; shot = null
  pos = new THREE.Vector3(); rot = new THREE.Quaternion(); fov = 40
  calm = false
  /** See CameraRig.Shelves. */
  shelves(id, portrait, middle, front, halfWidth, halfHeight, above) {
    if (!this.shots.has(id)) this.shots.set(id, { id, landscape: {}, portrait: {} })
    const s = this.shots.get(id), pose = portrait ? s.portrait : s.landscape
    const need = Math.max(halfWidth / (portrait ? 0.47 : 2), halfHeight), away = clamp(need / 0.45, 1.9, 6.5)
    pose.position = [middle[0] + front[0] * away, middle[1] + above, middle[2] + front[1] * away]
    pose.look = [middle[0], middle[1] - 0.1 * need, middle[2]]
    pose.fov = THREE.MathUtils.radToDeg(2 * Math.atan(need / away))
    if (this.shot === s && portrait === this.portrait) this.aim(false)
  }
  show(id, cut = false) {
    const s = this.shots.get(id)
    if (!s || (this.shot === s && !cut)) return
    const outside = v => v === 'street' || v === 'display_window'
    cut ||= this.calm || !this.shot || outside(this.shot.id) !== outside(id) || (this.shot.id === 'storage') !== (id === 'storage')
    this.shot = s; this.zoomNow = 1
    this.aim(cut)
    look.show(outside(id) ? 'street' : id, cut)
  }
  set zoom(v) { this.zoomNow = clamp(v, 1, 3.2) }
  get zoom() { return this.zoomNow }
  aim(cut) {
    const p = this.portrait ? this.shot.portrait : this.shot.landscape
    this.toPos = V(p.position); this.toRot = aim(this.toPos, V(p.look)); this.toFov = p.fov
    if (cut) { this.pos.copy(this.toPos); this.rot.copy(this.toRot); this.fov = p.fov; this.blend = 1; this.frameNow = [...this.frame] } else {
      this.fromPos = this.pos.clone(); this.fromRot = this.rot.clone(); this.fromFov = this.fov; this.blend = 0
    }
  }
  update(w, h) {
    if (!this.shot) return
    const portrait = h >= w
    if (portrait !== this.portrait) { this.portrait = portrait; this.aim(true) }
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / 0.85)
      const k = smooth(this.blend)
      this.pos.lerpVectors(this.fromPos, this.toPos, k); this.rot.slerpQuaternions(this.fromRot, this.toRot, k); this.fov = this.fromFov + (this.toFov - this.fromFov) * k
    }
    const far = Math.hypot(...this.frame.map((f, i) => f - this.frameNow[i]))
    if (this.calm) this.frameNow = [...this.frame]
    else if (far > 1e-4) { const s = Math.min(1, dt * Math.max(0.4, 5 * far) / far); this.frameNow = this.frameNow.map((f, i) => f + (this.frame[i] - f) * s) }
    this.apply(w / h)
  }
  apply(aspect) {
    const f = this.frameNow, id = this.shot.id, authored = id === 'negotiation' || id === 'inspection' ? 1.2 : this.portrait ? 0.47 : 2
    const height = Math.max(0.1, f[3] - f[1]), width = Math.max(0.1, f[2] - f[0])
    let wide = authored / (aspect * width / height)
    wide = authored === 1.2 ? Math.max(1, wide) : clamp(Math.sqrt(wide), 0.92, 1.3)
    const half = Math.tan(rad(this.fov) / 2) * wide / height / this.zoomNow, near = 0.1
    camera.position.copy(this.pos); camera.quaternion.copy(this.rot)
    camera.projectionMatrix.makePerspective(-half * aspect * near, half * aspect * near, half * near, -half * near, near, 45)
    camera.projectionMatrix.elements[8] = -(f[0] + f[2] - 1)
    camera.projectionMatrix.elements[9] = -(1 - f[1] - f[3])
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    camera.updateMatrixWorld()
  }
}

// ---------------------------------------------------------------- goods

function fitting(p, s, slot) {
  const [w, l, h] = p.size, t = rad(p.tilt), lift = s?.size === 'fixed' ? s.at[1] * s.scale : 0
  const tall = p.tilt > 0 ? l * Math.sin(t) + h * Math.cos(t) : h, fit = Math.min(p.shelf_scale, slot[0] / w, (slot[1] - lift) / tall)
  return p.tilt > 0 ? fit : Math.min(fit, slot[2] / l)
}

function arrange(p, s, slot) {
  const [w, l, h] = p.size, fit = fitting(p, s, slot), lean = euler(p.tilt, 0), none = new THREE.Vector3()
  const along = p.tilt > 0 ? new THREE.Vector3(0, 0, -l * fit / 2).applyQuaternion(lean) : none
  let item = { at: along.clone(), turn: lean.clone().multiply(euler(0, -p.yaw)), scale: fit }, stand = { at: none, turn: new THREE.Quaternion(), scale: fit }
  if (!s) return { item, stand }
  const at = V(s.at)
  if (s.size === 'pad') {
    const k = Math.max(w * fit / 0.19, l * fit / 0.23)
    item = { at: at.clone().multiplyScalar(k).applyQuaternion(lean), turn: lean, scale: fit }
    stand = { at: new THREE.Vector3(0, 0, at.z * k).applyQuaternion(lean), turn: lean, scale: k }
  } else if (s.size === 'loop') {
    item.turn = lean
    stand = { at: new THREE.Vector3(0, h * fit / 2 - 0.029 * fit, 0).applyQuaternion(lean).add(along), turn: lean, scale: fit }
  } else {
    const k = s.size === 'item' ? fit : s.size === 'width' ? clamp(w * fit / 0.09, 1, 2) : s.scale
    item.at = at.multiplyScalar(k).add(along)
    stand.scale = k
  }
  return { item, stand }
}

const put = (o, p) => { o.position.copy(p.at); o.quaternion.copy(p.turn); o.scale.setScalar(p.scale) }

/** One detail level of a product. Geometry and materials are shared, so a copy is cheap. */
async function product(id, lod) {
  if (!models.has(id)) models.set(id, load('products/' + id).then(g => { look.dress(g.scene); g.scene.traverse(o => { if (o.isMesh) o.castShadow = true }); return g.scene }))
  const whole = await models.get(id), root = new THREE.Group()
  const copy = whole.clone(true)
  for (const o of [...copy.children]) if (o.name.endsWith('_LOD' + lod)) root.add(o)
  if (!root.children.length) copy.traverse(o => { if (o.name === id + '_LOD' + lod) root.add(o.clone(true)) })
  return root
}

const shown = new Map(), boxes = []
let framed = -1, counterUid = null, counterItem = null, counterTicket = 0, state = { upgrades: {}, tools: [], shown: [], stored: 0 }

function refresh() {
  state = JSON.parse(bridge.State())
  for (const [name, o] of set) {
    if (name.startsWith('up_')) { const cut = name.lastIndexOf('_'); o.visible = (state.upgrades[name.slice(3, cut)] ?? 0) >= +name.slice(cut + 1) }
    else if (name.startsWith('tool_')) o.visible = state.tools.includes(name.slice(5))
  }
  const wanted = state.shown.filter(d => d.uid !== counterUid), uids = new Set(wanted.map(d => d.uid))
  const bench = new Set(state.bench.map(d => d.uid))
  for (const [uid, s] of shown) if (!(s.slot >= layout.bench[0].index ? bench : uids).has(uid)) { s.gone = true; stock.remove(s.root); shown.delete(uid) }
  for (const d of wanted) if (!shown.has(d.uid)) place(d.uid, products.get(d.product))
  for (const d of state.bench) {
    const free = shown.has(d.uid) ? null : layout.bench.find(s => ![...shown.values()].some(o => o.slot === s.index))
    if (free) fill(d.uid, products.get(d.product), free)
  }
  look.paint('wallpaper', layout.walls[clamp(state.branch, 0, layout.walls.length - 1)])
  const cabinets = state.upgrades.cabinets ?? 0
  if (cabinets !== framed) { framed = cabinets; frameShelves(cabinets) }
  const stored = clamp(state.stored, 0, layout.storage.length)
  while (boxes.length < stored) {
    const box = props.get('storage_box').clone(true), i = boxes.length
    box.position.copy(V(layout.storage[i].position)); box.quaternion.copy(euler(0, 180 + i * 37 % 15 - 7))
    stock.add(box); boxes.push(box)
  }
  boxes.forEach((b, i) => { b.visible = i < stored })
}

/** See ShopWorld.HasView and ShopWorld.FrameShelves. */
const views = new Set()
export const hasView = id => !id.startsWith('display_') || (views.has(id) && (rig.portrait || id.at(-2) !== '_'))

function frameShelves(cabinets) {
  views.clear()
  for (const [view, yaw] of [['display_left', -90], ['display_window', 0], ['display_middle', -180], ['display_right', 90]]) {
    const row = layout.slots.filter(s => s.level <= cabinets && Math.abs(s.yaw - yaw) <= 1)
    ;[...new Set(row.map(s => s.level))].sort((a, b) => a - b).forEach((level, page) => {
      const id = view + ['', '_b', '_c'][page]
      views.add(id)
      shelves(id, false, yaw, row)
      shelves(id, true, yaw, row.filter(s => s.level === level))
    })
  }
}

function shelves(view, portrait, yaw, spots) {
  const front = [Math.round(Math.sin(rad(yaw))), Math.round(Math.cos(rad(yaw)))], a = front[0] ? 2 : 0, mid = f => spots.reduce((n, s) => n + f(s), 0) / spots.length
  const low = Math.min(...spots.map(s => s.position[a] - s.size[0] / 2)), high = Math.max(...spots.map(s => s.position[a] + s.size[0] / 2))
  const bottom = Math.min(...spots.map(s => s.position[1])), top = Math.max(...spots.map(s => s.position[1] + s.size[1]))
  const middle = [mid(s => s.position[0]), (bottom + top) / 2 - 0.02, mid(s => s.position[2])]
  middle[a] = (low + high) / 2
  if (view === 'display_left_c' && portrait) front[1] += 0.35
  rig.shelves(view, portrait, middle, front, (high - low) / 2 + 0.16, Math.max(0.42, (top - bottom) / 2 + 0.12), top < 1.5 && view !== 'display_window' ? 0.9 : 0.28)
}

function place(uid, p) {
  const stand = layout.stands[p.stand], cabinets = state.upgrades.cabinets ?? 0
  let best = null, top = -Infinity
  for (const s of layout.slots) {
    if (s.level > cabinets || [...shown.values()].some(o => o.slot === s.index)) continue
    const keep = Math.min(1, fitting(p, stand, s.size) / p.shelf_scale), score = keep >= 0.95 ? 10 - s.size[0] * s.size[1] * s.size[2] : keep
    if (score > top) { top = score; best = s }
  }
  if (best) fill(uid, p, best)
}

function fill(uid, p, best) {
  const stand = layout.stands[p.stand], root = new THREE.Group(), s = { root, slot: best.index, gone: false }
  shown.set(uid, s); stock.add(root)
  root.position.copy(V(best.position)); root.quaternion.copy(euler(0, best.yaw))
  const { item, stand: rest } = arrange(p, stand, best.size)
  if (stand) { const o = props.get(stand.prop).clone(true); put(o, rest); root.add(o) }
  if (best.index < layout.bench[0].index) {
    const tag = props.get('price_tag').clone(true)
    tag.position.set(-Math.min(best.size[0] * 0.36, 0.16), 0, best.size[2] * 0.44)
    root.add(tag)
  }
  const tall = Math.min(best.size[1], 0.45), half = [Math.max(0.14, best.size[0] * 0.8) / 2, best.size[2] / 2]
  s.area = new THREE.Box3(new THREE.Vector3(-half[0], 0, -half[1]), new THREE.Vector3(half[0], tall, half[1]))
  product(p.id, 1).then(o => { if (!s.gone) { put(o, item); root.add(o) } }, console.error)
}

// ---------------------------------------------------------------- customers

class Customer {
  root = new THREE.Group(); weights = new Map(); current = null; rest = 'idle'; fade = 0.22; onceLeft = -1; talkUntil = 0; nextBlink = 0; blink = 0; moodUntil = 0
  face = {}; want = {}; hurry = false; arrived = false
  constructor(gltf, shape) {
    this.shape = shape
    this.model = gltf.scene
    this.root.add(gltf.scene)
    this.mixer = new THREE.AnimationMixer(gltf.scene)
    this.actions = new Map()
    this.loops = new Map(shape.clips.map(c => [c.name, c.loop]))
    for (const c of gltf.animations) {
      const a = this.mixer.clipAction(c)
      if (!this.loops.get(c.name)) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true }
      a.enabled = true; a.setEffectiveWeight(0); a.play()
      this.actions.set(c.name, a); this.weights.set(c.name, 0)
    }
    this.faces = []
    gltf.scene.traverse(o => { if (o.morphTargetDictionary && o.visible) this.faces.push([o, Object.fromEntries(Object.entries(o.morphTargetDictionary).map(([k, v]) => [k.split('.').pop(), v]))]) })
    this.loop('idle', 0)
  }
  loop(clip, fade = 0.25) { this.rest = clip; this.onceLeft = -1; this.to(clip, fade) }
  once(clip, fade = 0.18) { this.to(clip, fade); this.onceLeft = Math.max(0.05, this.actions.get(clip).getClip().duration - 0.25) }
  to(clip, seconds) {
    this.fade = seconds
    if (this.current === clip && this.loops.get(clip)) return
    this.current = clip
    const a = this.actions.get(clip)
    a.reset(); a.timeScale = 1; a.play()
    if (seconds <= 0) for (const k of this.weights.keys()) this.weights.set(k, k === clip ? 1 : 0)
  }
  talk(s) { this.talkUntil = now + s }
  mood(expression, strength = 0.75, seconds = 3) { this.want = expression ? { [expression]: strength } : {}; this.moodUntil = now + seconds }
  update() {
    if (this.onceLeft > 0 && (this.onceLeft -= dt) <= 0) this.to(this.rest, 0.3)
    let sum = 0
    const step = this.fade <= 0 ? 1 : dt / this.fade
    for (const [k, w] of this.weights) { const v = towards(w, k === this.current ? 1 : 0, step); this.weights.set(k, v); sum += v }
    for (const [k, w] of this.weights) { const a = this.actions.get(k); a.enabled = w > 0; a.setEffectiveWeight(sum > 0 ? w / sum : 0) }
    this.mixer.update(dt)
    if (now > this.moodUntil) this.want = {}
    if (now > this.nextBlink) { this.blink = 1; this.nextBlink = now + 2.2 + Math.random() * 3.3 }
    this.blink = towards(this.blink, 0, dt * 6.5)
    const talking = now < this.talkUntil, noise = f => 0.5 + 0.25 * Math.sin(f) + 0.25 * Math.sin(f * 2.3 + 1.7)
    for (const name of this.shape.expressions) {
      let v = this.face[name] ?? 0
      if (name === 'blink') v = Math.sin(this.blink * Math.PI)
      else if (talking && name === 'talk') v += (0.15 + 0.65 * noise(now * 15) - v) * 0.5
      else if (talking && name === 'talk_round') v += (0.5 * noise(now * 11 + 3) - v) * 0.4
      else v = towards(v, this.want[name] ?? 0, dt * 4)
      this.face[name] = v
      for (const [o, at] of this.faces) if (name in at) o.morphTargetInfluences[at[name]] = v
    }
  }
  *walk(path, passed) {
    this.loop('walk', 0.2)
    const a = this.actions.get('walk'), base = this.shape.walk_speed, stride = a.getClip().duration * base / 2, at = this.root.position, turn = this.root.quaternion
    let since = 0, foot = 0
    for (let i = 1; i < path.length; i++) {
      for (;;) {
        const speed = base * (this.hurry ? 2.3 : 1.2), to = path[i].clone().sub(at).setY(0), left = to.length()
        a.timeScale = speed / base
        const heading = left > 1e-3 ? facing(to) : turn, step = speed * dt * clamp(1 - turn.angleTo(heading) / rad(110), 0.12, 1)
        if (left <= Math.max(step, i < path.length - 1 ? 0.35 : 0.02)) break
        turn.rotateTowards(heading, rad(260) * dt * (this.hurry ? 2 : 1))
        at.addScaledVector(to, step / left)
        if ((since += step) > stride) { since = 0; sound('step_' + (foot++ % 3 + 1)) }
        yield
      }
      passed?.(i)
    }
    at.copy(path.at(-1))
  }
  *turn(to, seconds) {
    this.loop('idle')
    const from = this.root.quaternion.clone()
    for (let t = 0; t < 1; t += dt / seconds) { this.root.quaternion.slerpQuaternions(from, to, smooth(t)); yield }
    this.root.quaternion.copy(to)
  }
}

const point = id => V(layout.points.find(p => p.id === id).position)
const way = inwards => { const w = ['door_out', 'door_in', 'aisle', 'customer'].map(point); return inwards ? w : w.reverse() }
let customer = null, door = 0, doorTarget = 0, drawer = 0, drawerTarget = 0, doorClosed, drawerClosed
const once = id => { let done = false; return () => { if (!done) { done = true; bridge.Done(id) } } }

async function enter(e) {
  const arrived = once(e.done)
  let view
  try {
    const [gltf] = await Promise.all([load('characters/' + e.customer), product(e.product, 0)])
    look.dress(gltf.scene)
    gltf.scene.traverse(o => { o.frustumCulled = false; if (o.isMesh) { o.castShadow = true; o.receiveShadow = true } })
    gltf.scene.traverse(o => { if (o.name.endsWith('_LOD1')) o.visible = false })
    await look.waiting()
    view = new Customer(gltf, people.get(e.customer))
  } catch (x) { console.error(x); showOnCounter(e, false); arrived(); return }
  customer = view
  run(arrive(e, view, arrived))
}

function* arrive(e, view, arrived) {
  const path = way(true)
  view.root.position.copy(path[0]); view.root.quaternion.copy(facing(path[1].clone().sub(path[0])))
  scene.add(view.root)
  doorTarget = 1
  sound('door_bell')
  yield* wait(0.3)
  yield* view.walk(path, i => { if (i === 2) doorTarget = 0 })
  view.arrived = true
  yield* view.turn(facing(new THREE.Vector3(0, 0, -1)), view.hurry ? 0.15 : 0.35)
  if (e.sells) {
    view.once('present')
    yield* wait(view.hurry ? 0.4 : 0.75)
    showOnCounter(e, true)
    sound('item_place')
    yield* wait(0.35)
  } else {
    view.once('nod')
    showOnCounter(e, false)
    sound('item_place')
    yield* wait(0.45)
  }
  view.mood('smile', 0.6)
  view.talk(2.2)
  arrived()
}

function showOnCounter(e, slide) {
  clearCounter()
  counterUid = e.uid
  const ticket = ++counterTicket, p = products.get(e.product)
  if (!e.sells) refresh()
  product(p.id, 0).then(model => {
    if (ticket !== counterTicket) return
    // Long things lie across; small ones come in their box or on their stand and a little larger, so that they can be made out.
    const o = new THREE.Group(), longest = Math.max(p.size[0], p.size[1]), across = p.size[1] > 0.45, stand = across ? null : layout.stands[p.stand]
    const { item, stand: rest } = across ? { item: { at: new THREE.Vector3(), turn: euler(0, -p.yaw), scale: p.shelf_scale } } : arrange(p, stand, [0.6, 0.6, 0.6])
    put(model, item)
    o.add(model)
    if (stand) { const s = props.get(stand.prop).clone(true); put(s, rest); o.add(s) }
    counterItem = o
    o.scale.setScalar(across ? Math.min(1, 0.8 / longest) : clamp(0.17 / (longest * item.scale), 1, 1.8))
    o.quaternion.copy(euler(0, 180 + (across ? 82 : 0)))
    o.visible = !inspected
    const to = point('item')
    o.position.copy(to)
    scene.add(o)
    if (slide) run(function* () {
      const from = point('item_customer')
      for (let t = 0; t < 1; t += dt / 0.32) { if (ticket !== counterTicket) return; o.position.lerpVectors(from, to, smooth(t)); yield }
      if (ticket === counterTicket) o.position.copy(to)
    }())
  }, console.error)
}

function clearCounter() { counterTicket++; counterUid = null; if (counterItem) scene.remove(counterItem); counterItem = null }

function react(r) {
  const v = customer
  if (!v) return
  v.talk(1.6)
  if (r.kind !== 'FinalOffer') v.loop(r.final ? 'arms_crossed' : 'idle')
  switch (r.kind) {
    case 'Insulted': v.once('angry'); v.mood('angry', 0.9); break
    case 'FinalOffer': v.loop('arms_crossed'); v.mood('angry', 0.4, 6); break
    case 'BluffFailed': v.once('shake_head'); v.mood('angry', 0.5); break
    case 'DefectAccepted': v.once('nod'); v.mood('worried', 0.8); break
    case 'BluffWorked': v.once('talk_point'); v.mood('surprised', 0.7, 1.6); break
    case 'QualityAccepted': v.once('nod'); v.mood('smile', 0.8); break
    case 'SmallTalk': v.once('happy'); v.mood('smile', 1, 4); break
    default: v.once(r.variant % 2 === 0 ? 'talk' : 'talk_point'); v.mood(r.mood < 40 ? 'angry' : null, 0.3)
  }
}

function leave(e) {
  const view = customer, gone = once(e.done)
  customer = null
  if (!view) { clearCounter(); refresh(); gone(); return }
  run(depart(e, view, gone))
}

function* depart(e, view, gone) {
  view.arrived = false
  view.loop('idle')
  if (e.result === 'deal') {
    view.mood('smile', 1, 5)
    view.once('handshake')
    drawerTarget = 1
    const money = props.get('cash_bundle').clone(true)
    money.quaternion.copy(euler(0, 24))
    scene.add(money)
    const item = point('item'), theirs = point('item_customer'), mineCash = item.clone().add(V([0.26, 0, -0.1])), theirCash = theirs.clone().add(V([0.2, -0.06, 0]))
    const stays = e.sells || e.stays // a pledge that is extended stays although the customer pays
    const goal = stays ? item.clone().add(V([0, 0.02, -0.3])) : theirs
    for (let t = 0; t < 1; t += dt / 0.55) {
      const k = smooth(t)
      money.position.lerpVectors(e.sells ? mineCash : theirCash, e.sells ? theirCash : mineCash, k)
      counterItem?.position.lerpVectors(item, goal, k)
      yield
    }
    if (!stays) view.once('take')
    yield* wait(0.55)
    scene.remove(money)
    drawerTarget = 0
  } else {
    const cross = ['walkout', 'false_accusation', 'fake_exposed', 'fake_called'].includes(e.result)
    view.mood(cross ? 'angry' : 'worried', 0.9, 5)
    view.once(cross ? 'angry' : 'shake_head')
    yield* wait(cross ? 1.1 : 0.8)
  }
  clearCounter()
  refresh()
  const leaving = { view }
  walkers.add(leaving)
  yield* view.walk(way(false), i => { if (i === 1) doorTarget = 1; if (i === 2) gone() })
  walkers.delete(leaving)
  gone()
  doorTarget = 0
  sound('door_close')
  scene.remove(view.root)
  view.mixer.stopAllAction()
  view.root.traverse(o => { o.geometry?.dispose(); o.skeleton?.dispose() })
  if (customer?.shape.id !== view.shape.id) look.forget(view.shape.id)
}
const walkers = new Set()

// ---------------------------------------------------------------- inspection

let inspected = null, inspectedLow = null, inspectedShape = null, stageTicket = 0, veilNow = 0, veilTarget = 0
const orbit = new THREE.Quaternion(), ray = new THREE.Raycaster()

function inspect(id) {
  endInspection()
  const ticket = ++stageTicket, p = products.get(id)
  rig.show('inspection')
  veilTarget = 0.9
  if (counterItem) counterItem.visible = false
  inspectedShape = p
  stage.position.copy(V(layout.cameras.find(c => c.id === 'inspection').landscape.look))
  orbit.copy(euler(0, 180)).multiply(euler(p.tilt > 0 ? 74 : 8, 0)).multiply(euler(0, -p.yaw))
  stage.quaternion.copy(orbit)
  Promise.all([product(id, 0), product(id, 1)]).then(([o, low]) => {
    if (ticket !== stageTicket) return
    inspected = new THREE.Group(); inspectedLow = low
    low.visible = false
    inspected.add(o, low)
    const s = 0.44 / Math.hypot(...p.size)
    inspected.scale.setScalar(s); inspected.position.set(0, -p.size[2] / 2 * s, 0)
    o.traverse(m => { m.renderOrder = 10; if (m.isMesh) { m.castShadow = false; m.receiveShadow = false } })
    stage.add(inspected)
  }, console.error)
}

function endInspection() {
  stageTicket++
  veilTarget = 0
  if (inspected) stage.remove(inspected)
  inspected = null
  if (counterItem) counterItem.visible = true
  if (customer) { customer.loop('idle'); customer.mood(null) }
}

function drag([dx, dy]) {
  const turn = (axis, a) => orbit.premultiply(new THREE.Quaternion().setFromAxisAngle(axis.applyQuaternion(camera.quaternion), rad(a)))
  turn(new THREE.Vector3(1, 0, 0), dy * 220)
  turn(new THREE.Vector3(0, 1, 0), dx * 220)
  stage.quaternion.copy(orbit)
}

function spot(check) {
  const h = inspected && inspectedShape.hotspots.find(x => x.check === check)
  if (!h) return null
  stage.updateMatrixWorld(true)
  return inspected.localToWorld(V(h.position))
}

function focus(check) {
  const world = spot(check)
  if (!world) return
  const p = inspectedShape, s = inspected.scale.x, local = stage.worldToLocal(world.clone())
  const n = new THREE.Vector3(local.x / (p.size[0] * s), local.y / (p.size[2] * s), local.z / (p.size[1] * s)), top = Math.max(Math.abs(n.x), Math.abs(n.y), Math.abs(n.z))
  for (const k of ['x', 'y', 'z']) if (Math.abs(n[k]) <= top * 0.9) n[k] *= 0.25
  const face = n.normalize().applyQuaternion(orbit), eye = camera.position.clone().sub(stage.position).normalize()
  if (face.dot(eye) < 0.45) orbit.premultiply(new THREE.Quaternion().setFromUnitVectors(face, eye.clone().lerp(face, 0.12).normalize()))
}

const hidden = [0, 0, 0]
export function hotspot(check) {
  const world = spot(check)
  if (!world) return hidden
  const v = world.clone().project(camera), at = [1, (v.x + 1) / 2, (1 - v.y) / 2]
  if (v.z > 1 || at[1] < 0 || at[1] > 1 || at[2] < 0 || at[2] > 1) return [0, at[1], at[2]]
  const far = world.distanceTo(camera.position)
  ray.set(camera.position, world.sub(camera.position).normalize())
  const hit = ray.intersectObject(inspectedLow, true)[0]
  return [!hit || far - hit.distance < 0.035 ? 1 : 0, at[1], at[2]]
}

/** What was tapped. Boxes stand in for the exact shapes, so that a ring is as easy to tap as a guitar. */
export function pick(x, y) {
  if (customer && !customer.arrived) { customer.hurry = true; return '' }
  if (inspected) return ''
  ray.setFromCamera(new THREE.Vector2(x * 2 - 1, 1 - y * 2), camera)
  let best = '', near = Infinity
  const test = (box, id, matrix) => {
    const r = ray.ray.clone()
    if (matrix) r.applyMatrix4(matrix.clone().invert())
    if (box.containsPoint(r.origin)) return
    const at = r.intersectBox(box, new THREE.Vector3())
    if (!at) return
    if (matrix) at.applyMatrix4(matrix)
    const d = at.distanceTo(ray.ray.origin)
    if (d < near) { near = d; best = id }
  }
  for (const [uid, s] of shown) test(s.area, 'item:' + uid, s.root.matrixWorld)
  if (counterItem) test(new THREE.Box3().setFromObject(counterItem), 'item:' + counterUid)
  if (customer) test(new THREE.Box3().setFromCenterAndSize(customer.root.position.clone().setY(0.95), new THREE.Vector3(0.64, 1.9, 0.64)), 'customer')
  for (const [id, box] of solids) test(box, id)
  return best
}
const solids = []

// ---------------------------------------------------------------- orders from the game

export function order(what, data) {
  const d = JSON.parse(data)
  switch (what) {
    case 'camera': rig.show(d); break
    case 'frame': rig.frame = d; break
    case 'refresh': refresh(); break
    case 'enter': enter(d); break
    case 'leave': leave(d); break
    case 'react': react(d); break
    case 'think': if (customer) { customer.loop('think'); customer.mood('worried', 0.35, 8) } break
    case 'inspect': inspect(d); break
    case 'inspect_end': endInspection(); break
    case 'orbit': drag(d); break
    case 'zoom': rig.zoom *= d; break
    case 'focus': focus(d); break
    case 'calm': rig.calm = d; break
  }
}

// ---------------------------------------------------------------- picture quality

const levels = [{ ratio: 1, shadows: false, samples: 2 }, { ratio: 1.5, shadows: true, samples: 4 }, { ratio: 2, shadows: true, samples: 4 }]
let auto = true, level = 2, slow = 0, frames = 0, stalls = 0, fast = true
export function quality(name, high) {
  auto = name === 'auto'; fast = high
  if (!auto) use(name === 'low' ? 0 : 2)
}
function use(l) {
  level = l
  if (!renderer) return
  renderer.setPixelRatio(coarse ?? Math.min(devicePixelRatio, levels[l].ratio))
  film.resize(coarse ? 0 : levels[l].samples)
  if (key.castShadow !== levels[l].shadows) key.castShadow = levels[l].shadows
}
/**
 * Three seconds below 28 pictures a second lower the quality by one step. One picture that takes over half a second is loading or coming back to
 * the app and does not count, but three in a row are a phone that cannot keep up at all.
 */
function watch(ms) {
  if (!auto || level === 0 || document.hidden) { stalls = 0; return }
  if (ms > 500) {
    if (++stalls < 3) return
    lower()
    stalls = slow = frames = 0
    return
  }
  stalls = 0
  slow += ms; frames++
  if (slow < 3000) return
  if (frames / slow * 1000 < 28) lower()
  slow = frames = 0
}
/** What this phone could keep up with is where the next start begins. Otherwise a slow phone would go through its slowest pictures every time. */
function lower() {
  use(level - 1)
  remember(level, 0)
}
const remember = (l, starts) => { try { localStorage.setItem('pse.level', `${l} ${starts}`) } catch { /* then it is found out again */ } }
/** Every fifth start tries one step more: the phone may only have been hot or short of battery. */
function remembered() {
  const [l, starts] = (localStorage.getItem('pse.level') ?? '2 0').split(' ').map(Number)
  if (!(l >= 0 && l < 2)) return 2
  const next = starts < 4 ? [l, starts + 1] : [l + 1, 0]
  remember(...next)
  return next[0]
}
/** Tests without a graphics card draw fewer pixels. */
let coarse = null
export function ratio(r) { coarse = r; use(level) }
export const info = () => ({ level, calls: film.seen?.calls, triangles: film.seen?.triangles, view: rig.shot?.id, customer: customer?.shape.id ?? null, arrived: !!customer?.arrived, shown: shown.size })

// ---------------------------------------------------------------- start and every frame

export async function start(canvas, progress, play) {
  sound = play
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  renderer.toneMapping = THREE.CustomToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera()
  look = new Look(); film = new Film(renderer)
  look.scene = scene
  const all = [look.load(renderer), json('data/shop_layout.json'), json('data/products.json'), json('data/characters.json'), load('shop/shop'), load('shop/props')]
  let done = 0
  all.forEach(p => p.then(() => progress(++done / (all.length + 1))))
  const [, l, p, c, shop, small] = await Promise.all(all)
  layout = l
  p.products.forEach(x => products.set(x.id, x))
  c.characters.forEach(x => people.set(x.id, x))
  for (const o of [...shop.scene.children]) {
    set.set(o.name, o)
    look.dress(o, o.name)
    const cast = !/^window_glass|^street$|^facade$/.test(o.name)
    o.traverse(m => { if (m.isMesh) { m.castShadow = cast && !m.material.transparent; m.receiveShadow = true; m.renderOrder = m.material.transparent ? 1 : 0 } })
  }
  scene.add(shop.scene)
  for (const o of [...small.scene.children]) { look.dress(o); o.position.set(0, 0, 0); o.traverse(m => { if (m.isMesh) m.castShadow = true }); props.set(o.name, o); small.scene.remove(o) }
  shop.scene.updateMatrixWorld(true)
  for (const [id, ...names] of [['storage', 'door_storage', 'storage_room'], ['bench', 'up_bench_0'], ['office', 'office']]) for (const n of names) if (set.has(n)) solids.push([id, new THREE.Box3().setFromObject(set.get(n))])
  scene.background = look.sky
  scene.backgroundRotation.y = Math.PI
  stock = new THREE.Group(); stage = new THREE.Group(); scene.add(stock, stage)
  doorClosed = set.get('door_leaf').quaternion.clone(); drawerClosed = set.get('register_drawer').position.clone()

  const k = layout.lights.find(x => x.name === 'key')
  key = new THREE.SpotLight(k.color, look.light.key_intensity * Math.PI, k.range, rad(k.angle / 2), 0.45, 2)
  key.position.copy(V(k.at)); key.target.position.copy(V(k.look))
  key.castShadow = true
  key.shadow.mapSize.setScalar(1024); key.shadow.camera.near = 0.25; key.shadow.camera.far = k.range; key.shadow.bias = -0.0015; key.shadow.normalBias = 0.012; key.shadow.intensity = 0.9
  scene.add(key, key.target)

  // Counted as solid, so that it is drawn after the shop and before the thing in the player's hands, at whatever distance.
  veil = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(0.035, 0.075, 0.062, THREE.SRGBColorSpace), opacity: 0, depthWrite: false, depthTest: false, toneMapped: false, blending: THREE.CustomBlending }))
  veil.position.z = -1.56; veil.renderOrder = 5; veil.visible = false
  camera.add(veil); scene.add(camera)
  rig = new Rig()
  layout.cameras.forEach(s => rig.shots.set(s.id, s))
  use(remembered())
  await look.waiting()
  progress(1)
}

/** Connects the exported functions of the C# side. */
export const connect = b => { bridge = b }

let last = 0
export function resize(w, h) { renderer.setSize(w, h, false); film.resize(coarse ? 0 : levels[level].samples) }
/** False when this picture is skipped to save battery. */
export function due(ms) { return fast || ms - last > 30 }
export function frame(ms, w, h) {
  const real = ms - last
  last = ms
  watch(real)
  // A slow phone shows fewer pictures, but time in the shop goes on: up to a second is caught up in small steps.
  const passed = Math.min(1, real / 1000), steps = Math.max(1, Math.ceil(passed * 10))
  dt = passed / steps
  for (let i = 0; i < steps; i++) step(w, h)
  film.render(scene, camera)
}
function step(w, h) {
  now += dt
  for (const g of [...tasks]) if (g.next().done) tasks.delete(g)
  customer?.update()
  for (const l of walkers) l.view.update()
  if (door !== doorTarget) { door = towards(door, doorTarget, dt * (doorTarget > 0 ? 2.4 : 1.3)); set.get('door_leaf').quaternion.copy(doorClosed).multiply(euler(0, 84 * smooth(door))) }
  if (drawer !== drawerTarget) { drawer = towards(drawer, drawerTarget, dt * 5); set.get('register_drawer').position.copy(drawerClosed).z -= 0.17 * drawer }
  if (inspected) stage.quaternion.slerp(orbit, 1 - Math.exp(-9 * dt))
  veilNow = towards(veilNow, veilTarget, dt * 3.5)
  veil.visible = veilNow > 0; veil.material.opacity = veilNow
  look.settle(1 - Math.exp(-5 * dt))
  rig.update(w, h)
}
