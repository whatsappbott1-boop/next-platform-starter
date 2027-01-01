// Writes every sound of the game from code: no samples, no licenses.
// Usage: npm run audio   (needs ffmpeg for the music, which is stored as AAC)
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const OUT = new URL('../assets/audio/', import.meta.url);
const TAU = Math.PI * 2;

/** The same noise on every run, so the files only change when the code does. */
function createNoise(seed) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2147483648 - 1;
  };
}

function wav(samples, rate) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((value, index) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, value)) * 32767), index * 2));
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}

const midi = (note) => 440 * 2 ** ((note - 69) / 12);

/** Adds a sound to a buffer. With `loop` the tail runs on at the beginning, so the seam is silent. */
function add(buffer, rate, start, length, gain, sound, loop = false) {
  const first = Math.round(start * rate);
  const count = Math.round(length * rate);
  for (let i = 0; i < count; i += 1) {
    const at = first + i;
    if (at >= buffer.length && !loop) return;
    // A few milliseconds of fade on both ends: no clicks.
    const edge = Math.min(1, i / (rate * 0.003), (count - i) / (rate * 0.006));
    buffer[at % buffer.length] += sound(i / rate) * gain * edge;
  }
}

// ── Instruments ─────────────────────────────────────────────────────────────
const marimba = (f) => (t) => Math.exp(-t * 9) * Math.sin(TAU * f * t) + 0.35 * Math.exp(-t * 26) * Math.sin(TAU * f * 3.9 * t);
const bell = (f) => (t) => Math.exp(-t * 4.5) * (Math.sin(TAU * f * t) + 0.4 * Math.sin(TAU * f * 2.01 * t) * Math.exp(-t * 4));
const piano = (f) => (t) =>
  Math.exp(-t * 1.6) * (Math.sin(TAU * f * t) + 0.28 * Math.sin(TAU * f * 2 * t) * Math.exp(-t * 3)) * (1 + 0.12 * Math.sin(TAU * 4.6 * t));
const bass = (f) => (t) => Math.exp(-t * 2.6) * (Math.sin(TAU * f * t) + 0.22 * Math.sin(TAU * f * 2 * t) + 0.08 * Math.sin(TAU * f * 3 * t));
const thump = (from, to, fall) => (t) => Math.exp(-t * fall) * Math.sin(TAU * (to * t + ((from - to) / 40) * (1 - Math.exp(-t * 40))));
/** Noise without the harsh top: every sample is pulled towards the one before. */
const hush = (seed, soft, fall) => {
  const noise = createNoise(seed);
  let last = 0;
  return (t) => {
    last += (noise() - last) * soft;
    return last * Math.exp(-t * fall);
  };
};

// ── Effects ─────────────────────────────────────────────────────────────────
const RATE = 22050;
const effects = {
  tap: [0.09, (b) => add(b, RATE, 0, 0.08, 0.5, (t) => Math.exp(-t * 70) * Math.sin(TAU * 1150 * t))],
  paper: [0.2, (b) => {
    add(b, RATE, 0, 0.1, 0.9, hush(7, 0.35, 34));
    add(b, RATE, 0.07, 0.12, 0.7, hush(11, 0.45, 30));
  }],
  stamp: [0.3, (b) => {
    add(b, RATE, 0, 0.28, 0.95, thump(190, 70, 17));
    add(b, RATE, 0, 0.07, 0.8, hush(3, 0.3, 60));
  }],
  correct: [0.7, (b) => [76, 81, 88].forEach((note, i) => add(b, RATE, i * 0.085, 0.5, 0.42, marimba(midi(note))))],
  wrong: [0.6, (b) => [[58, 0], [52, 0.15]].forEach(([note, at]) => {
    add(b, RATE, at, 0.42, 0.55, marimba(midi(note)));
    add(b, RATE, at, 0.3, 0.2, marimba(midi(note + 1)));
  })],
  coin: [0.6, (b) => [88, 93].forEach((note, i) => add(b, RATE, i * 0.07, 0.5, 0.34, bell(midi(note))))],
  chime: [1.9, (b) => [79, 76, 72].forEach((note, i) => add(b, RATE, i * 0.34, 1.2, 0.36, bell(midi(note))))],
  finish: [1.5, (b) => [72, 76, 79, 84].forEach((note, i) => add(b, RATE, i * 0.11, i === 3 ? 1.1 : 0.6, 0.34, marimba(midi(note))))],
};
// ── Voices: mumbling with real vowels and no words ──────────────────────────
// The first two resonances of the mouth make the vowel. Everything else is melody.
const VOWELS = { a: [760, 1250], e: [480, 1850], i: [320, 2250], o: [470, 900], u: [350, 760] };
function syllable(f, vowel, next, bend) {
  let phase = 0;
  let last = 0;
  return (t) => {
    const along = Math.min(1, t / 0.13);
    // The pitch slides a little and trembles: a machine would hold it.
    phase += TAU * f * (1 + bend * along + 0.012 * Math.sin(TAU * 6 * t)) * (t - last);
    last = t;
    let sum = 0;
    for (let k = 1; k * f < 3200; k += 1) {
      const resonance = [0, 1].reduce((total, i) => {
        const center = VOWELS[vowel][i] + (VOWELS[next][i] - VOWELS[vowel][i]) * along * 0.6;
        return total + (i === 0 ? 1 : 0.45) * Math.exp(-(((k * f - center) / (110 + center * 0.12)) ** 2));
      }, 0.05 / k);
      sum += resonance * Math.sin(k * phase);
    }
    // Soft lips at the start, a breath at the end.
    return sum * Math.min(1, t / 0.022) * Math.exp(-t * 5);
  };
}
// Semitones above the voice, vowel and length of every syllable. Questions of taste, like all speech.
const PHRASES = {
  short: [[2, 'a', 0.13], [4, 'o', 0.1], [0, 'e', 0.17]],
  long: [[0, 'o', 0.1], [3, 'a', 0.13], [1, 'i', 0.09], [5, 'e', 0.14], [2, 'u', 0.1], [3, 'a', 0.1], [-2, 'o', 0.2]],
};
const SPEAKERS = [[46, 0], [52, 1], [58, 2], [63, 3]];
SPEAKERS.forEach(([note, turn], index) => {
  for (const [length, phrase] of Object.entries(PHRASES)) {
    // Everybody starts at another syllable, so that four people do not say the same thing.
    const own = phrase.map((_, i) => phrase[(i + turn) % phrase.length]);
    const seconds = own.reduce((sum, [, , time]) => sum + time, 0) + 0.08;
    effects[`voice${index + 1}${length}`] = [seconds, (b) => {
      let at = 0;
      own.forEach(([step, vowel, time], i) => {
        const next = own[(i + 1) % own.length][1];
        add(b, RATE, at, time + 0.05, 0.3, syllable(midi(note + step), vowel, next, i === own.length - 1 ? -0.08 : 0.03));
        at += time;
      });
      // All of them equally loud, and quieter than the stamp.
      const loudest = b.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
      b.forEach((value, i) => { b[i] = (value / loudest) * 0.3; });
    }];
  }
});

for (const [name, [seconds, draw]] of Object.entries(effects)) {
  const buffer = new Float64Array(Math.round(seconds * RATE));
  draw(buffer);
  writeFileSync(new URL(`${name}.wav`, OUT), wav([...buffer], RATE));
}

// ── Music: sixteen bars of departure-lounge bossa ───────────────────────────
const MUSIC_RATE = 32000;
const BEAT = 60 / 104;
const CHORDS = [
  [48, [64, 67, 71, 74]], // Cmaj9
  [45, [64, 67, 72, 76]], // Am7
  [50, [65, 69, 72, 76]], // Dm9
  [43, [65, 69, 71, 76]], // G13
  [52, [67, 71, 74, 78]], // Em9
  [45, [67, 73, 76, 79]], // A7
  [50, [65, 69, 72, 77]], // Dm7
  [43, [65, 68, 71, 74]], // G7b9
];
// [bar, beat, note, length in beats]: an answer after every question, and room to breathe.
const MELODY = [
  [0, 1.5, 79, 1], [0, 2.5, 76, 0.5], [0, 3, 74, 1.5], [1, 1, 72, 0.5], [1, 1.5, 76, 1.5],
  [2, 1.5, 77, 1], [2, 2.5, 76, 0.5], [2, 3, 72, 1.5], [3, 1, 71, 0.5], [3, 1.5, 74, 2],
  [4, 1.5, 78, 1], [4, 2.5, 76, 0.5], [4, 3, 74, 1.5], [5, 1, 73, 0.5], [5, 1.5, 79, 1.5],
  [6, 0.5, 77, 0.5], [6, 1, 76, 0.5], [6, 1.5, 74, 1], [6, 3, 72, 1], [7, 1, 71, 2],
  [8, 1.5, 83, 1], [8, 2.5, 79, 0.5], [8, 3, 76, 1.5], [9, 1.5, 81, 1], [9, 2.5, 79, 1],
  [10, 1.5, 81, 1], [10, 2.5, 77, 0.5], [10, 3, 76, 1.5], [11, 1.5, 76, 1], [11, 2.5, 74, 1],
  [12, 1, 74, 0.5], [12, 1.5, 78, 1], [12, 3, 79, 1], [13, 1, 81, 0.5], [13, 1.5, 79, 1], [13, 3, 76, 1],
  [14, 0.5, 77, 0.5], [14, 1, 74, 0.5], [14, 1.5, 72, 1.5], [15, 1, 71, 0.5], [15, 1.5, 72, 2],
];
const BARS = 16;
const music = new Float64Array(Math.round(BARS * 4 * BEAT * MUSIC_RATE));
const play = (bar, beat, length, gain, sound) => add(music, MUSIC_RATE, (bar * 4 + beat) * BEAT, length * BEAT, gain, sound, true);
for (let bar = 0; bar < BARS; bar += 1) {
  const [root, chord] = CHORDS[bar % CHORDS.length];
  play(bar, 0, 1.6, 0.26, bass(midi(root - 12)));
  play(bar, 1.5, 0.5, 0.17, bass(midi(root - 5)));
  play(bar, 2, 1.5, 0.23, bass(midi(root - 5)));
  play(bar, 3.5, 0.5, 0.16, bass(midi(root - 12)));
  for (const [beat, gain] of [[0, 0.055], [1.5, 0.05], [3, 0.045]]) {
    for (const note of chord) play(bar, beat, 1.4, gain, piano(midi(note)));
  }
  for (let eighth = 0; eighth < 8; eighth += 1) {
    play(bar, eighth / 2, 0.2, eighth % 2 === 0 ? 0.05 : 0.09, hush(100 + eighth, 0.8, 55));
  }
}
for (const [bar, beat, note, length] of MELODY) play(bar, beat, Math.max(1.5, length + 0.5), 0.15, marimba(midi(note)));

const peak = music.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
const folder = mkdtempSync(join(tmpdir(), 'border-officer-audio-'));
try {
  const raw = join(folder, 'lounge.wav');
  writeFileSync(raw, wav([...music].map((value) => (value / peak) * 0.7), MUSIC_RATE));
  const target = new URL('lounge.m4a', OUT).pathname;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-c:a', 'aac', '-b:a', '72k', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', target]);
} finally {
  rmSync(folder, { recursive: true, force: true });
}
for (const name of [...Object.keys(effects).map((id) => `${id}.wav`), 'lounge.m4a']) {
  console.log(name.padEnd(14), `${(statSync(new URL(name, OUT)).size / 1024).toFixed(1)} KB`);
}
