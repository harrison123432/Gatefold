import type { LyricLine, Lyrics, Word } from '../library/types';

const STAMP = /\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g;
const WORD = /<(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)>/g;
const secs = (m: string, s: string) => Number(m) * 60 + Number(s.replace(':', '.'));

/** Reads LRC text, including several timestamps per line, word timings and an [offset:] tag. Plain text gives unsynced lyrics. */
export function parseLyrics(text: string, duration = 0, source = 'Added by you'): Lyrics {
  const rows = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const offset = Number(/\[offset:\s*([+-]?\d+)\s*\]/i.exec(text)?.[1] ?? 0) / 1000;
  const lines: LyricLine[] = [];
  for (const row of rows) {
    const stamps = [...row.matchAll(STAMP)];
    if (!stamps.length) continue;
    const body = row.replace(STAMP, '');
    const marks = [...body.matchAll(WORD)];
    const clean = body.replace(WORD, '').replace(/\s+/g, ' ').trim();
    const words: Word[] = marks
      .map((m, i) => ({ t: secs(m[1], m[2]) - offset, d: 0, text: body.slice(m.index + m[0].length, marks[i + 1]?.index).trim() }))
      .map((w, i, a) => ({ ...w, d: a[i + 1] ? a[i + 1].t - w.t : 0 }))
      .filter((w) => w.text);
    for (const s of stamps) lines.push({ t: Math.max(0, secs(s[1], s[2]) - offset), end: 0, text: clean, words: words.length && stamps.length === 1 ? words : undefined });
  }
  if (!lines.length) {
    const plain = rows.map((r) => r.trim()).filter((r) => !/^\[[a-z]+:.*\]$/i.test(r));
    while (plain[0] === '') plain.shift();
    while (plain.at(-1) === '') plain.pop();
    return { synced: false, source, lines: plain.map((t) => ({ t: 0, end: 0, text: t })) };
  }
  lines.sort((a, b) => a.t - b.t);
  lines.forEach((l, i) => {
    l.end = lines[i + 1]?.t ?? Math.max(l.t + 5, Math.min(duration || Infinity, l.t + 8));
    const last = l.words?.at(-1);
    if (last && !last.d) last.d = Math.max(0.2, Math.min(1.5, l.end - last.t));
  });
  return { synced: true, source, lines };
}

const stamp = (t: number) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${(t % 60).toFixed(2).padStart(5, '0')}`;
export const toLrc = (l: Lyrics) =>
  l.lines.map((x) => (l.synced ? `[${stamp(x.t)}]` + (x.words ? x.words.map((w) => `<${stamp(w.t)}>${w.text}`).join(' ') : x.text) : x.text)).join('\n');

/** Index of the line being sung at a time, or -1 before the first. */
export function lineAt(lines: LyricLine[], t: number): number {
  let lo = 0, hi = lines.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (lines[mid].t <= t + 0.02) lo = mid + 1; else hi = mid; }
  return lo - 1;
}
/** Real word timings where they exist, otherwise the line's time shared out by word length. */
export function wordsOf(l: LyricLine): Word[] {
  if (l.words?.length) return l.words;
  const parts = l.text.split(' ').filter(Boolean);
  const total = parts.reduce((n, p) => n + p.length + 1, 0) || 1;
  const span = Math.min(l.end - l.t, Math.max(1.2, l.text.length * 0.13)) * 0.94;
  let t = l.t;
  return parts.map((text) => { const d = ((text.length + 1) / total) * span; const w = { t, d, text }; t += d; return w; });
}
