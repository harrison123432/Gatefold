import { describe, expect, it } from 'vitest';
import { PRESETS } from '../src/theme/presets';
import { parseProfile, profileFilename, ProfileError, serialiseProfile } from '../src/theme/profileFile';
import { contrast, fromHsv, readable, toHsv } from '../src/theme/color';
import { setPath } from '../src/theme/schema';
import { lineAt, lyricsfileToLrc, parseLyrics, syllables, toLrc, wordsOf } from '../src/lyrics/lrc';
import { chooseNext } from '../src/station/station';
import { locate } from '../src/audio/connect';
import { toTracks } from '../src/providers/spotify';
import type { Track } from '../src/library/types';
import { SONGS, songLength, songLines } from './songs/songs.ts';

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
import { renderSong } from './songs/synth.ts';
describe('test songs', () => {
  it.each(SONGS.map((s) => [s.title, s] as const))('%s renders clean audio', async (_, s) => {
    const { l, r } = await renderSong(s, 22050, async () => {});
    let peak = 0, energy = 0, bad = 0;
    for (const c of [l, r]) for (const v of c) { if (!Number.isFinite(v)) bad++; peak = Math.max(peak, Math.abs(v)); energy += v * v; }
    expect(bad).toBe(0); expect(peak).toBeLessThan(0.95); expect(Math.sqrt(energy / l.length / 2)).toBeGreaterThan(0.08); expect(Math.abs(l[l.length - 1])).toBeLessThan(0.01);
  });
});

import { alike, asSong, cleanTitle, mainArtist, pickLyrics } from '../src/providers/lrclib';
import { seconds, toVideo } from '../src/providers/youtube';
import { searchLyrics, statusOf } from '../src/lyrics/finder';
import { withoutBuiltIn } from '../src/library/store';
describe('finding lyrics', () => {
  const t = { title: 'Clocks (Official Video)', artist: 'Coldplay', album: 'A Rush of Blood to the Head', duration: 307.6 }, r = (o: object) => ({ trackName: 'Clocks', artistName: 'Coldplay', duration: 308, syncedLyrics: '[00:01.00]Line', plainLyrics: 'Line', ...o });
  const word = "lines:\n- text: Line\n  start_ms: 1000\n  words:\n  - text: Line\n    start_ms: 1000";
  it('tidies names', () => {
    expect(cleanTitle('03 - Song (feat. X) [Official Video]')).toBe('Song'); expect(cleanTitle('Song - 2011 Remaster')).toBe('Song'); expect(cleanTitle('Coldplay - Clocks', 'Coldplay')).toBe('Clocks');
    expect(cleanTitle('Song (Live)')).toBe('Song (Live)'); expect(cleanTitle('Song - Acoustic')).toBe('Song - Acoustic'); expect(cleanTitle('99 Problems')).toBe('99 Problems'); expect(cleanTitle('(Official Video)')).toBe('(Official Video)');
    expect(mainArtist('A, B & C')).toBe('A'); expect(mainArtist('Jay x Kay')).toBe('Jay'); expect(mainArtist('Max')).toBe('Max'); expect(alike('Beyoncé', 'beyonce')).toBe(1);
  });
  it('prefers word timing on a recording of the same length', () => {
    expect(statusOf(pickLyrics([r({}), r({ hasWordSync: true, lyricsfile: word })], t)!)).toBe('word');
    expect(statusOf(pickLyrics([r({}), r({ hasWordSync: true, lyricsfile: word, duration: 251 })], t)!)).toBe('line');
  });
  it('never uses timings from a different length', () => { const l = pickLyrics([r({ duration: 251 })], t)!; expect(l.synced).toBe(false); expect(l.lines[0].text).toBe('Line'); });
  it('refuses the wrong song', () => {
    expect(pickLyrics([r({ trackName: 'Yellow' }), r({ artistName: 'Someone Else' })], t)).toBeNull();
    expect(pickLyrics([r({ duration: 300 })], { ...t, artist: 'Unknown artist' })).toBeNull(); expect(pickLyrics([r({})], { ...t, artist: 'Unknown artist' })).not.toBeNull();
    expect(pickLyrics([r({ trackName: 'Clocks (Live)', duration: 330 })], t)).toBeNull();
  });
  it('recognises instrumentals', () => expect(statusOf(pickLyrics([r({ syncedLyrics: null, plainLyrics: null, instrumental: true })], t)!)).toBe('instrumental'));
  it('finds songs by their words', () => {
    const tr = { id: 'a', title: 'x', lyrics: parseLyrics("[00:01.00]Don't stop\n[00:05.00]me now") } as Track;
    expect(searchLyrics('dont stop', [tr], {})[0].t).toBe(1); expect(searchLyrics('stop me', [tr], {})[0].t).toBe(1); expect(searchLyrics('op me', [tr], {})).toEqual([]);
  });
});
describe('upgrading from 1.1', () => {
  it('drops everything about the built-in songs and nothing else', () => {
    const d = withoutBuiltIn({ playlists: [{ id: 'p', name: 'Mix', description: '', trackIds: ['demo:a', 'local:b'], createdAt: 1 }], liked: ['demo:a', 'local:b'], recent: [{ id: 'demo:a', at: 1 }, { id: 'audius:c', at: 2 }], plays: { 'demo:a': 3, 'local:b': 2 }, skips: { 'demo:a': 1 }, seconds: 9, searches: [], artistPhotos: {}, edits: {}, offsets: { 'demo:a': 1 }, looked: {}, hiddenDemo: true, demoSince: 5 } as never);
    expect(d).toEqual({ playlists: [{ id: 'p', name: 'Mix', description: '', trackIds: ['local:b'], createdAt: 1 }], liked: ['local:b'], recent: [{ id: 'audius:c', at: 2 }], plays: { 'local:b': 2 }, skips: {}, seconds: 9, searches: [], artistPhotos: {}, edits: {}, offsets: {}, looked: {} });
  });
});

describe('syllables', () => {
  it('splits words where they are sung', () => {
    expect(syllables('water')).toEqual(['wa', 'ter']); expect(syllables('window')).toEqual(['win', 'dow']);
    for (const w of ['time', 'light', 'gone,', 'walked', 'the', 'I', "don't"]) expect(syllables(w)).toEqual([w]);
    for (const w of ['remember', 'everything', 'yesterday', 'rhythm', 'quiet']) expect(syllables(w).join('')).toBe(w);
  });
  it('keeps joined syllables through saving and loading', () => {
    const src = '[00:01.00]<00:01.00>wa<00:01.40>ter <00:02.00>falls', l = parseLyrics(src, 10, 'x');
    expect(l.lines[0].text).toBe('water falls'); expect(l.lines[0].words!.map((w) => !!w.join)).toEqual([true, false, false]);
    expect(parseLyrics(toLrc(l), 10, 'x').lines[0].words!.map((w) => [w.text, !!w.join])).toEqual([['wa', true], ['ter', false], ['falls', false]]);
  });
  it('reads word timings from LRCLIB', () => {
    const lrc = lyricsfileToLrc("version: 1\nlines:\n- text: 'It''s on'\n  start_ms: 1000\n  end_ms: 3000\n  words:\n  - text: 'It''s '\n    start_ms: 1000\n  - text: on\n    start_ms: 2000\n- text: Plain\n  start_ms: 4000\nplain: |\n  x")!, l = parseLyrics(lrc, 10, 'x');
    expect(l.lines.filter((x) => x.text).map((x) => [x.t, x.text])).toEqual([[1, "It's on"], [4, 'Plain']]); expect(l.lines[0].words!.map((w) => w.t)).toEqual([1, 2]);
    expect(lyricsfileToLrc('lines:\n- text: a\n  start_ms: 5')).toBeNull();
  });
});
describe('endless station', () => {
  const tr = (id: string, artist: string): Track => ({ id, source: 'local', title: id, artist, album: '', albumArtist: artist, genre: '', trackNo: 0, duration: 100, addedAt: 0 });
  const pool = ['a', 'b', 'c', 'd', 'e', 'f'].map((x, i) => tr(x, `artist ${i}`)), taste = { plays: { a: 6 }, skips: { f: 5 }, liked: ['a'], recent: [] };
  const count = (blend: 'familiar' | 'balanced' | 'fresh') => { const n: Record<string, number> = {}; for (let i = 0; i < 500; i++) { const t = chooseNext(pool, taste, blend, [], '', () => (i + 0.5) / 500)!; n[t.id] = (n[t.id] ?? 0) + 1; } return n; };
  it('prefers liked songs and avoids skipped ones', () => { const n = count('balanced'); expect(n.a).toBeGreaterThan(n.b); expect(n.f ?? 0).toBeLessThan(n.b / 3); });
  it('follows the familiar and new choices', () => { expect(count('familiar').a).toBeGreaterThan(count('fresh').a * 2); });
  it('never repeats a held song unless it must', () => { for (let i = 0; i < 50; i++) expect(chooseNext(pool, taste, 'balanced', ['a', 'b', 'c', 'd', 'e'], '', () => i / 50)!.id).toBe('f'); expect(chooseNext(pool.slice(0, 2), taste, 'balanced', ['a', 'b'], '', () => 0.99)!.id).toBe('a'); });
});
describe('Spotify', () => {
  it('skips songs that cannot be played', () => { const r = { id: '1', uri: 'spotify:track:1', name: 'x', duration_ms: 1000 }; expect(toTracks([r, null, { ...r, is_local: true }, { ...r, type: 'episode' }, { ...r, is_playable: false }]).length).toBe(1); });
  it('finds the song Spotify is on', () => { const q = ['a', 'b', 'a', 'c'], n = (id: string) => id.toUpperCase(); expect(locate(q, 1, { id: 'a', name: '' }, n)).toBe(2); expect(locate(q, 1, { id: 'zz', name: 'A' }, n)).toBe(2); expect(locate(q, 1, { id: 'zz', name: 'other' }, n)).toBe(-1); });
});

describe('YouTube', () => {
  it('reads lengths', () => { expect(seconds('PT3M20S')).toBe(200); expect(seconds('PT1H2M')).toBe(3720); expect(seconds('P0D')).toBe(0); });
  it('finds the artist and title in a video name, for lyrics only', () => {
    const v = (title: string, artist: string) => { const s = asSong({ source: 'youtube', title, artist, duration: 1 } as never); return [s.artist, cleanTitle(s.title, s.artist)]; };
    expect(v('Coldplay - Clocks (Official Video)', 'Coldplay')).toEqual(['Coldplay', 'Clocks']);
    expect(v('Clocks', 'Coldplay - Topic')).toEqual(['Coldplay', 'Clocks']);
    expect(v('Halo', 'beyonceVEVO')).toEqual(['beyonce', 'Halo']);
    expect(v('Night Bus - Test Artist', 'Test Artist')).toEqual(['Test Artist', 'Night Bus']);
  });
  it('drops live streams, which have no length', () => { expect(toVideo({ id: 'a', snippet: { title: 'Live' }, contentDetails: { duration: 'P0D' } })).toBeNull(); });
});
