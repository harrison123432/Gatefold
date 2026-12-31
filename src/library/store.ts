import { create } from 'zustand';
import { useMemo } from 'react';
import { audiusStream } from '../providers/audius';
import { plain } from '../providers/lrclib';
import { parseLyrics } from '../lyrics/lrc';
import { useSpotify } from '../providers/spotify';
import { db, saveSoon } from './db';
import { filePeaks, isAudio, isLrc, readTrack } from './importer';
import type { Album, Artist, Lyrics, Playlist, Track } from './types';

interface UserData {
  playlists: Playlist[]; liked: string[]; recent: { id: string; at: number }[]; plays: Record<string, number>; skips: Record<string, number>; seconds: number; searches: string[];
  artistPhotos: Record<string, string>; edits: Record<string, Lyrics>; offsets: Record<string, number>; /** When lyrics were last looked up for a song. */
  looked: Record<string, number>;
}
interface LibraryState extends UserData {
  tracks: Record<string, Track>;
  importing: { done: number; total: number } | null;
  importFiles(files: File[]): Promise<{ added: Track[]; failed: string[]; lyrics: number; strays: string[] }>;
  toggleLike(t: Track): void;
  played(id: string): void;
  skipped(id: string): void;
  listened(s: number): void;
  addPlaylist(name: string, trackIds?: string[]): string;
  editPlaylist(id: string, p: Partial<Playlist>): void;
  removePlaylist(id: string): void;
  addToPlaylist(id: string, tracks: Track[]): void;
  removeTrack(id: string): Promise<void>;
  setLyrics(id: string, l: Lyrics | null): void;
  setOffset(id: string, s: number): void;
  setPeaks(id: string, p: number[]): void;
  setPhoto(artist: string, url: string | null): void;
  searched(q: string): void;
  clearSearches(): void;
  keep(t: Track): void;
  /** Holds a song for this visit without adding it to the saved library. */
  keepLight(t: Track): void;
  download(t: Track): Promise<void>;
  removeDownload(id: string): Promise<void>;
}
const blank = (): UserData => ({ playlists: [], liked: [], recent: [], plays: {}, skips: {}, seconds: 0, searches: [], artistPhotos: {}, edits: {}, offsets: {}, looked: {} });

export const useLibrary = create<LibraryState>((set, get) => ({
  ...blank(), tracks: {}, importing: null,

  importFiles: async (files) => {
    const songs = files.filter(isAudio), lrcs = new Map(files.filter(isLrc).map((f) => [f.name.replace(/\.[^.]+$/, '').toLowerCase(), f]));
    const added: Track[] = [], failed = files.filter((f) => !isAudio(f) && !isLrc(f)).map((f) => f.name);
    const known = new Set(Object.values(get().tracks).map((t) => `${t.title}|${t.artist}|${t.size}`));
    set({ importing: { done: 0, total: songs.length } });
    for (const [i, f] of songs.entries()) {
      try {
        const t = await readTrack(f, lrcs);
        if (!known.has(`${t.title}|${t.artist}|${t.size}`)) {
          await db.set('files', t.id, f);
          await db.set('tracks', t.id, t);
          added.push(t);
          set((s) => ({ tracks: { ...s.tracks, [t.id]: t } }));
        }
      } catch (e) {
        failed.push(f.name + ((e as Error).name === 'QuotaExceededError' ? ' (no storage space left)' : ''));
      }
      set({ importing: { done: i + 1, total: songs.length } });
    }
    // Lyric files on their own go to songs already here, matched by file name, by "Artist - Title", or by the names inside.
    let lyrics = 0; const strays: string[] = [], taken = new Set(songs.map((f) => f.name.replace(/\.[^.]+$/, '').toLowerCase()));
    for (const [name, f] of lrcs) {
      if (taken.has(name)) { const t = Object.values(get().tracks).find((x) => x.file?.toLowerCase() === name); if (!t || added.includes(t) || lyricsFor(get(), t)?.synced) continue; }
      const text = f.size < 1e6 ? await f.text() : '', tag = (k: string) => new RegExp(`\\[${k}:\\s*([^\\]]+)\\]`, 'i').exec(text)?.[1] ?? '', ti = plain(tag('ti')), ar = plain(tag('ar')), n = plain(name);
      const all = Object.values(get().tracks).filter((t) => t.source !== 'spotify');
      const hit = all.find((t) => t.file && plain(t.file) === n) ?? all.find((t) => plain(`${t.artist} ${t.title}`) === n || plain(`${t.title} ${t.artist}`) === n) ?? all.find((t) => ti && plain(t.title) === ti && (!ar || plain(t.artist) === ar)) ?? ((l) => (l.length === 1 ? l[0] : undefined))(all.filter((t) => plain(t.title) === n));
      const l = hit && parseLyrics(text, hit.duration, 'LRC file');
      if (l?.lines.length) { get().setLyrics(hit!.id, l); lyrics++; } else strays.push(f.name);
    }
    set({ importing: null });
    return { added, failed, lyrics, strays };
  },
  toggleLike: (t) => { get().keep(t); set((s) => ({ liked: s.liked.includes(t.id) ? s.liked.filter((x) => x !== t.id) : [t.id, ...s.liked] })); },
  played: (id) => { const v = get().tracks[id]; if (v?.source === 'youtube') void db.set('tracks', id, v).catch(() => {}); set((s) => ({ recent: [{ id, at: Date.now() }, ...s.recent.filter((r) => r.id !== id)].slice(0, 100), plays: { ...s.plays, [id]: (s.plays[id] ?? 0) + 1 } })); },
  skipped: (id) => set((s) => ({ skips: { ...s.skips, [id]: (s.skips[id] ?? 0) + 1 } })),
  listened: (n) => set((s) => ({ seconds: s.seconds + n })),
  addPlaylist: (name, trackIds = []) => { const id = crypto.randomUUID(); set((s) => ({ playlists: [...s.playlists, { id, name, description: '', trackIds, createdAt: Date.now() }] })); return id; },
  editPlaylist: (id, p) => set((s) => ({ playlists: s.playlists.map((x) => (x.id === id ? { ...x, ...p } : x)) })),
  removePlaylist: (id) => set((s) => ({ playlists: s.playlists.filter((x) => x.id !== id) })),
  addToPlaylist: (id, tracks) => { tracks.forEach(get().keep); set((s) => ({ playlists: s.playlists.map((x) => (x.id === id ? { ...x, trackIds: [...x.trackIds, ...tracks.map((t) => t.id).filter((i) => !x.trackIds.includes(i))] } : x)) })); },
  removeTrack: async (id) => {
    set((s) => { const tracks = { ...s.tracks }; delete tracks[id]; return { tracks, liked: s.liked.filter((x) => x !== id), recent: s.recent.filter((r) => r.id !== id), playlists: s.playlists.map((p) => ({ ...p, trackIds: p.trackIds.filter((x) => x !== id) })) }; });
    await Promise.all([db.del('tracks', id), db.del('files', id)]);
  },
  setLyrics: (id, l) => set((s) => { const edits = { ...s.edits }; if (l) edits[id] = l; else delete edits[id]; return { edits }; }),
  setOffset: (id, n) => set((s) => ({ offsets: { ...s.offsets, [id]: Math.round(n * 10) / 10 } })),
  setPeaks: (id, peaks) => { const t = get().tracks[id]; if (!t) return; const n = { ...t, peaks }; set((s) => ({ tracks: { ...s.tracks, [id]: n } })); db.set('tracks', id, n).catch(() => {}); },
  setPhoto: (artist, url) => set((s) => { const p = { ...s.artistPhotos }; if (url) p[artist] = url; else delete p[artist]; return { artistPhotos: p }; }),
  searched: (q) => { q = q.trim(); if (q.length > 1) set((s) => ({ searches: [q, ...s.searches.filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 10) })); },
  clearSearches: () => set({ searches: [] }),
  // Spotify's songs are never written to the library.
  keep: (t) => { if (t.source === 'spotify') { get().keepLight(t); return; } if (get().tracks[t.id]) { if (t.source === 'youtube') void db.set('tracks', t.id, get().tracks[t.id]).catch(() => {}); return; } set((s) => ({ tracks: { ...s.tracks, [t.id]: t } })); db.set('tracks', t.id, t).catch(() => {}); },
  keepLight: (t) => { if (!get().tracks[t.id]) set((s) => ({ tracks: { ...s.tracks, [t.id]: t } })); },
  download: async (t) => {
    if (!t.downloadable) throw new Error("This artist hasn't allowed downloads for that song.");
    let blob: Blob;
    try { const r = await fetch(audiusStream(t.id)); if (!r.ok) throw 0; blob = await r.blob(); } catch { throw new Error(`${t.title} couldn't be downloaded. Check your connection and try again.`); }
    await db.set('files', t.id, blob);
    const n = { ...(get().tracks[t.id] ?? t), offline: true, size: blob.size };
    await db.set('tracks', t.id, n);
    set((s) => ({ tracks: { ...s.tracks, [t.id]: n } }));
  },
  removeDownload: async (id) => {
    const t = get().tracks[id]; if (!t) return;
    await db.del('files', id);
    const n = { ...t, offline: false }; await db.set('tracks', id, n);
    set((s) => ({ tracks: { ...s.tracks, [id]: n } }));
  },
}));

const KEYS = Object.keys(blank()) as (keyof UserData)[];
export const userData = () => { const s = useLibrary.getState(); return Object.fromEntries(KEYS.map((k) => [k, s[k]])) as unknown as UserData; };
/** Version 1.1 came with ten songs of its own. They are gone, so anything that still points at them goes too. */
export function withoutBuiltIn(d: UserData): UserData {
  const ours = (id: string) => !id.startsWith('demo:'), keep = <T,>(r: Record<string, T>) => Object.fromEntries(Object.entries(r).filter(([k]) => ours(k)));
  const { hiddenDemo: _a, demoSince: _b, ...rest } = d as UserData & { hiddenDemo?: unknown; demoSince?: unknown };
  return { ...rest, liked: d.liked.filter(ours), recent: d.recent.filter((r) => ours(r.id)), playlists: d.playlists.map((p) => ({ ...p, trackIds: p.trackIds.filter(ours) })), plays: keep(d.plays), skips: keep(d.skips), edits: keep(d.edits), offsets: keep(d.offsets) };
}
export async function loadLibrary(onError: (e: unknown) => void) {
  const [saved, stored] = await Promise.all([db.get<UserData>('kv', 'library').catch(() => undefined), db.all<Track>('tracks').catch(() => [])]);
  const data = withoutBuiltIn({ ...blank(), ...saved });
  useLibrary.setState({ ...data, tracks: Object.fromEntries(stored.map((t) => [t.id, t])) });
  if (!saved) saveSoon('library', userData, onError);
  useLibrary.subscribe((a, b) => { if (KEYS.some((k) => a[k] !== b[k])) saveSoon('library', userData, onError); });
}
/** Restores playlists, likes and lyrics from a backup, keeping only values of the right shape. */
export function restoreUserData(raw: unknown) {
  const r = (raw ?? {}) as Partial<UserData>, str = (v: unknown): v is string => typeof v === 'string';
  const out: Partial<UserData> = {};
  if (Array.isArray(r.playlists)) out.playlists = r.playlists.filter((p) => p && str(p.id) && str(p.name) && Array.isArray(p.trackIds)).map((p) => ({ id: p.id, name: p.name, description: str(p.description) ? p.description : '', trackIds: p.trackIds.filter(str), createdAt: Number(p.createdAt) || Date.now() }));
  if (Array.isArray(r.liked)) out.liked = r.liked.filter(str);
  if (Array.isArray(r.recent)) out.recent = r.recent.filter((x) => x && str(x.id) && typeof x.at === 'number');
  if (r.plays && typeof r.plays === 'object') out.plays = Object.fromEntries(Object.entries(r.plays).filter(([, n]) => typeof n === 'number'));
  if (r.skips && typeof r.skips === 'object') out.skips = Object.fromEntries(Object.entries(r.skips).filter(([, n]) => typeof n === 'number'));
  if (r.offsets && typeof r.offsets === 'object') out.offsets = Object.fromEntries(Object.entries(r.offsets).filter(([, n]) => typeof n === 'number'));
  if (r.edits && typeof r.edits === 'object') out.edits = Object.fromEntries(Object.entries(r.edits).filter(([, l]) => Array.isArray(l?.lines) && l.lines.every((x) => str(x?.text) && typeof x.t === 'number' && typeof x.end === 'number')).map(([k, l]) => [k, { synced: !!l.synced, source: str(l.source) ? l.source : 'Backup', lines: l.lines.map(({ t, end, text, words }) => ({ t, end, text, ...(Array.isArray(words) && words.every((w) => str(w?.text) && typeof w.t === 'number' && typeof w.d === 'number') ? { words: words.map((w) => ({ t: w.t, d: w.d, text: w.text, ...(w.join ? { join: true } : {}) })) } : {}) })) }]));
  if (typeof r.seconds === 'number') out.seconds = r.seconds;
  useLibrary.setState(withoutBuiltIn({ ...userData(), ...out }));
}

export async function computePeaks(t: Track) {
  if (t.peaks || t.source !== 'local') return;
  const blob = await db.get<Blob>('files', t.id).catch(() => undefined);
  const p = blob && (await filePeaks(blob));
  if (p) useLibrary.getState().setPeaks(t.id, p);
}

/* ---------- Views over the library ---------- */
/** Spotify doesn't allow its songs to sit alongside another streaming service, so they have their own screen and Audius rests while Spotify is connected.
 *  YouTube songs live in Liked Songs, playlists and Recently Played, so the library stays the person's own files. */
const shown = (t: Track, spotify: boolean) => t.source !== 'spotify' && t.source !== 'youtube' && !(spotify && t.source === 'audius' && !t.offline);
export const visibleTracks = (s: LibraryState) => Object.values(s.tracks).filter((t) => shown(t, useSpotify.getState().on));
export function useTracks(): Track[] {
  const tracks = useLibrary((s) => s.tracks), spotify = useSpotify((s) => s.on);
  return useMemo(() => Object.values(tracks).filter((t) => shown(t, spotify)), [tracks, spotify]);
}
export const albumId = (t: Track) => `${t.albumArtist} / ${t.album}`;
export function albumsOf(tracks: Track[]): Album[] {
  const map = new Map<string, Album>();
  for (const t of tracks) {
    if (t.source === 'audius' || t.source === 'youtube') continue;
    const id = albumId(t), a = map.get(id) ?? { id, name: t.album, artist: t.albumArtist, art: undefined, year: t.year, tracks: [], addedAt: 0 };
    a.tracks.push(t); a.art ??= t.art; a.addedAt = Math.max(a.addedAt, t.addedAt); map.set(id, a);
  }
  map.forEach((a) => a.tracks.sort((x, y) => x.trackNo - y.trackNo || x.title.localeCompare(y.title)));
  return [...map.values()];
}
export function artistsOf(tracks: Track[], plays: Record<string, number>, photos: Record<string, string>): Artist[] {
  const map = new Map<string, Artist>();
  for (const t of tracks) {
    const a = map.get(t.artist) ?? { name: t.artist, art: photos[t.artist], tracks: [], plays: 0 };
    a.tracks.push(t); a.art ??= t.art; a.plays += plays[t.id] ?? 0; map.set(t.artist, a);
  }
  return [...map.values()];
}
export interface Mix { id: string; name: string; description: string; tracks: Track[] }
/** Playlists worked out from what is in the library and what has been played. */
export function mixesOf(tracks: Track[], s: Pick<UserData, 'plays' | 'liked' | 'recent'>): Mix[] {
  const out: Mix[] = [], n = (t: Track) => s.plays[t.id] ?? 0;
  const top = tracks.filter((t) => n(t) > 1).sort((a, b) => n(b) - n(a)).slice(0, 30);
  if (top.length > 2) out.push({ id: 'top', name: 'On repeat', description: 'What you play the most', tracks: top });
  const fresh = tracks.filter((t) => !n(t)).sort((a, b) => b.addedAt - a.addedAt).slice(0, 30);
  if (fresh.length > 1) out.push({ id: 'fresh', name: 'Not played yet', description: 'Waiting in your library', tracks: fresh });
  const genres = new Map<string, Track[]>();
  tracks.forEach((t) => t.genre && genres.set(t.genre, [...(genres.get(t.genre) ?? []), t]));
  [...genres].filter(([, l]) => l.length > 1).sort((a, b) => b[1].reduce((x, t) => x + n(t), 0) - a[1].reduce((x, t) => x + n(t), 0) || b[1].length - a[1].length).slice(0, 6)
    .forEach(([g, l]) => out.push({ id: `genre-${g}`, name: `${g} mix`, description: [...new Set(l.map((t) => t.artist))].slice(0, 3).join(', '), tracks: l }));
  const short = tracks.filter((t) => t.duration && t.duration < 85);
  if (short.length > 2) out.push({ id: 'short', name: 'Short ones', description: 'Songs under a minute and a half', tracks: short });
  return out;
}
export const lyricsFor = (s: Pick<LibraryState, 'edits'>, t?: Track): Lyrics | undefined => (t ? (s.edits[t.id] ?? t.lyrics) : undefined);

const norm = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** Every typed word must match somewhere; matches at the start of a title rank highest. */
export function rank(q: string, title: string, rest = ''): number {
  const words = norm(q).split(/\s+/).filter(Boolean), a = norm(title), b = norm(rest);
  if (!words.length) return 0;
  let score = a.startsWith(norm(q).trim()) ? 6 : 0;
  for (const w of words) {
    if (a.startsWith(w)) score += 4; else if (a.includes(' ' + w)) score += 3; else if (a.includes(w)) score += 2; else if (b.includes(w)) score += 1; else return 0;
  }
  return score;
}
