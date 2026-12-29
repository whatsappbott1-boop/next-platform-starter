// AudioService.cs: eight voices, cross-faded music, shop ambience. Starts with the first touch, as browsers demand.
const buffers = new Map()
let ctx, wantMusic = true, wantSound = true, track = null, playing = [], ambience = null
const file = name => { if (!buffers.has(name)) buffers.set(name, fetch('assets/audio/' + name + '.ogg').then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b))); return buffers.get(name) }

export function unlock() {
  if (!ctx) { ctx = new AudioContext(); loop('ambience_shop', 0).then(a => { ambience = a }); if (track) { const t = track; track = null; music(t) } }
  if (ctx.state === 'suspended' && !document.hidden) ctx.resume()
}
export const pause = () => ctx?.suspend()

async function loop(name, volume) {
  const gain = new GainNode(ctx, { gain: volume }), source = new AudioBufferSourceNode(ctx, { buffer: await file(name), loop: true })
  source.connect(gain).connect(ctx.destination)
  source.start()
  return { name, source, gain, volume }
}

export async function play(name) {
  if (!wantSound || !ctx) return
  const buffer = await file(name), vary = /^(step|ui)_/.test(name)
  const source = new AudioBufferSourceNode(ctx, { buffer, playbackRate: vary ? 0.96 + Math.random() * 0.08 : 1 })
  source.connect(new GainNode(ctx, { gain: name.startsWith('step_') ? 0.3 : name.startsWith('voice_') ? 0.8 : 0.7 })).connect(ctx.destination)
  source.start()
}

export async function music(name) {
  if (track === name) return
  track = name
  if (!ctx) return
  const made = await loop(name, 0)
  playing.push(made)
}

export function configure(m, s) { wantMusic = m; wantSound = s }

export function tick(dt) {
  if (!ctx) return
  const step = dt * 0.5, to = (l, v) => { l.volume += Math.max(-step, Math.min(step, v - l.volume)); l.gain.gain.value = l.volume }
  for (const l of [...playing]) {
    const on = l.name === track
    to(l, on && wantMusic ? 0.42 : 0)
    if (!on && l.volume <= 0) { l.source.stop(); playing = playing.filter(x => x !== l) }
  }
  if (ambience) to(ambience, wantSound && track === 'music_shop' ? 0.35 : 0)
}
