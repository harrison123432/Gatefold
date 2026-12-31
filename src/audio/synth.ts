import { barLength, SONGS, songBars, songLength, songLines, type Song } from './songs';

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const SCALE = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
const random = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };

export interface Pcm { l: Float32Array; r: Float32Array; rate: number }
const SIZE = 2048;
type Shape = 'sine' | 'triangle' | 'saw' | 'square';
const tables = new Map<string, Float32Array>();
/** One cycle of a waveform with only the harmonics that fit below the sample rate, so high notes stay clean. */
function table(shape: Shape, harmonics: number): Float32Array {
  const n = shape === 'sine' ? 1 : 2 ** Math.floor(Math.log2(Math.max(1, Math.min(64, harmonics)))), key = shape + n;
  let t = tables.get(key);
  if (!t) {
    t = new Float32Array(SIZE + 1);
    for (let h = 1; h <= n; h++) {
      if (h % 2 === 0 && (shape === 'square' || shape === 'triangle')) continue;
      const a = shape === 'sine' ? 1 : shape === 'triangle' ? (0.81 / (h * h)) * (h % 4 === 1 ? 1 : -1) : shape === 'saw' ? 0.64 / h : 1.27 / h;
      for (let i = 0; i <= SIZE; i++) t[i] += a * Math.sin((2 * Math.PI * h * i) / SIZE);
    }
    tables.set(key, t);
  }
  return t;
}
/** Filter coefficients from the Audio EQ Cookbook. */
function biquad(type: 'lowpass' | 'bandpass' | 'highpass', f: number, q: number, rate: number) {
  const w = (2 * Math.PI * Math.min(f, rate * 0.45)) / rate, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
  const b = type === 'lowpass' ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : type === 'highpass' ? [(1 + c) / 2, -1 - c, (1 + c) / 2] : [al, 0, -al];
  return [b[0] / a0, b[1] / a0, b[2] / a0, (-2 * c) / a0, (1 - al) / a0];
}
function filter(src: Float32Array, out: Float32Array, gain: number, [b0, b1, b2, a1, a2]: number[]) {
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < src.length; i++) { const x = src[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; out[i] += y * gain; }
}

/**
 * Performs a song and returns finished audio. Written as plain sample maths, which is many times quicker
 * than scheduling a thousand Web Audio nodes and sounds the same in every browser.
 */
export async function renderSong(song: Song, rate: number, pause = () => new Promise<void>((r) => setTimeout(r))): Promise<Pcm> {
  const length = songLength(song), n = Math.ceil(length * rate), bar = barLength(song), beat = bar / 4, bars = songBars(song), rnd = random(song.seed);
  const scale = song.minor ? SCALE.minor : SCALE.major;
  const note = (deg: number) => song.root + scale[((deg % 7) + 7) % 7] + 12 * Math.floor(deg / 7);
  const chordAt = (b: number) => song.chords[Math.floor(b) % song.chords.length];
  const lines = songLines(song), sung = new Set<number>();
  lines.filter((x) => x.text).forEach((x) => { const b = Math.round(x.t / bar); sung.add(b).add(b + 1); });

  const l = new Float32Array(n), r = new Float32Array(n), send = new Float32Array(n);
  const mix = (bus: Float32Array, gain: number, wet: number, pan = 0) => {
    const gl = gain * Math.cos(((pan + 1) * Math.PI) / 4) * 1.41, gr = gain * Math.sin(((pan + 1) * Math.PI) / 4) * 1.41;
    for (let i = 0; i < n; i++) { const v = bus[i]; l[i] += v * gl; r[i] += v * gr; send[i] += v * gain * wet; }
  };
  const tone = (out: Float32Array, shape: Shape, midi: number, t: number, len: number, peak: number, attack: number, release: number, cents = 0, vibrato = 0) => {
    const f = hz(midi + cents / 100), tab = table(shape, (rate * 0.45) / f), step = (f * SIZE) / rate;
    const from = Math.floor(t * rate), count = Math.min(n - from, Math.floor((len + 0.02) * rate)), up = attack * rate, down = release * rate, vib = (2 * Math.PI * 5.1) / rate;
    let phase = (cents * 37 + 1000) % SIZE;
    for (let i = 0; i < count; i++) {
      const k = phase | 0, env = Math.min(1, i / up, (count - i) / down);
      out[from + i] += (tab[k] + (tab[k + 1] - tab[k]) * (phase - k)) * env * peak;
      phase += vibrato ? step * (1 + vibrato * Math.sin((from + i) * vib)) : step;
      if (phase >= SIZE) phase -= SIZE;
    }
  };

  // Pads: a slowly opening low-pass filter over held chords
  const pad = new Float32Array(n), glass = song.tone === 'glass';
  for (let b = 0; b < bars; b++) for (const d of [0, 2, 4, 6]) for (const det of [-7, 7]) tone(pad, glass ? 'triangle' : 'saw', note(chordAt(b) + d), b * bar, bar, glass ? 0.07 : 0.045, 0.35, 0.3, det);
  const [lo, hi] = { glass: [700, 2200], warm: [420, 1300], pluck: [500, 1500], wide: [800, 3000] }[song.tone];
  let y1 = 0, y2 = 0;
  for (let i = 0; i < n; i++) {
    const cut = lo + (hi - lo) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (bar * 8 * rate))), k = 1 - Math.exp((-2 * Math.PI * cut) / rate);
    y1 += k * (pad[i] - y1); y2 += k * (y1 - y2); pad[i] = y2;
  }
  mix(pad, 0.75, 0.7);
  await pause();

  // Bass
  const bass = new Float32Array(n);
  for (let b = 1; b < bars - 1; b++) {
    const low = note(chordAt(b)) - 24, m = low < 28 ? low + 12 : low;
    if (song.kit === 'drive') for (let i = 0; i < 8; i++) tone(bass, 'triangle', m + (i % 4 === 3 ? 12 : 0), b * bar + (i * beat) / 2, beat * 0.42, 0.34, 0.006, 0.08);
    else for (const [at, len] of song.kit === 'none' ? [[0, 3.8]] : [[0, 1.4], [1.5, 0.45], [2.5, 1.2]]) tone(bass, 'triangle', m, b * bar + at * beat, len * beat, 0.36, 0.015, 0.12);
  }
  mix(bass, 0.75, 0.05);

  // Arpeggio
  const arp = new Float32Array(n), pluck = song.tone === 'pluck';
  for (let b = 2; b < bars - 1; b++) for (let i = 0; i < 8; i++) {
    if (rnd() < (sung.has(b) ? 0.55 : 0.15)) continue;
    tone(arp, pluck ? 'square' : 'sine', note(chordAt(b) + [0, 2, 4, 7, 4, 2, 6, 4][(i + song.seed) % 8]) + 12, b * bar + (i * beat) / 2, beat * 0.6, pluck ? 0.035 : 0.09, 0.005, beat * 0.5);
  }
  mix(arp, 0.5, 0.8, 0.28);
  await pause();

  // Lead: one note for each word of the lyrics, shaped by three vowel-like filters
  const voice = new Float32Array(n), lead = new Float32Array(n), words = lines.flatMap((x) => x.words ?? []);
  const notes = words.length ? words : Array.from({ length: 34 }, (_, i) => ({ t: 2 * bar + i * beat * 2, d: beat * 1.9 }));
  let deg = 7;
  for (const w of notes) {
    const ch = chordAt(w.t / bar + 0.001), steps = [0, 2, 4, 7, 9].map((x) => x + ch).map((x) => (x > 11 ? x - 7 : x)).sort((a, b) => a - b);
    const near = steps.filter((x) => Math.abs(x - deg) <= 4), from = near.length ? near : steps;
    deg = from[Math.floor(rnd() * from.length)];
    if (words.length) for (const det of [-5, 6]) tone(voice, 'saw', note(deg), w.t, Math.max(0.16, w.d * 0.94), 0.4, 0.035, 0.09, det, 0.005);
    else tone(lead, 'sine', note(deg) + 12, w.t, w.d, 0.12, 0.02, w.d * 0.8);
  }
  if (words.length) for (const [f, q, g] of [[640, 5, 1], [1150, 7, 0.6], [2600, 8, 0.22]]) filter(voice, lead, g, biquad('bandpass', f, q, rate));
  mix(lead, 0.95, 0.9, -0.06);
  await pause();

  // Drums
  if (song.kit !== 'none') {
    const drums = new Float32Array(n), soft = song.kit === 'soft', noise = Float32Array.from({ length: rate }, () => rnd() * 2 - 1);
    const clap = new Float32Array(rate), hat = new Float32Array(rate);
    filter(noise, clap, 1.6, biquad('bandpass', 1700, 0.9, rate)); filter(noise, hat, 1, biquad('highpass', 7500, 0.8, rate));
    const hiss = (src: Float32Array, t: number, len: number, peak: number) => {
      const from = Math.floor(t * rate), off = Math.floor(rnd() * rate * 0.5), k = 6.5 / (len * rate), count = Math.min(n - from, len * rate);
      for (let i = 0; i < count; i++) drums[from + i] += src[off + i] * peak * Math.exp(-i * k);
    };
    const kick = (t: number) => {
      const from = Math.floor(t * rate), count = Math.min(n - from, 0.32 * rate); let ph = 0;
      for (let i = 0; i < count; i++) { const s = i / rate; ph += (2 * Math.PI * (44 + 90 * Math.exp(-s * 34))) / rate; drums[from + i] += Math.sin(ph) * 0.85 * Math.exp(-s * 13) * Math.min(1, i / 40); }
    };
    const swing = song.kit === 'dust' ? 0.09 : 0;
    for (let b = 2; b < bars - 2; b++) {
      const t0 = b * bar;
      (song.kit === 'drive' ? [0, 1, 2, 3] : song.kit === 'dust' ? [0, 1.75, 2.5] : [0, 2.5]).forEach((k) => kick(t0 + k * beat));
      [1, 3].forEach((k) => hiss(clap, t0 + k * beat, soft ? 0.14 : 0.19, soft ? 0.22 : 0.36));
      for (let i = 0; i < 8; i++) hiss(hat, t0 + (i / 2 + (i % 2) * swing) * beat, i % 2 ? 0.07 : 0.035, 0.07 + rnd() * 0.05);
    }
    mix(drums, 0.8, song.kit === 'dust' ? 0.12 : 0.05);
  }
  await pause();

  // Reverb: damped comb filters, then a diffuser, with slightly different lengths on each side
  for (const [out, spread] of [[l, 0], [r, 23]] as const) {
    const wet = new Float32Array(n);
    for (const d of [1557, 1617, 1491, 1422, 1277, 1356]) {
      const size = Math.round(((d + spread) * rate) / 44100), buf = new Float32Array(size); let at = 0, damp = 0;
      for (let i = 0; i < n; i++) { const v = buf[at]; damp = v * 0.7 + damp * 0.3; buf[at] = send[i] + damp * 0.86; wet[i] += v; if (++at === size) at = 0; }
    }
    for (const d of [556, 341]) { const size = Math.round(((d + spread) * rate) / 44100), buf = new Float32Array(size); let at = 0; for (let i = 0; i < n; i++) { const v = buf[at], x = wet[i]; buf[at] = x + v * 0.5; wet[i] = v - x * 0.5; if (++at === size) at = 0; } }
    for (let i = 0; i < n; i++) out[i] += wet[i] * 0.045;
    await pause();
  }

  // Soft limiting, an even loudness and a fade-out
  let sum = 0;
  for (let i = 0; i < n; i += 16) sum += l[i] * l[i];
  const gain = 0.2 / (Math.sqrt((sum * 16) / n) || 1), fade = Math.floor(bar * 1.2 * rate);
  for (let i = 0; i < n; i++) { const g = Math.min(1, (n - i) / fade); l[i] = Math.tanh(l[i] * gain) * 0.92 * g; r[i] = Math.tanh(r[i] * gain) * 0.92 * g; }
  return { l, r, rate };
}

export function toWav(b: Pcm): Blob {
  const n = b.l.length, ch = [b.l, b.r], v = new DataView(new ArrayBuffer(44 + n * 4));
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, b.rate, true); v.setUint32(28, b.rate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 4, true);
  const pcm = new Int16Array(v.buffer, 44);
  for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) pcm[i * 2 + c] = Math.max(-1, Math.min(1, ch[c][i])) * 32767;
  return new Blob([v.buffer], { type: 'audio/wav' });
}

/** Loudness outline for the waveform seek bar. */
export function peaksOf(d: Float32Array, n = 180): number[] {
  const size = Math.floor(d.length / n), out: number[] = [];
  for (let i = 0; i < n; i++) { let s = 0; for (let j = i * size; j < (i + 1) * size; j += 8) s += d[j] * d[j]; out.push(Math.sqrt((s * 8) / size)); }
  const max = Math.max(...out) || 1;
  return out.map((v) => Math.round((v / max) * 100) / 100);
}

const cache = new Map<string, Promise<{ url: string; peaks: number[] }>>();
export function demoAudio(id: string, rate: number) {
  const key = `${id}@${rate}`;
  let hit = cache.get(key);
  if (!hit) {
    const song = SONGS.find((s) => `demo:${s.id}` === id)!;
    hit = renderSong(song, rate).then((b) => ({ url: URL.createObjectURL(toWav(b)), peaks: peaksOf(b.l) }));
    hit.catch(() => cache.delete(key));
    cache.set(key, hit);
    // Keep only a few finished songs in memory.
    if (cache.size > 5) { const old = cache.keys().next().value!; cache.get(old)!.then((x) => setTimeout(() => URL.revokeObjectURL(x.url), 180_000)).catch(() => {}); cache.delete(old); }
  }
  return hit;
}
