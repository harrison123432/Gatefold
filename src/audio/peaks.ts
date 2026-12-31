/** Squeezes a song into 180 loudness steps for the waveform bar. */
export function peaksOf(d: Float32Array, n = 180): number[] {
  const size = Math.floor(d.length / n), out: number[] = [];
  for (let i = 0; i < n; i++) { let s = 0; for (let j = i * size; j < (i + 1) * size; j += 8) s += d[j] * d[j]; out.push(Math.sqrt((s * 8) / size)); }
  const max = Math.max(...out) || 1;
  return out.map((v) => Math.round((v / max) * 100) / 100);
}
