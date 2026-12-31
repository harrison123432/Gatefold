import type { Lyrics, Track } from '../library/types';
import { lyricsfileToLrc, parseLyrics } from '../lyrics/lrc';

/** LRCLIB is a free, open lyrics database. Only a song's title and artist are sent. */
export interface Raw { id?: number; trackName?: string; name?: string; artistName?: string; albumName?: string; duration?: number; instrumental?: boolean; syncedLyrics?: string | null; plainLyrics?: string | null; hasWordSync?: boolean; lyricsfile?: string | null }
export type Kind = 'word' | 'line' | 'plain' | 'instrumental';
export interface Found { id: number; title: string; artist: string; album: string; duration: number; kind: Kind; raw: Raw }
export const INSTRUMENTAL: Lyrics = { synced: false, source: 'Instrumental', lines: [] };

/* ---------- Tidying names ---------- */
const NOISE = /\b(feat|ft|featuring|official|video|audio|lyrics?|visuali[sz]er|remaster(ed)?|hd|hq|4k|mono|stereo|explicit|clean|bonus track|album version|single version|original mix)\b/i;
/** "03 Song (feat. X) [Official Video] - 2011 Remaster" becomes "Song". Live, remix and acoustic stay, because their words or timings differ. */
export function cleanTitle(title: string, artist = ''): string {
  let s = title.replaceAll('\0', '').replace(/\s*[([{]([^)\]}]*)[)\]}]/g, (m, inner: string) => (NOISE.test(inner) ? '' : m)).replace(/\s+-\s+([^-]*)$/, (m, end: string) => (NOISE.test(end) ? '' : m)).replace(/\s+(feat|ft|featuring)\.?\s.*$/i, '').replace(/^\d{1,2}[.\s]*[-.]\s+/, '').trim();
  const cut = s.indexOf(' - ');
  if (cut > 0 && artist && plain(s.slice(0, cut)) === plain(artist)) s = s.slice(cut + 3).trim();
  return s || title;
}
export const mainArtist = (a: string) => a.replaceAll('\0', '').split(/\s*(?:,|;|\/|&|\bfeat\.?|\bft\.?|\bfeaturing\b|\bx\b|\bvs\.?)\s+/i)[0].trim() || a;
export const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/&/g, ' and ').replace(/['’`]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const unknown = (a: string) => !a || /^unknown artist$/i.test(a);
/** How alike two names are, from 0 to 1. */
export function alike(a: string, b: string): number {
  a = plain(a); b = plain(b);
  if (!a || !b) return 0;
  if (a === b) return 1;
  const x = new Set(a.split(' ')), y = new Set(b.split(' ')), both = [...x].filter((w) => y.has(w)).length;
  return (2 * both) / (x.size + y.size) * 0.95;
}
const VERSION = /\b(live|remix|acoustic|karaoke|instrumental|demo|cover|sped up|slowed|nightcore|unplugged)\b/gi;
const version = (s: string) => [...new Set(s.toLowerCase().match(VERSION) ?? [])].sort().join();

const kindOf = (r: Raw): Kind | null => (r.hasWordSync && r.lyricsfile && lyricsfileToLrc(r.lyricsfile) ? 'word' : r.syncedLyrics ? 'line' : r.plainLyrics ? 'plain' : r.instrumental ? 'instrumental' : null);
function found(list: Raw[]): Found[] {
  const out: Found[] = [];
  for (const r of list) { const kind = r && kindOf(r); if (kind) out.push({ id: r.id ?? out.length, title: String(r.trackName ?? r.name ?? '').replaceAll('\0', ''), artist: String(r.artistName ?? '').replaceAll('\0', ''), album: String(r.albumName ?? '').replaceAll('\0', ''), duration: Number(r.duration) || 0, kind, raw: r }); }
  return out;
}
/** Timings only fit a recording of the same length. */
const FIT = 3;
export function lyricsOf(f: Found, duration: number, force = false): Lyrics {
  const { raw, kind } = f, fits = force || !duration || Math.abs(f.duration - duration) <= FIT;
  if (kind === 'instrumental') return INSTRUMENTAL;
  if (fits && kind === 'word') return parseLyrics(lyricsfileToLrc(raw.lyricsfile!)!, duration, 'LRCLIB, word by word');
  if (fits && raw.syncedLyrics) return parseLyrics(raw.syncedLyrics, duration, 'LRCLIB');
  return parseLyrics(raw.plainLyrics || (raw.syncedLyrics ?? '').replace(/^(\[[\d:.]+\]\s*)+/gm, ''), duration, 'LRCLIB');
}
/** Picks the entry that is really this song: the names must match, then a matching length, then the most precise timing. */
export function pickLyrics(list: Raw[], t: Pick<Track, 'title' | 'artist' | 'album' | 'duration'>): Lyrics | null {
  const title = cleanTitle(t.title, t.artist), who = mainArtist(t.artist), noName = unknown(t.artist);
  let best: { f: Found; score: number } | null = null;
  for (const f of found(list)) {
    const theirs = cleanTitle(f.title, f.artist), a = Math.max(alike(title, theirs), ...theirs.split(';').map((x) => alike(title, x))), b = noName ? 1 : Math.max(alike(who, mainArtist(f.artist)), alike(t.artist, f.artist)), off = t.duration && f.duration ? Math.abs(t.duration - f.duration) : 2;
    if (a < 0.62 || b < 0.5 || (noName && (a < 1 || off > 2))) continue;
    if (version(t.title) !== version(f.title) && off > 1) continue;
    if (f.kind === 'instrumental' && (off > FIT || a < 1)) continue;
    const timed = off <= FIT ? { word: 6, line: 4, plain: 1, instrumental: 0.5 }[f.kind] : 1;
    const score = timed + a * 2 + b * 2 + (alike(t.album, f.album) > 0.8 ? 0.4 : 0) - Math.min(off, 60) * 0.12;
    if (!best || score > best.score) best = { f, score };
  }
  return best && lyricsOf(best.f, t.duration);
}

async function ask(params: Record<string, string>): Promise<Raw[]> {
  let res: Response;
  try { res = await fetch(`https://lrclib.net/api/search?${new URLSearchParams(params)}`); }
  catch { throw new Error("The lyrics service can't be reached from here. Check your connection. The online preview blocks it, but the downloaded app doesn't."); }
  if (!res.ok) throw new Error(`The lyrics service didn't answer properly (code ${res.status}). Try again in a minute.`);
  const list: unknown = await res.json();
  return Array.isArray(list) ? list as Raw[] : [];
}
/** A video's name usually holds both artist and title, so they are read out of it for the lyrics search only. */
export function asSong(t: Track): Track {
  if (t.source !== 'youtube') return t;
  const channel = t.artist.replace(/\s+-\s+Topic$/i, '').replace(/\s*(VEVO|Official|Music)$/i, '').trim() || t.artist, cut = /^(.{1,80}?)\s+[-–—|]\s+(.+)$/.exec(t.title);
  if (!cut) return { ...t, artist: channel, album: '' };
  const [, a, b] = cut, flat = (s: string) => plain(s).replaceAll(' ', '');
  // Some channels put their own name second.
  return flat(b) === flat(channel) ? { ...t, artist: channel, title: a, album: '' } : { ...t, artist: a, title: b, album: '' };
}
export async function findLyrics(given: Track): Promise<Lyrics | null> {
  const t = asSong(given);
  const title = cleanTitle(t.title, t.artist), who = mainArtist(t.artist);
  const first = pickLyrics(await ask({ track_name: title, ...(unknown(t.artist) ? {} : { artist_name: who }) }), t);
  if (first?.synced || first?.source === 'Instrumental' || unknown(t.artist)) return first;
  // Looser words, for songs filed under a slightly different name.
  return pickLyrics(await ask({ q: `${who} ${plain(title)}` }), t) ?? first;
}
/** Everything that matches some typed words, for choosing by hand. The closest length comes first. */
export async function browseLyrics(words: string, duration: number): Promise<Found[]> {
  const off = (f: Found) => (duration && f.duration ? Math.abs(f.duration - duration) : 30), rank = { word: 0, line: 1, plain: 2, instrumental: 3 };
  return found(await ask({ q: words })).sort((a, b) => Number(off(a) > FIT) - Number(off(b) > FIT) || rank[a.kind] - rank[b.kind] || off(a) - off(b)).slice(0, 20);
}
