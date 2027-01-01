import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { inspectMp4 } from '../shared/mp4.ts';
import { parseName } from '../shared/names.ts';
import type { Item } from '../shared/types.ts';
import { continueWatching, isFinished, nextEpisode } from '../shared/watching.ts';
import { parseRange } from '../worker/items.ts';

describe('parseName', () => {
  it.each([
    ['Show.Name.S01E02.1080p.WEB-DL.mp4', 'Show Name', 1, 2],
    ['Show Name - s2e10 - The One.mp4', 'Show Name', 2, 10],
    ['Show_Name_3x07.mp4', 'Show Name', 3, 7],
    ['The Show Season 1 Episode 4.mp4', 'The Show', 1, 4],
    ['S01E05.mp4', 'Untitled show', 1, 5],
  ])('%s is an episode', (f, title, season, episode) => expect(parseName(f)).toEqual({ kind: 'episode', title, season, episode }));
  it.each([
    ['My.Film.2010.1080p.BluRay.mp4', 'My Film (2010)'],
    ['My Film (2010).mp4', 'My Film (2010)'],
    ['2012 (2009).mp4', '2012 (2009)'],
    ['Holiday video.mp4', 'Holiday video'],
    ['Holiday.720p.x264.mp4', 'Holiday'],
    ['Webbed Feet.mp4', 'Webbed Feet'],
    ['.mp4', 'Untitled'],
  ])('%s is a film', (f, title) => expect(parseName(f)).toEqual({ kind: 'movie', title, season: null, episode: null }));
});

const item = (id: string, over: Partial<Item> = {}): Item => ({ id, kind: 'movie', title: id, season: null, episode: null, size: 1, hasPicture: false, createdAt: 0, mine: true, progress: null, ...over });
const ep = (season: number, episode: number, over: Partial<Item> = {}) => item(`s${season}e${episode}`, { kind: 'episode', title: 'Show', season, episode, ...over });
const at = (position: number, updatedAt: number) => ({ progress: { position, duration: 100, updatedAt } });

describe('watching', () => {
  it('counts the last 5% as finished', () => expect([94, 95].map((p) => isFinished(p, 100))).toEqual([false, true]));
  it('finds the next episode across seasons and letter case', () => {
    const all = [ep(2, 1, { title: 'show' }), ep(1, 2), ep(1, 1)];
    expect(nextEpisode(all, all[2]!)?.id).toBe('s1e2');
    expect(nextEpisode(all, all[1]!)?.id).toBe('s2e1');
    expect(nextEpisode(all, all[0]!)).toBeNull();
  });
  it('lists unfinished things, newest first, one per show', () => {
    const all = [item('old', at(10, 1)), item('done', at(99, 9)), item('unseen'), ep(1, 1, at(99, 5)), ep(1, 2, at(20, 6)), ep(1, 3)];
    expect(continueWatching(all).map((i) => i.id)).toEqual(['s1e2', 'old']);
  });
  it('moves on after a finished episode and stops after the last', () => {
    expect(continueWatching([ep(1, 1, at(99, 5)), ep(1, 2)]).map((i) => i.id)).toEqual(['s1e2']);
    expect(continueWatching([ep(1, 1, at(99, 5))])).toEqual([]);
  });
});

it('reads Range headers', () => {
  expect(parseRange(undefined, 100)).toBeNull();
  expect(parseRange('bytes=0-1', 100)).toEqual({ start: 0, end: 1 });
  expect(parseRange('bytes=90-', 100)).toEqual({ start: 90, end: 99 });
  expect(parseRange('bytes=90-500', 100)).toEqual({ start: 90, end: 99 });
  expect(parseRange('bytes=-10', 100)).toEqual({ start: 90, end: 99 });
  expect(parseRange('bytes=-500', 100)).toEqual({ start: 0, end: 99 });
  expect(parseRange('bytes=100-', 100)).toBe('bad');
  expect(parseRange('bytes=0-1,5-6', 100)).toBeNull();
});

describe('inspectMp4', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mp4-'));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const make = (name: string, ...args: string[]) => {
    const f = join(dir, name);
    execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=d=1:s=160x90:r=10', '-f', 'lavfi', '-i', 'sine=d=1', ...args, f]);
    return new Blob([readFileSync(f)]);
  };
  const h264 = ['-c:v', 'libx264', '-pix_fmt', 'yuv420p'];
  it('accepts H.264 with AAC, with the index at either end, or silent', async () => {
    for (const b of [make('a.mp4', ...h264), make('b.mp4', ...h264, '-movflags', '+faststart'), make('c.mp4', ...h264, '-an')]) expect(await inspectMp4(b)).toEqual({ ok: true });
  });
  it('explains what is wrong with the rest', async () => {
    expect(await inspectMp4(make('d.mp4', '-c:v', 'libx264', '-pix_fmt', 'yuv420p10le'))).toMatchObject({ why: expect.stringContaining('10-bit') });
    expect(await inspectMp4(make('e.mp4', '-c:v', 'mpeg4'))).toMatchObject({ why: expect.stringContaining('H.264') });
    expect(await inspectMp4(make('f.mp4', ...h264, '-c:a', 'ac3'))).toMatchObject({ why: expect.stringContaining('AAC') });
    expect(await inspectMp4(make('g.mkv', ...h264))).toMatchObject({ why: expect.stringContaining('MP4') });
    expect(await inspectMp4(make('h.mp4', ...h264).slice(0, 2000))).toMatchObject({ ok: false });
    expect(await inspectMp4(new Blob([]))).toMatchObject({ ok: false });
  });
});
