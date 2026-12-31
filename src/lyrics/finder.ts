import { create } from 'zustand';
import { useSettings } from '../app/settings';
import { lyricsFor, useLibrary } from '../library/store';
import type { Lyrics, Track } from '../library/types';
import { findLyrics } from '../providers/lrclib';

/** Looks up lyrics for songs in the background, one at a time so the free service isn't rushed. */
export const useFinder = create<{ running: boolean; done: number; total: number; found: number }>(() => ({ running: false, done: 0, total: 0, found: 0 }));
export type Status = 'word' | 'line' | 'plain' | 'instrumental' | 'none';
export function statusOf(l?: Lyrics): Status {
  if (!l) return 'none';
  if (l.source === 'Instrumental') return 'instrumental';
  if (!l.lines.some((x) => x.text)) return 'none';
  return !l.synced ? 'plain' : l.lines.some((x) => x.words?.length) ? 'word' : 'line';
}
const AGAIN = 14 * 864e5, busy = new Map<string, Promise<Lyrics | null>>();
let waiting: string[] = [];
const now = (id: string) => { const s = useLibrary.getState(), t = s.tracks[id]; return { t, l: lyricsFor(s, t), mine: !!s.edits[id], looked: s.looked[id] ?? 0 }; };
/** Songs with no lyrics, or with untimed lyrics that came inside the file. Anything the person wrote is left alone. */
export function wants(id: string, force = false): boolean {
  const { t, l, mine, looked } = now(id);
  if (!t || t.source === 'spotify') return false;
  const s = statusOf(l);
  return (s === 'none' || (s === 'plain' && !mine)) && (force || Date.now() - looked > AGAIN);
}
/** Finds lyrics for one song and keeps them if they are better than what is there. */
export function lookUp(t: Track): Promise<Lyrics | null> {
  let p = busy.get(t.id);
  if (!p) {
    p = findLyrics(t).then((l) => {
      const { l: old, mine } = now(t.id), had = statusOf(old), got = statusOf(l ?? undefined);
      if (l && (had === 'none' || (had === 'plain' && !mine && (got === 'line' || got === 'word')))) useLibrary.getState().setLyrics(t.id, l);
      useLibrary.setState((s) => ({ looked: { ...s.looked, [t.id]: Date.now() } }));
      return l;
    }).finally(() => busy.delete(t.id));
    busy.set(t.id, p);
  }
  return p;
}
/** Resolves with how many songs got lyrics, or null when the service couldn't be reached. */
export async function findAll(ids: string[], force = false): Promise<number | null> {
  const add = ids.filter((id) => !waiting.includes(id) && wants(id, force));
  if (!add.length) return 0;
  waiting.push(...add);
  const s = useFinder.getState();
  if (s.running) { useFinder.setState({ total: s.total + add.length }); return 0; }
  useFinder.setState({ running: true, done: 0, total: add.length, found: 0 });
  let fails = 0;
  while (waiting.length && fails < 3 && useSettings.getState().online) {
    const id = waiting.shift()!, t = useLibrary.getState().tracks[id];
    if (t) try { const l = await lookUp(t); fails = 0; if (l?.lines.length) useFinder.setState((x) => ({ found: x.found + 1 })); } catch { fails++; waiting.push(id); await new Promise((r) => setTimeout(r, 1500 * fails)); continue; }
    useFinder.setState((x) => ({ done: x.done + 1 }));
    if (waiting.length) await new Promise((r) => setTimeout(r, 350));
  }
  waiting = []; useFinder.setState({ running: false });
  return fails >= 3 ? null : useFinder.getState().found;
}
export const autoFind = (ids: string[]) => { const s = useSettings.getState(); return s.online && s.findLyrics ? findAll(ids) : Promise.resolve(0); };
/** A little after opening, catches up on songs added before this existed. */
export function startFinder() { setTimeout(() => void autoFind(Object.keys(useLibrary.getState().tracks)), 4000); }

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/['’`]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Finds songs by the words in them. */
export function searchLyrics(q: string, tracks: Track[], edits: Record<string, Lyrics>, max = 40): { track: Track; text: string; t: number; synced: boolean }[] {
  const want = fold(q), out: { track: Track; text: string; t: number; synced: boolean; s: number }[] = [];
  if (want.length < 3) return [];
  for (const track of tracks) {
    const l = edits[track.id] ?? track.lyrics; if (!l) continue;
    const i = l.lines.findIndex((x) => ` ${fold(x.text)}`.includes(` ${want}`));
    if (i >= 0) { out.push({ track, text: l.lines[i].text, t: l.lines[i].t, synced: l.synced, s: 2 }); continue; }
    // The words may run over the end of a line.
    const k = l.lines.findIndex((x, n) => l.lines[n + 1] && ` ${fold(`${x.text} ${l.lines[n + 1].text}`)}`.includes(` ${want}`));
    if (k >= 0) out.push({ track, text: `${l.lines[k].text} / ${l.lines[k + 1].text}`, t: l.lines[k].t, synced: l.synced, s: 1 });
  }
  return out.sort((a, b) => b.s - a.s).slice(0, max);
}
