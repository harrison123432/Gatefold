import type { Track } from '../library/types';

/** Audius is an open music network that streams full songs without an account. */
const API = 'https://api.audius.co/v1';
const APP = 'app_name=gatefold';
interface Raw { id: string; title: string; duration: number; genre?: string; release_date?: string; is_streamable?: boolean; is_downloadable?: boolean; user?: { name?: string }; artwork?: Record<string, unknown> | null }

async function call(path: string, signal?: AbortSignal): Promise<Track[]> {
  let res: Response;
  try { res = await fetch(`${API}${path}${path.includes('?') ? '&' : '?'}${APP}`, { signal }); }
  catch (e) { if ((e as Error).name === 'AbortError') throw e; throw new Error("Audius can't be reached from here. Check your connection. The online preview blocks it, but the downloaded app doesn't."); }
  if (!res.ok) throw new Error(`Audius didn't answer properly (code ${res.status}). Try again in a minute.`);
  const body = (await res.json()) as { data?: Raw[] };
  return (body.data ?? []).filter((r) => r && typeof r.id === 'string' && r.is_streamable !== false).map(toTrack);
}
const https = (v: unknown) => (typeof v === 'string' && v.startsWith('https://') ? v : undefined);
const toTrack = (r: Raw): Track => ({
  id: `audius:${r.id}`, source: 'audius', title: String(r.title ?? 'Untitled'), artist: String(r.user?.name ?? 'Unknown artist'), albumArtist: String(r.user?.name ?? 'Unknown artist'),
  album: 'Audius', genre: String(r.genre ?? ''), trackNo: 0, duration: Number(r.duration) || 0, art: https(r.artwork?.['480x480']) ?? https(r.artwork?.['150x150']),
  addedAt: Date.now(), format: 'Stream', downloadable: r.is_downloadable === true,
});
export const searchAudius = (q: string, signal?: AbortSignal) => call(`/tracks/search?query=${encodeURIComponent(q)}`, signal);
export const trendingAudius = (genre: string) => call(`/tracks/trending${genre ? `?genre=${encodeURIComponent(genre)}` : ''}`);
export const audiusStream = (id: string) => `${API}/tracks/${encodeURIComponent(id.replace('audius:', ''))}/stream?${APP}`;
