import { create } from 'zustand';
import { db, saveSoon } from '../library/db';
import { computePeaks, useLibrary } from '../library/store';
import type { Track } from '../library/types';
import { audiusStream } from '../providers/audius';
import { useSettings } from '../app/settings';
import { toast } from '../app/ui';
import { engine } from './engine';
import { demoAudio } from './synth';

interface PlayerState {
  /** Play order. With shuffle on, `natural` keeps the original order so it can be put back. */
  queue: string[]; natural: string[]; index: number;
  playing: boolean; loading: boolean; volume: number; muted: boolean; rate: number; output: string;
  playFrom(tracks: Track[], index?: number, shuffled?: boolean): void;
  toggle(): void; next(auto?: boolean): void; prev(): void; jump(i: number): void; seek(t: number): void;
  playNext(t: Track[]): void; enqueue(t: Track[]): void; removeAt(i: number): void; move(from: number, to: number): void; clearNext(): void; dropTrack(id: string): void;
  setShuffle(on: boolean): void; cycleRepeat(): void; setVolume(v: number): void; toggleMute(): void; setRate(r: number): void; setOutput(id: string): Promise<void>;
}
/** Kept apart from the main store because it changes several times a second. */
export const useProgress = create(() => ({ time: 0, duration: 0 }));

/** Shuffles, and when asked keeps the same artist from playing twice in a row where possible. */
export function shuffleIds(ids: string[], spread: boolean, artist: (id: string) => string, rnd = Math.random): string[] {
  const a = [...ids];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  if (spread) for (let i = 1; i < a.length; i++) if (artist(a[i]) === artist(a[i - 1])) {
    const j = a.findIndex((x, k) => k > i && artist(x) !== artist(a[i - 1]));
    if (j > 0) [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const lib = () => useLibrary.getState();
const artistOf = (id: string) => lib().tracks[id]?.artist ?? '';
const order = (ids: string[]) => shuffleIds(ids, useSettings.getState().spreadArtists, artistOf);

let ticket = 0, objectUrl = '', failures = 0, lastTick = 0, pendingAt = 0;
async function source(t: Track): Promise<string> {
  if (t.source === 'demo') {
    const a = await demoAudio(t.id, useSettings.getState().quality === 'high' ? 44100 : 22050);
    if (!t.peaks) lib().setPeaks(t.id, a.peaks);
    return a.url;
  }
  if (t.source === 'local' || t.offline) {
    const f = await db.get<Blob>('files', t.id);
    if (!f) throw new Error(`The file for ${t.title} is missing. Import it again to play it.`);
    const old = objectUrl; if (old) setTimeout(() => URL.revokeObjectURL(old), 20_000);
    void computePeaks(t);
    return (objectUrl = URL.createObjectURL(f));
  }
  return audiusStream(t.id);
}

export const usePlayer = create<PlayerState>((set, get) => {
  const start = async (index: number, o: { play?: boolean; fade?: number; at?: number } = {}) => {
    const t = lib().tracks[get().queue[index]], mine = ++ticket, play = o.play ?? true;
    if (!t) return;
    pendingAt = play ? 0 : (o.at ?? 0);
    set({ index, loading: play, playing: play });
    useProgress.setState({ time: o.at ?? 0, duration: t.duration });
    if (!o.fade) engine.pause();
    try {
      const url = await source(t);
      if (mine !== ticket) return;
      await engine.load(url, { play, fade: o.fade, at: o.at });
      if (mine !== ticket) return;
      set({ loading: false, playing: play });
      if (play) { failures = 0; lib().played(t.id); }
      // Get the next built-in song ready so it starts straight away.
      const n = lib().tracks[get().queue[index + 1]];
      if (play && n?.source === 'demo') setTimeout(() => void source(n).catch(() => {}), 2500);
    } catch (e) {
      if (mine !== ticket || (e as Error).name === 'AbortError') return;
      set({ loading: false, playing: false });
      if ((e as Error).name === 'NotAllowedError') toast('Press play to start the music.');
      else if (t.source === 'audius' && !t.offline) fail(`${t.title} couldn't be streamed from Audius. Check your connection and try again.`);
      else fail((e as Error).name === 'NotSupportedError' ? `${t.title} can't be played in this browser.` : ((e as Error).message || `${t.title} couldn't be played.`));
    }
  };
  const fail = (m: string) => {
    toast(m, { bad: true });
    set({ loading: false, playing: false });
    // Skip a broken song, but stop if several fail in a row.
    if (++failures < 3 && get().index < get().queue.length - 1) setTimeout(() => get().next(), 900);
  };
  const upcoming = (auto: boolean) => {
    const { index, queue } = get(), repeat = useSettings.getState().repeat;
    if (auto && repeat === 'one') return index;
    if (index + 1 < queue.length) return index + 1;
    return repeat !== 'off' || !auto ? 0 : -1;
  };
  engine.on = {
    time: (time, duration) => {
      if (get().loading && !get().playing) return;
      if (!pendingAt || time > 0) useProgress.setState({ time, duration: duration && Number.isFinite(duration) ? duration : useProgress.getState().duration });
      const now = performance.now();
      if (get().playing && lastTick && now - lastTick < 2000 && now - lastTick > 0) listen += (now - lastTick) / 1000;
      lastTick = now;
      if (listen > 10) { lib().listened(listen); listen = 0; }
      const fade = useSettings.getState().crossfade, left = (duration - time) / get().rate;
      if (fade && get().playing && !get().loading && duration > fade * 3 && left < fade && left > 0.3) { const n = upcoming(true); if (n >= 0 && n !== get().index) void start(n, { fade }); }
    },
    ended: () => get().next(true),
    error: (m) => { if (!get().loading) fail(m); },
    playing: (playing) => { if (!get().loading) set({ playing }); },
    waiting: (loading) => { if (get().playing) set({ loading }); },
  };
  let listen = 0;
  return {
    queue: [], natural: [], index: -1, playing: false, loading: false, volume: 80, muted: false, rate: 1, output: '',
    playFrom: (tracks, index, shuffled = useSettings.getState().shuffle) => {
      if (!tracks.length) return;
      tracks.forEach(lib().keep);
      const natural = tracks.map((t) => t.id);
      if (shuffled) {
        const all = order(natural), first = index === undefined ? all[0] : natural[index];
        set({ natural, queue: [first, ...all.filter((x) => x !== first)] });
        void start(0);
      } else { set({ natural, queue: natural }); void start(index ?? 0); }
      useSettings.getState().update({ shuffle: shuffled });
    },
    toggle: () => {
      const s = get();
      if (s.index < 0) return;
      if (s.playing) { engine.pause(); set({ playing: false }); if (s.loading) { ticket++; set({ loading: false }); needsLoad = true; } return; }
      if (needsLoad) { needsLoad = false; void start(s.index, { at: useProgress.getState().time }); return; }
      engine.play().then(() => set({ playing: true })).catch(() => void start(s.index, { at: useProgress.getState().time }));
    },
    next: (auto = false) => {
      const n = upcoming(auto);
      if (n < 0) { set({ playing: false }); engine.pause(); engine.seek(0); return; }
      if (n === get().index && auto) { engine.seek(0); void engine.play(); lib().played(get().queue[n]); return; }
      void start(n);
    },
    prev: () => { if (engine.time > 3 || get().index <= 0) { engine.seek(0); useProgress.setState({ time: 0 }); } else void start(get().index - 1); },
    jump: (i) => void start(i),
    seek: (t) => { useProgress.setState({ time: t }); if (!needsLoad) engine.seek(t); },
    playNext: (t) => insert(t, get().index + 1),
    enqueue: (t) => insert(t, get().queue.length),
    removeAt: (i) => set((s) => (i === s.index ? s : { queue: s.queue.filter((_, k) => k !== i), natural: s.natural.filter((x) => x !== s.queue[i]), index: i < s.index ? s.index - 1 : s.index })),
    move: (from, to) => set((s) => {
      if (to <= s.index || from <= s.index || to >= s.queue.length) return s;
      const queue = [...s.queue]; queue.splice(to, 0, ...queue.splice(from, 1)); return { queue };
    }),
    clearNext: () => set((s) => ({ queue: s.queue.slice(0, s.index + 1), natural: s.queue.slice(0, s.index + 1) })),
    dropTrack: (id) => {
      const s = get();
      if (s.queue[s.index] === id) { ticket++; engine.stop(); }
      const queue = s.queue.filter((x) => x !== id), before = s.queue.slice(0, s.index).filter((x) => x !== id).length;
      const current = s.queue[s.index] === id;
      set({ queue, natural: s.natural.filter((x) => x !== id), index: queue.length ? Math.min(before, queue.length - 1) : -1, ...(current ? { playing: false, loading: false } : {}) });
      if (current) needsLoad = true;
    },
    setShuffle: (on) => {
      const s = get(), id = s.queue[s.index];
      useSettings.getState().update({ shuffle: on });
      if (!id) return;
      if (on) set({ natural: s.queue, queue: [...s.queue.slice(0, s.index + 1), ...order(s.queue.slice(s.index + 1))] });
      else { const extra = s.queue.filter((x) => !s.natural.includes(x)); const q = [...s.natural, ...extra]; set({ queue: q, index: Math.max(0, q.indexOf(id)) }); }
    },
    cycleRepeat: () => useSettings.getState().update({ repeat: ({ off: 'all', all: 'one', one: 'off' } as const)[useSettings.getState().repeat] }),
    setVolume: (volume) => { engine.setVolume(volume / 100); set({ volume, muted: false }); },
    toggleMute: () => { const muted = !get().muted; engine.setVolume(muted ? 0 : get().volume / 100); set({ muted }); },
    setRate: (rate) => { engine.setRate(rate); set({ rate }); },
    setOutput: async (output) => { await engine.setSink(output); set({ output }); },
  };
  function insert(t: Track[], at: number) {
    t.forEach(lib().keep);
    const ids = t.map((x) => x.id);
    if (get().index < 0) { set({ queue: ids, natural: ids }); void start(0); return; }
    set((s) => ({ queue: [...s.queue.slice(0, at), ...ids, ...s.queue.slice(at)], natural: [...s.natural, ...ids.filter((i) => !s.natural.includes(i))] }));
  }
});
let needsLoad = false;

export const useCurrent = (): Track | undefined => { const id = usePlayer((s) => s.queue[s.index]); return useLibrary((s) => s.tracks[id]); };

export async function loadPlayer() {
  const st = useSettings.getState();
  const saved = await db.get<{ queue: string[]; natural: string[]; index: number; time: number; volume: number }>('kv', 'player').catch(() => undefined);
  const remember = st.startup === 'remember' && saved;
  usePlayer.getState().setVolume(remember ? saved.volume : st.startVolume);
  const tracks = lib().tracks;
  if (remember && saved.queue.length && saved.queue.every((id) => tracks[id])) {
    needsLoad = true;
    usePlayer.setState({ queue: saved.queue, natural: saved.natural, index: saved.index });
    useProgress.setState({ time: saved.time, duration: tracks[saved.queue[saved.index]]?.duration ?? 0 });
  }
  const pack = () => { const { queue, natural, index, volume } = usePlayer.getState(); return { queue, natural, index, volume, time: useProgress.getState().time }; };
  usePlayer.subscribe(() => saveSoon('player', pack));
  setInterval(() => { if (usePlayer.getState().playing) saveSoon('player', pack); }, 5000);

  const ms = navigator.mediaSession;
  if (ms) {
    const p = usePlayer.getState();
    const act = (a: MediaSessionAction, f: MediaSessionActionHandler) => { try { ms.setActionHandler(a, f); } catch { /* Not supported by this browser. */ } };
    act('play', () => p.toggle()); act('pause', () => p.toggle()); act('nexttrack', () => p.next()); act('previoustrack', () => p.prev());
    act('seekto', (d) => d.seekTime !== undefined && p.seek(d.seekTime));
    let last = '';
    usePlayer.subscribe((s) => {
      ms.playbackState = s.playing ? 'playing' : 'paused';
      const t = lib().tracks[s.queue[s.index]];
      if (t && t.id !== last) { last = t.id; ms.metadata = new MediaMetadata({ title: t.title, artist: t.artist, album: t.album, artwork: t.art ? [{ src: t.art }] : [] }); }
    });
  }
}
