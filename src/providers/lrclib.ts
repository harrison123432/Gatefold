import type { Lyrics, Track } from '../library/types';
import { lyricsfileToLrc, parseLyrics } from '../lyrics/lrc';

/** LRCLIB is a free, open lyrics database. Only the song's title, artist and length are sent. */
export async function findLyrics(t: Track): Promise<Lyrics | null> {
  const q = new URLSearchParams({ track_name: t.title, artist_name: t.artist });
  let res: Response;
  try { res = await fetch(`https://lrclib.net/api/search?${q}`); }
  catch { throw new Error("The lyrics service can't be reached from here. Check your connection. The online preview blocks it, but the downloaded app doesn't."); }
  if (!res.ok) throw new Error(`The lyrics service didn't answer properly (code ${res.status}). Try again in a minute.`);
  const list = (await res.json()) as { duration?: number; syncedLyrics?: string | null; plainLyrics?: string | null; hasWordSync?: boolean; lyricsfile?: string | null }[];
  if (!Array.isArray(list)) return null;
  const off = (d?: number) => Math.abs((d ?? 1e6) - t.duration);
  const close = list.filter((x) => !t.duration || off(x.duration) <= 4).sort((a, b) => off(a.duration) - off(b.duration));
  // Word timings are best, because karaoke styles can follow the voice exactly.
  for (const x of close) { const lrc = x.hasWordSync && x.lyricsfile ? lyricsfileToLrc(x.lyricsfile) : null; if (lrc) return parseLyrics(lrc, t.duration, 'LRCLIB, word by word'); }
  const best = close.find((x) => x.syncedLyrics) ?? close.find((x) => x.plainLyrics) ?? list.find((x) => x.plainLyrics);
  if (!best) return null;
  // Timings only fit if the recording is the same length.
  const text = close.includes(best) && best.syncedLyrics ? best.syncedLyrics : best.plainLyrics;
  return text ? parseLyrics(text, t.duration, 'LRCLIB') : null;
}
