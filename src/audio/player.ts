import { create } from 'zustand';
import { db, saveSoon } from '../library/db';
import { computePeaks, useLibrary } from '../library/store';
import type { Track } from '../library/types';
import { audiusStream } from '../providers/audius';
import { useSettings } from '../app/settings';
import { toast } from '../app/ui';
import { checkSaved, onDisconnect, useSpotify } from '../providers/spotify';
import { onWebChange } from '../web/spotifyPlayer';
import { youTubeOn, videoId } from '../providers/youtube';
import { tube } from '../youtube/tube';
import { locate, remote } from './connect';
import { engine } from './engine';

interface PlayerState {
  /** Play order. With shuffle on, `natural` keeps the original order so it can be put back. */
  queue: string[]; natural: string[]; index: number;
  playing: boolean; loading: boolean; volume: number; muted: boolean; rate: number; output: string;
  playFrom(tracks: Track[], index?: number, shuffled?: boolean): void;
  toggle(): void; next(auto?: boolean): void; prev(): void; jump(i: number): void; seek(t: number): void;
  playNext(t: Track[]): boolean; enqueue(t: Track[]): boolean; removeAt(i: number): void; move(from: number, to: number): void; clearNext(): void; dropTrack(id: string): void;
  setShuffle(on: boolean): void; cycleRepeat(): void; setVolume(v: number): void; toggleMute(): void; setRate(r: number): void; setOutput(id: string): Promise<void>; replay(): void; empty(): void; playAt(t: Track, seconds: number): void;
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
/** Called when the person starts something new, so the endless station knows to stop. */
export const onNewQueue = new Set<() => void>();
/** Leaving a song in its first third counts as a skip, which the station learns from. */
function noteSkip() {
  const s = usePlayer.getState(), { time, duration } = useProgress.getState();
  if (s.index >= 0 && !away() && s.playing && !s.loading && time > 1 && duration && time / duration < 0.33) lib().skipped(s.queue[s.index]);
}
const lib = () => useLibrary.getState();
/** True when the current song is playing in the Spotify app rather than here. */
const away = () => { const s = usePlayer.getState(); return lib().tracks[s.queue[s.index]]?.source === 'spotify'; };
/** True when the current song is a YouTube video. */
const onTube = () => { const s = usePlayer.getState(); return lib().tracks[s.queue[s.index]]?.source === 'youtube'; };
const sound = () => (onTube() ? tube : engine);
/** Where the current song is, to the moment, for lyrics and timing. */
export const heardTime = () => sound().time;
/** Why a song can't play while the main source is what it is, if it can't. */
function resting(t: Track): string {
  const spotify = useSpotify.getState().on;
  if (t.source === 'audius' && !t.offline && spotify) return 'Audius is off while Spotify is connected.';
  if (t.source === 'youtube' && !youTubeOn()) return spotify || useSettings.getState().main !== 'youtube' ? 'YouTube is off while Spotify is your main source. You can change that in Settings.' : 'Add your YouTube key in Settings first.';
  return '';
}
/** YouTube songs are only saved once they're played, liked or put in a playlist. */
const hold = (t: Track) => (t.source === 'youtube' ? lib().keepLight(t) : lib().keep(t));
const complain = (e: unknown) => toast((e as Error).message, { bad: true });
const artistOf = (id: string) => lib().tracks[id]?.artist ?? '';
const order = (ids: string[]) => shuffleIds(ids, useSettings.getState().spreadArtists, artistOf);

let tubeCounted = '';
let ticket = 0, objectUrl = '', failures = 0, lastTick = 0, pendingAt = 0;
async function source(t: Track): Promise<string> {
  const why = resting(t); if (why) throw new Error(why);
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
    const was = remoteLive;
    pendingAt = play ? 0 : (o.at ?? 0);
    set({ index, loading: play, playing: play });
    if (play) needsLoad = false;
    useProgress.setState({ time: o.at ?? 0, duration: t.duration });
    if (!o.fade || t.source === 'youtube') engine.pause();
    if (t.source !== 'youtube') tube.stop();
    if (t.source === 'youtube') {
      if (!play) { set({ loading: false }); needsLoad = true; return; }
      const why = resting(t); if (why) { set({ loading: false, playing: false }); needsLoad = true; toast(why, { bad: true }); return; }
      engine.stop(); tubeCounted = '';
      // Called straight away, because phones only allow sound that starts right after a tap.
      tube.load(videoId(t.id), { play, at: o.at });
      return;
    }
    if (t.source === 'spotify') {
      if (!play) { set({ loading: false }); needsLoad = true; return; }
      engine.stop();
      try {
        await remote.play(get().queue.slice(index), o.at, get().muted ? 0 : get().volume);
        if (mine !== ticket) { if (away() && !get().playing) void remote.pause().catch(() => {}); return; }
        remoteLive = true; dirty = false; sync(o.at ?? 0); set({ loading: false, playing: true }); void checkSaved([t]); listenIn(1200);
      } catch (e) { if (mine === ticket) { set({ loading: false, playing: false }); needsLoad = true; complain(e); } }
      return;
    }
    // Stop Spotify first, so two songs never overlap.
    if (was) { remoteLive = false; await remote.pause().catch(() => {}); if (mine !== ticket) return; engine.setVolume(get().muted ? 0 : get().volume / 100); }
    try {
      const url = await source(t);
      if (mine !== ticket) return;
      await engine.load(url, { play, fade: o.fade, at: o.at });
      if (mine !== ticket) return;
      set({ loading: false, playing: play });
      if (play) { failures = 0; lib().played(t.id); }
    } catch (e) {
      if (mine !== ticket || (e as Error).name === 'AbortError') return;
      set({ loading: false, playing: false });
      if ((e as Error).name === 'NotAllowedError') toast('Press play to start the music.');
      else if (t.source === 'audius' && !t.offline) fail(`${t.title} couldn't be streamed from Audius. ${useSpotify.getState().on ? 'Audius is off while Spotify is connected.' : 'Check your connection and try again.'}`);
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
  /* ---------- Following the Spotify app ---------- */
  let from = 0, since = 0, check: ReturnType<typeof setTimeout> | undefined, dirty = false, touched = 0;
  const sync = (t: number) => { from = t; since = performance.now(); useProgress.setState({ time: t }); };
  const clockNow = () => from + (performance.now() - since) / 1000;
  setInterval(() => { if (away() && remoteLive && get().playing && !get().loading) useProgress.setState((s) => ({ time: Math.min(s.duration, clockNow()) })); }, 250);
  /** Checks soon after a command, just after a song should end, and otherwise only now and then. */
  const listenIn = (ms?: number) => {
    clearTimeout(check);
    const left = (useProgress.getState().duration - clockNow()) * 1000;
    check = setTimeout(() => void hear(), ms ?? (get().playing ? Math.max(900, Math.min(15_000, left + 800)) : 20_000));
  };
  const hear = async () => {
    if (!away() || !remoteLive) return;
    const mine = ticket, one = useSettings.getState().repeat === 'one';
    let h; try { h = await remote.hear(one); } catch { listenIn(20_000); return; }
    if (mine !== ticket || !away()) return;
    const { queue, index } = get(), { time, duration } = useProgress.getState(), done = get().playing && duration - time < 3;
    if (!h || (!h.playing && h.time < 1 && done)) { if (done) { const n = upcoming(true); if (n >= 0) { void start(n); return; } } set({ playing: false }); sync(0); listenIn(); return; }
    const i = locate(queue, index, h, (id) => lib().tracks[id]?.title);
    if (i < 0 && dirty && index + 1 < queue.length) { void start(index + 1); return; }
    if (i < 0) { set({ playing: false }); needsLoad = true; remoteLive = false; toast('Spotify is playing something else now. Press play to take over again.'); return; }
    if (i !== index) {
      // The queue was changed since Spotify got it, so send the right song instead.
      if (dirty && i !== index + 1) { void start(Math.min(index + 1, queue.length - 1)); return; }
      if (dirty) { void start(i, { at: h.time }); return; }
      set({ index: i }); useProgress.setState({ duration: lib().tracks[queue[i]].duration }); void checkSaved([lib().tracks[queue[i]]]);
    }
    sync(h.time); set({ playing: h.playing, ...(h.volume !== undefined && performance.now() - touched > 4000 && !get().muted ? { volume: h.volume } : {}) });
    listenIn();
  };
  // A short wait lets Spotify settle, because it reports several changes for each new song.
  onWebChange.add(() => { if (away() && remoteLive && !get().loading) listenIn(600); });
  onDisconnect.add(() => { if (!away()) return; if (get().playing) void remote.pause().catch(() => {}); ticket++; clearTimeout(check); remoteLive = false; dirty = false; set({ queue: [], natural: [], index: -1, playing: false, loading: false }); useProgress.setState({ time: 0, duration: 0 }); useLibrary.setState((s) => ({ tracks: Object.fromEntries(Object.entries(s.tracks).filter(([, t]) => t.source !== 'spotify')) })); });
  let volumeSoon: ReturnType<typeof setTimeout> | undefined;
  const awayVolume = (v: number) => { touched = performance.now(); clearTimeout(volumeSoon); volumeSoon = setTimeout(() => void remote.volume(v).catch(complain), 250); };

  const hearFrom = (mine: () => boolean) => ({
    time: (time: number, duration: number) => {
      if (!mine()) return;
      if (get().loading && !get().playing) return;
      if (!pendingAt || time > 0) useProgress.setState({ time, duration: duration && Number.isFinite(duration) ? duration : useProgress.getState().duration });
      const now = performance.now();
      if (get().playing && lastTick && now - lastTick < 2000 && now - lastTick > 0) listen += (now - lastTick) / 1000;
      lastTick = now;
      if (listen > 10) { lib().listened(listen); listen = 0; }
      const fade = onTube() ? 0 : useSettings.getState().crossfade, left = (duration - time) / get().rate;
      if (fade && get().playing && !get().loading && duration > fade * 3 && left < fade && left > 0.3) { const n = upcoming(true); if (n >= 0 && n !== get().index) void start(n, { fade }); }
    },
    ended: () => { if (mine()) get().next(true); },
    error: (m: string) => { if (mine() && (!get().loading || onTube())) fail(m); },
    playing: (playing: boolean) => {
      if (!mine()) return;
      if (onTube()) { const id = get().queue[get().index]; set({ playing, loading: false }); if (playing) { needsLoad = false; failures = 0; if (tubeCounted !== id) { tubeCounted = id; lib().played(id); } } return; }
      if (!get().loading) set({ playing });
    },
    waiting: (loading: boolean) => { if (mine() && get().playing) set({ loading }); },
  });
  engine.on = hearFrom(() => !away() && !onTube()); tube.on = hearFrom(onTube);
  let listen = 0;
  queueMicrotask(() => usePlayer.subscribe((a, b) => { if (a.queue !== b.queue && a.index >= 0 && remoteLive && away()) dirty = true; }));
  return {
    queue: [], natural: [], index: -1, playing: false, loading: false, volume: 80, muted: false, rate: 1, output: '',
    playFrom: (tracks, index, shuffled = useSettings.getState().shuffle) => {
      if (!tracks.length) return;
      if (tracks.some(resting)) {
        const want = tracks[index ?? -1], rest = tracks.filter((t) => !resting(t));
        if (!rest.length || (want && !rest.includes(want))) { toast(resting(want ?? tracks[0]), { bad: true }); return; }
        tracks = rest; if (want) index = rest.indexOf(want);
      }
      onNewQueue.forEach((f) => f());
      noteSkip();
      tracks.forEach(hold);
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
      if (away() && (s.playing || !needsLoad)) {
        ticket++; const on = !s.playing; set({ playing: on, loading: false }); sync(useProgress.getState().time);
        (on ? remote.resume() : remote.pause()).then(() => listenIn(1200)).catch((e) => { set({ playing: !on }); complain(e); listenIn(3000); });
        return;
      }
      if (s.playing) { sound().pause(); set({ playing: false }); if (s.loading) { ticket++; set({ loading: false }); needsLoad = true; } return; }
      if (needsLoad) { needsLoad = false; void start(s.index, { at: useProgress.getState().time }); return; }
      sound().play().then(() => set({ playing: true })).catch(() => void start(s.index, { at: useProgress.getState().time }));
    },
    next: (auto = false) => {
      const n = upcoming(auto);
      if (n < 0) { set({ playing: false }); if (!away()) { sound().pause(); sound().seek(0); } return; }
      if (!auto) noteSkip();
      if (n === get().index && auto) { sound().seek(0); void sound().play(); lib().played(get().queue[n]); return; }
      void start(n);
    },
    prev: () => { if ((away() ? useProgress.getState().time : heardTime()) > 3 || get().index <= 0) get().seek(0); else void start(get().index - 1); },
    jump: (i) => void start(i),
    seek: (t) => { if (away()) { sync(t); if (!needsLoad) remote.seek(t).then(() => listenIn(1500)).catch(complain); return; } useProgress.setState({ time: t }); if (!needsLoad) sound().seek(t); },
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
      if (s.queue[s.index] === id) { ticket++; sound().stop(); }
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
    setVolume: (volume) => { if (away()) awayVolume(volume); else engine.setVolume(volume / 100); tube.setVolume(volume / 100); set({ volume, muted: false }); },
    toggleMute: () => { const muted = !get().muted; if (away()) awayVolume(muted ? 0 : get().volume); else engine.setVolume(muted ? 0 : get().volume / 100); tube.setVolume(muted ? 0 : get().volume / 100); set({ muted }); },
    setRate: (rate) => { engine.setRate(rate); tube.setRate(rate); set({ rate }); },
    /** Plays one song from a moment in it. */
    playAt: (t, at) => {
      if (get().queue[get().index] === t.id && !needsLoad) { get().seek(at); if (!get().playing) get().toggle(); return; }
      onNewQueue.forEach((f) => f()); noteSkip(); lib().keep(t); set({ queue: [t.id], natural: [t.id] }); void start(0, { at });
    },
    empty: () => { ticket++; engine.stop(); tube.stop(); needsLoad = true; set({ queue: [], natural: [], index: -1, playing: false, loading: false }); useProgress.setState({ time: 0, duration: 0 }); },
    /** Starts the current song again from the same moment, for moving it to another speaker. */
    replay: () => void start(get().index, { at: useProgress.getState().time }),
    setOutput: async (output) => { await engine.setSink(output); set({ output }); },
  };
  function insert(t: Track[], at: number): boolean {
    if (get().index >= 0 && t.some((x) => (x.source === 'spotify') !== away())) { toast(away() ? 'Spotify songs have a queue of their own. Play this song first, then add to it.' : 'Spotify songs have a queue of their own. Play a Spotify song first, then add to it.', { bad: true }); return false; }
    const why = t.map(resting).find(Boolean); if (why) { toast(why, { bad: true }); return false; }
    t.forEach(hold);
    const ids = t.map((x) => x.id);
    if (get().index < 0) { set({ queue: ids, natural: ids }); void start(0); return true; }
    set((s) => ({ queue: [...s.queue.slice(0, at), ...ids, ...s.queue.slice(at)], natural: [...s.natural, ...ids.filter((i) => !s.natural.includes(i))] }));
    return true;
  }
});
let needsLoad = false;
/** Spotify has our list and is on one of its songs. */
let remoteLive = false;

export const useCurrent = (): Track | undefined => { const id = usePlayer((s) => s.queue[s.index]); return useLibrary((s) => s.tracks[id]); };

export async function loadPlayer() {
  const st = useSettings.getState();
  const saved = await db.get<{ queue: string[]; natural: string[]; index: number; time: number; volume: number }>('kv', 'player').catch(() => undefined);
  const remember = st.startup === 'remember' && saved;
  usePlayer.getState().setVolume(remember ? saved.volume : st.startVolume);
  const tracks = lib().tracks;
  if (remember && saved.queue[saved.index]?.startsWith('demo:')) saved.queue = [];
  if (remember) { const now = saved.queue[saved.index]; saved.queue = saved.queue.filter((id) => !id.startsWith('demo:')); saved.natural = saved.natural.filter((id) => !id.startsWith('demo:')); saved.index = saved.queue.indexOf(now); }
  if (remember && saved.index >= 0 && saved.queue.every((id) => tracks[id])) {
    needsLoad = true;
    usePlayer.setState({ queue: saved.queue, natural: saved.natural, index: saved.index });
    useProgress.setState({ time: saved.time, duration: tracks[saved.queue[saved.index]]?.duration ?? 0 });
  }
  const pack = () => { if (onTube()) { const { queue, index, volume } = usePlayer.getState(), id = queue[index]; return { queue: [id], natural: [id], index: 0, volume, time: useProgress.getState().time }; } if (away()) return { queue: [], natural: [], index: -1, volume: usePlayer.getState().volume, time: 0 }; const { queue, natural, index, volume } = usePlayer.getState(); return { queue, natural, index, volume, time: useProgress.getState().time }; };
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
      // The Spotify app and YouTube's player look after the computer's media keys for their own songs.
      if (away() || onTube()) { if (last) { last = ''; ms.metadata = null; ms.playbackState = 'none'; } return; }
      ms.playbackState = s.playing ? 'playing' : 'paused';
      const t = lib().tracks[s.queue[s.index]];
      if (t && t.id !== last) { last = t.id; ms.metadata = new MediaMetadata({ title: t.title, artist: t.artist, album: t.album, artwork: t.art ? [{ src: t.art }] : [] }); }
    });
  }
}
