export type RGB = [number, number, number];
export const toRgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
export const toHex = (c: readonly number[]) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
export const alpha = (hex: string, a: number) => `rgba(${toRgb(hex).join(',')},${a})`;
export const mix = (a: string, b: string, t: number) => { const x = toRgb(a), y = toRgb(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };

export function toHsv(hex: string): [number, number, number] {
  const [r, g, b] = toRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  const h = d === 0 ? 0 : max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, max ? d / max : 0, max];
}
export function fromHsv(h: number, s: number, v: number): string {
  const f = (n: number) => { const k = (n + h / 60) % 6; return (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255; };
  return toHex([f(5), f(3), f(1)]);
}
const lum = (hex: string) => {
  const [r, g, b] = toRgb(hex).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** WCAG contrast ratio, 1 to 21. */
export const contrast = (a: string, b: string) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
/** Moves a colour towards white or black until it reads against the background. */
export function readable(fg: string, bg: string, ratio = 4.5): string {
  const target = lum(bg) < 0.18 ? '#ffffff' : '#000000';
  for (let t = 0; t <= 1; t += 0.05) { const c = mix(fg, target, t); if (contrast(c, bg) >= ratio) return c; }
  return target;
}

const cache = new Map<string, Promise<string[]>>();
/** Three representative colours from a cover, most prominent first. Falls back to greys if the image can't be read. */
export function artPalette(src: string): Promise<string[]> {
  let p = cache.get(src);
  if (!p) { p = extract(src).catch(() => ['#26262e', '#4a4a58', '#17171c']); cache.set(src, p); if (cache.size > 200) cache.delete(cache.keys().next().value!); }
  return p;
}
async function extract(src: string) {
  const img = new Image();
  if (src.startsWith('http')) img.crossOrigin = 'anonymous';
  img.src = src;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = c.height = 40;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, 40, 40);
  const px = g.getImageData(0, 0, 40, 40).data;
  const bins = new Map<number, { n: number; c: RGB }>();
  for (let i = 0; i < px.length; i += 4) {
    const k = ((px[i] >> 5) << 6) | ((px[i + 1] >> 5) << 3) | (px[i + 2] >> 5);
    const b = bins.get(k) ?? { n: 0, c: [0, 0, 0] as RGB };
    b.n++; b.c[0] += px[i]; b.c[1] += px[i + 1]; b.c[2] += px[i + 2];
    bins.set(k, b);
  }
  const ranked = [...bins.values()]
    .map((b) => { const hex = toHex(b.c.map((v) => v / b.n)); const [, s, v] = toHsv(hex); return { hex, w: b.n * (0.25 + s * v) }; })
    .sort((a, b) => b.w - a.w);
  const out: string[] = [];
  const far = (a: string, b: string) => Math.hypot(...toRgb(a).map((v, i) => v - toRgb(b)[i])) > 60;
  for (const r of ranked) if (out.length < 3 && out.every((o) => far(o, r.hex))) out.push(r.hex);
  while (out.length < 3) out.push(mix(out[0] ?? '#26262e', '#000000', 0.35 * out.length));
  return out;
}
