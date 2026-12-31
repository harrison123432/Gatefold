import { describe, expect, it } from 'vitest';
import { PRESETS } from '../src/theme/presets';
import { parseProfile, profileFilename, ProfileError, serialiseProfile } from '../src/theme/profileFile';
import { contrast, fromHsv, readable, toHsv } from '../src/theme/color';
import { setPath } from '../src/theme/schema';
import { lineAt, parseLyrics, toLrc, wordsOf } from '../src/lyrics/lrc';
import { SONGS, songLength, songLines } from '../src/audio/songs';

const file = (theme: unknown, extra = {}) => JSON.stringify({ format: 'gatefold-theme', version: 1, name: 'Test', theme, ...extra });

describe('profiles', () => {
  it.each(PRESETS.map((p) => [p.name, p] as const))('%s survives export and import unchanged', (_, p) => {
    const r = parseProfile(serialiseProfile(p).json);
    expect(r.theme).toEqual(p.theme);
    expect(r.warnings).toEqual([]);
  });
  it('rejects files that are not profiles', () => {
    for (const s of ['', 'alert(1)', '[]', '{}', '{"format":"other"}', '{"format":"gatefold-theme","version":1}']) expect(() => parseProfile(s)).toThrow(ProfileError);
  });
  it('drops unsafe and unknown values, and says so', () => {
    const r = parseProfile(file({
      colors: { accent: 'url(javascript:alert(1))', text: '#ABC', script: '<script>' }, layout: { radius: 9999, cards: 'exploding' }, hacks: { run: 'x' },
      backgrounds: { app: { image: 'https://evil.example/track.png', video: 'abc' }, home: { image: 'data:image/svg+xml;base64,PHN2Zz4=' }, moon: {} },
    }));
    expect(r.theme.colors.accent).toBe('#a78bfa');
    expect(r.theme.colors.text).toBe('#aabbcc');
    expect(r.theme.layout.radius).toBe(14);
    expect(r.theme.backgrounds.app.image).toBe('');
    expect(r.theme.backgrounds.home.image).toBe('');
    expect(r.warnings).toHaveLength(9);
  });
  it('cannot pollute object prototypes', () => {
    parseProfile('{"format":"gatefold-theme","version":1,"theme":{"__proto__":{"polluted":1},"constructor":{},"colors":{"__proto__":{"polluted":1}}}}');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
  it('names files as asked', () => { expect(profileFilename('Midnight Purple')).toBe('Midnight-Purple.theme.json'); expect(profileFilename('../../x')).toBe('x.theme.json'); });
  it('leaves presets untouched when a theme is edited', () => { const t = setPath(PRESETS[0].theme, 'colors.accent', '#ff0000'); expect(t.colors.accent).toBe('#ff0000'); expect(PRESETS[0].theme.colors.accent).toBe('#a78bfa'); });
  it.each(PRESETS.map((p) => [p.name, p.theme.colors] as const))('%s has readable text', (_, c) => {
    for (const [a, b] of [[c.text, c.background], [c.textMuted, c.background], [c.textMuted, c.player], [c.buttonText, c.button], [c.text, c.surface], [c.textMuted, c.surface]]) expect(contrast(a, b)).toBeGreaterThanOrEqual(4.5);
  });
});
describe('colour', () => {
  it('converts both ways', () => { for (const h of ['#a78bfa', '#000000', '#ffffff', '#12ab9f']) expect(fromHsv(...toHsv(h))).toBe(h); });
  it('fixes contrast', () => expect(contrast(readable('#333333', '#111111'), '#111111')).toBeGreaterThanOrEqual(4.5));
});
describe('lyrics', () => {
  it('reads LRC with offsets, repeats and word times', () => {
    const l = parseLyrics('[ar:X]\n[offset:500]\n[00:10.50][00:20.50]Chorus\n[00:05.50]<00:05.50>One <00:06.00>two', 30);
    expect(l.synced).toBe(true);
    expect(l.lines.map((x) => [x.t, x.text])).toEqual([[5, 'One two'], [10, 'Chorus'], [20, 'Chorus']]);
    expect(l.lines[0].words!.map((w) => w.t)).toEqual([5, 5.5]);
    expect(lineAt(l.lines, 4)).toBe(-1); expect(lineAt(l.lines, 10)).toBe(1); expect(lineAt(l.lines, 99)).toBe(2);
  });
  it('keeps plain text unsynced', () => { const l = parseLyrics('One\n\nTwo'); expect(l.synced).toBe(false); expect(l.lines).toHaveLength(3); });
  it('round-trips', () => { const l = parseLyrics('[00:01.00]A b\n[00:03.00]C'); expect(parseLyrics(toLrc(l)).lines.map((x) => x.t)).toEqual([1, 3]); });
  it('shares time between words', () => { const w = wordsOf({ t: 2, end: 6, text: 'hello there you' }); expect(w[0].t).toBe(2); expect(w[2].t + w[2].d).toBeLessThanOrEqual(6); });
  it('fits every built-in lyric inside its song, in order', () => { for (const s of SONGS) { let last = 0; for (const l of songLines(s)) for (const w of l.words ?? []) { expect(w.t).toBeGreaterThanOrEqual(last); expect(w.d).toBeGreaterThan(0); last = w.t; } expect(last).toBeLessThan(songLength(s)); } });
});
import { renderSong } from '../src/audio/synth';
describe('built-in songs', () => {
  it.each(SONGS.map((s) => [s.title, s] as const))('%s renders clean audio', async (_, s) => {
    const { l, r } = await renderSong(s, 22050, async () => {});
    let peak = 0, energy = 0, bad = 0;
    for (const c of [l, r]) for (const v of c) { if (!Number.isFinite(v)) bad++; peak = Math.max(peak, Math.abs(v)); energy += v * v; }
    expect(bad).toBe(0); expect(peak).toBeLessThan(0.95); expect(Math.sqrt(energy / l.length / 2)).toBeGreaterThan(0.08); expect(Math.abs(l[l.length - 1])).toBeLessThan(0.01);
  });
});
