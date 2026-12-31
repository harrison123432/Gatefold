import { create } from 'zustand';
import { onNewQueue, usePlayer } from '../audio/player';
import { useSettings } from '../app/settings';
import { toast } from '../app/ui';
import { useLibrary, visibleTracks } from '../library/store';
import type { Track } from '../library/types';
import { useSpotify } from '../providers/spotify';
import { trendingAudius } from '../providers/audius';

export type Blend = 'familiar' | 'balanced' | 'fresh';
export interface Taste { plays: Record<string, number>; skips: Record<string, number>; liked: string[]; recent: { id: string }[] }

/**
 * Chooses the next song for the endless station. Likes, plays and early skips shape the weights,
 * for the song itself and for its artist and genre. Songs heard lately are held back.
 */
export function chooseNext(pool: Track[], taste: Taste, blend: Blend, avoid: string[], lastArtist: string, rnd = Math.random): Track | undefined {
  const liked = new Set(taste.liked), artist = new Map<string, number>(), genre = new Map<string, number>();
  for (const t of pool) {
    const s = (liked.has(t.id) ? 3 : 0) + Math.min(5, taste.plays[t.id] ?? 0) * 0.5 - Math.min(5, taste.skips[t.id] ?? 0) * 1.2;
    if (!s) continue;
    artist.set(t.artist, (artist.get(t.artist) ?? 0) + s); if (t.genre) genre.set(t.genre, (genre.get(t.genre) ?? 0) + s * 0.5);
  }
  const recent = new Map(taste.recent.map((r, i) => [r.id, i])), hold = new Set(avoid);
  const weigh = (t: Track) => {
    const known = (taste.plays[t.id] ?? 0) > 0 || liked.has(t.id), i = recent.get(t.id) ?? 99;
    const like = Math.exp(Math.max(-3, Math.min(3, ((artist.get(t.artist) ?? 0) + (genre.get(t.genre) ?? 0)) * 0.25 + (liked.has(t.id) ? 0.8 : 0) - (taste.skips[t.id] ?? 0) * 0.7)));
    const side = blend === 'familiar' ? (known ? 3 : 0.4) : blend === 'fresh' ? (known ? 0.25 : 3) : 1;
    return like * side * Math.min(1, 0.1 + i / 12) * (t.artist === lastArtist ? 0.12 : 1);
  };
  let list = pool.filter((t) => !hold.has(t.id));
  // A tiny library has to repeat itself, but never the same song twice running.
  if (!list.length) list = pool.filter((t) => t.id !== avoid.at(-1));
  if (!list.length) list = pool;
  const w = list.map(weigh), sum = w.reduce((a, b) => a + b, 0);
  let x = rnd() * sum;
  for (let i = 0; i < list.length; i++) if ((x -= w[i]) <= 0) return list[i];
  return list.at(-1);
}

interface Station { on: boolean; blend: Blend; genre: string; online: boolean; busy: boolean; start(): Promise<void>; tune(p: Partial<Pick<Station, 'blend' | 'genre' | 'online'>>): void }
const AHEAD = 4;
let found: { key: string; tracks: Track[] } = { key: '', tracks: [] };

export const useStation = create<Station>((set, get) => {
  const pool = (): Track[] => {
    const { genre, online } = get(), mine = visibleTracks(useLibrary.getState()).filter((t) => t.source !== 'audius' || useLibrary.getState().liked.includes(t.id));
    const extra = online && useSettings.getState().online && !useSpotify.getState().on ? found.tracks : [], seen = new Set(mine.map((t) => t.id));
    const all = [...mine, ...extra.filter((t) => !seen.has(t.id))], fit = genre ? all.filter((t) => t.genre === genre) : all;
    return fit.length ? fit : all;
  };
  const pick = (queue: string[]) => { const lib = useLibrary.getState(), last = queue.at(-1); return chooseNext(pool(), lib, get().blend, queue.slice(-12), last ? (lib.tracks[last]?.artist ?? '') : ''); };
  const top = () => {
    const p = usePlayer.getState();
    if (!get().on || p.queue.length - p.index > AHEAD) return;
    const queue = [...p.queue];
    while (queue.length - p.index <= AHEAD) { const t = pick(queue); if (!t) break; useLibrary.getState().keepLight(t); queue.push(t.id); }
    usePlayer.setState({ queue, natural: queue });
  };
  const discover = async () => {
    const { online, genre } = get(), key = genre || 'any';
    if (!online || !useSettings.getState().online || useSpotify.getState().on || found.key === key) return;
    set({ busy: true });
    try { found = { key, tracks: (await trendingAudius(genre)).filter((t) => t.duration < 900).slice(0, 60) }; } catch (e) { toast((e as Error).message, { bad: true }); set({ online: false }); }
    set({ busy: false });
  };
  usePlayer.subscribe((a, b) => { if (get().on && (a.index !== b.index || a.queue !== b.queue)) queueMicrotask(top); });
  onNewQueue.add(() => { if (get().on) set({ on: false }); });
  return {
    on: false, blend: 'balanced', genre: '', online: false, busy: false,
    start: async () => {
      await discover();
      const first = pick(usePlayer.getState().queue.slice(-1));
      if (!first) { toast('Add some music first, and the station will have something to play.'); return; }
      usePlayer.getState().playFrom([first], 0, false);
      set({ on: true }); top();
    },
    tune: (p) => {
      set(p);
      if (!get().on) return;
      void discover().then(() => { const s = usePlayer.getState(), queue = s.queue.slice(0, s.index + 1); usePlayer.setState({ queue, natural: queue }); });
    },
  };
});
