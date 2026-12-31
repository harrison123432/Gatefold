import { alpha } from '../theme/color';

/** One frame of an effect. `t` is seconds of animation time, `level` is loudness from 0 to 1. */
export interface Frame { g: CanvasRenderingContext2D; w: number; h: number; t: number; colors: string[]; amount: number; angle: number; level: number; bins: Uint8Array | null }
type Effect = { scale: number; draw(f: Frame): void };
const rand = (i: number) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

export const EFFECTS: Record<'aurora' | 'particles' | 'ribbons' | 'visualiser', Effect> = {
  // Drawn tiny and scaled up, which gives a soft blur for almost no work.
  aurora: { scale: 0.08, draw({ g, w, h, t, colors, amount, angle, level }) {
    const n = 5, r0 = Math.max(w, h) * (0.32 + amount * 0.28) * (1 + level * 0.35);
    for (let i = 0; i < n; i++) {
      const p = t * (0.12 + rand(i) * 0.12) + i * 2.1, sway = 0.18 + amount * 0.24;
      const along = Math.sin(p) * sway, across = Math.cos(p * 0.8 + i) * sway * 0.6;
      const x = w * (rand(i + 9) * 0.8 + 0.1) + (Math.cos(angle) * along - Math.sin(angle) * across) * w;
      const y = h * (rand(i + 20) * 0.8 + 0.1) + (Math.sin(angle) * along + Math.cos(angle) * across) * h;
      const r = r0 * (0.7 + rand(i + 3) * 0.5), c = colors[i % colors.length], grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, alpha(c, 0.75)); grad.addColorStop(0.5, alpha(c, 0.28)); grad.addColorStop(1, alpha(c, 0));
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
    }
  } },
  particles: { scale: 1, draw({ g, w, h, t, colors, amount, angle, level }) {
    const n = Math.round((25 + amount * 150) * Math.min(1, (w * h) / 900000 + 0.35));
    for (let i = 0; i < n; i++) {
      const depth = 0.3 + rand(i) * 0.7, v = t * 14 * depth;
      const x = (((rand(i + 100) * w + Math.cos(angle) * v + Math.sin(t * 0.3 + i) * 8) % w) + w) % w;
      const y = (((rand(i + 200) * h + Math.sin(angle) * v + Math.cos(t * 0.25 + i) * 8) % h) + h) % h;
      g.globalAlpha = (0.25 + 0.55 * depth) * (0.6 + 0.4 * Math.sin(t * 0.8 + i * 1.7));
      g.fillStyle = colors[i % colors.length];
      g.beginPath(); g.arc(x, y, depth * 2.1 * (1 + level * 1.6), 0, 7); g.fill();
    }
    g.globalAlpha = 1;
  } },
  ribbons: { scale: 0.75, draw({ g, w, h, t, colors, amount, angle, level }) {
    g.save(); g.translate(w / 2, h / 2); g.rotate(angle);
    const L = Math.hypot(w, h) / 2, lines = 22, amp = h * (0.07 + amount * 0.16) * (1 + level * 0.9);
    g.lineWidth = 1.4;
    for (let i = 0; i < lines; i++) {
      const k = i / lines;
      g.strokeStyle = alpha(colors[i % colors.length], 0.15 + 0.6 * Math.sin(k * Math.PI)); g.beginPath();
      for (let x = -L; x <= L; x += 14) {
        const u = x / L, y = Math.sin(u * 3.1 + t * 0.35 + k * 1.9) * amp + Math.sin(u * 5.3 - t * 0.22 + k * 3) * amp * 0.45 + (k - 0.5) * h * 0.32 * (0.5 + 0.5 * Math.cos(u * 2 + t * 0.15));
        if (x === -L) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
    g.restore();
  } },
  visualiser: { scale: 0.75, draw({ g, w, h, t, colors, amount, bins }) {
    const n = Math.max(24, Math.min(80, Math.floor(w / 16))), step = w / n;
    const grad = g.createLinearGradient(0, h, 0, h * 0.25);
    grad.addColorStop(0, colors[0]); grad.addColorStop(1, alpha(colors[1 % colors.length], 0.1)); g.fillStyle = grad;
    for (let i = 0; i < n; i++) {
      const m = Math.abs(i - (n - 1) / 2) / (n / 2), v = bins ? bins[1 + Math.floor(m ** 1.35 * 110)] / 255 : 0.1 + 0.08 * Math.sin(i * 0.5 + t * 0.2);
      const hh = Math.max(2, v ** 1.5 * h * (0.2 + amount * 0.6));
      g.beginPath(); g.roundRect(i * step + step * 0.2, h - hh, step * 0.6, hh + 8, step * 0.3); g.fill();
    }
  } },
};
