import { useSettings } from '../app/settings';
import { db } from '../library/db';
import { useLibrary } from '../library/store';
import type { Track } from '../library/types';
import { canSpotify } from '../web/host';

/**
 * YouTube, through its official Data API and embedded player. The person uses a free API key of their own.
 * YouTube's rules shape the rest: results keep their own words and order, are never mixed with another source's, and
 * details are refreshed or dropped within 30 days. https://developers.google.com/youtube/terms/developer-policies
 */
/** The player needs a real address to report to YouTube, so a file opened from disk or an embedded page can't use it. */
export const canYouTube = canSpotify;
export const validKey = (k: string) => /^[\w-]{30,60}$/.test(k);
/** True when YouTube is the main source and ready to use. */
export const youTubeOn = (s = useSettings.getState()) => canYouTube && s.main === 'youtube' && validKey(s.youtubeKey);
export const useYouTubeOn = () => useSettings((s) => youTubeOn(s));
export const videoId = (id: string) => id.replace(/^yt:/, '');
export const watchUrl = (id: string) => `https://www.youtube.com/watch?v=${encodeURIComponent(videoId(id))}`;

interface Video { id: string; snippet?: { title?: string; channelTitle?: string; publishedAt?: string; thumbnails?: Record<string, { url: string; width?: number }> }; contentDetails?: { duration?: string } }
/** "PT1H2M3S" in seconds. */
export function seconds(iso = ''): number { const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso); return m ? (+(m[1] ?? 0) * 24 + +(m[2] ?? 0)) * 3600 + +(m[3] ?? 0) * 60 + +(m[4] ?? 0) : 0; }
export function toVideo(v: Video): Track | null {
  const s = v.snippet, duration = seconds(v.contentDetails?.duration);
  if (!v.id || !s?.title || !duration) return null; // Live streams have no length.
  const t = s.thumbnails ?? {}, art = (t.medium ?? t.high ?? t.default)?.url, by = s.channelTitle || 'YouTube';
  return { id: `yt:${v.id}`, source: 'youtube', title: s.title, artist: by, albumArtist: by, album: 'YouTube', genre: '', trackNo: 0, duration, art: art?.startsWith('https://') ? art : undefined, addedAt: Date.now(), format: 'YouTube', url: watchUrl(v.id), checked: Date.now() };
}

export class YouTubeError extends Error { constructor(message: string, readonly reason = '') { super(message); } }
async function api<T>(path: string, params: Record<string, string>, key = useSettings.getState().youtubeKey): Promise<T> {
  let r: Response;
  try { r = await fetch(`https://www.googleapis.com/youtube/v3/${path}?${new URLSearchParams(params)}`, { headers: { 'X-Goog-Api-Key': key } }); }
  catch { throw new YouTubeError("YouTube can't be reached. Check your connection."); }
  const j = await r.json().catch(() => ({})) as T & { error?: { errors?: { reason?: string }[]; status?: string; details?: { reason?: string }[] } };
  if (r.ok) return j;
  const why = [...(j.error?.details ?? []), ...(j.error?.errors ?? [])].map((x) => x.reason ?? '').join(' ');
  throw new YouTubeError(
    /quota|rateLimit/i.test(why) || r.status === 429 ? "You've used today's YouTube searches. YouTube allows 100 a day and starts again at midnight Pacific time. Songs you've already found still play."
      : /API_KEY_INVALID|keyInvalid/.test(why) ? "YouTube doesn't know that API key. Copy it again from Google Cloud."
      : /SERVICE_DISABLED|accessNotConfigured/.test(why) ? 'Turn on YouTube Data API v3 for this key in Google Cloud, then wait a few minutes.'
      : /BLOCKED|ipRefererBlocked|forbidden/i.test(why) || r.status === 403 ? 'This key is restricted in a way that blocks Gatefold. In Google Cloud, set Application restrictions to None.'
      : `YouTube didn't answer properly (code ${r.status}). Try again in a minute.`, why);
}
const videos = async (ids: string[]): Promise<Track[]> => {
  const got = (await api<{ items?: Video[] }>('videos', { part: 'snippet,contentDetails', id: ids.join(','), maxResults: '50' })).items ?? [], by = new Map(got.map((v) => [v.id, toVideo(v)]));
  return ids.map((id) => by.get(id)).filter((t): t is Track => !!t);
};
// Kept for this visit only, because searches are limited to 100 a day.
const seen = new Map<string, Promise<Track[]>>();
const once = (key: string, f: () => Promise<Track[]>) => { let p = seen.get(key); if (!p) { p = f(); seen.set(key, p); p.catch(() => seen.delete(key)); } return p; };
export const known = (q: string) => seen.has(`q ${q.toLowerCase()}`);
export const searchYouTube = (q: string) => once(`q ${q.toLowerCase()}`, async () => {
  const r = await api<{ items?: { id?: { videoId?: string } }[] }>('search', { part: 'id', type: 'video', videoEmbeddable: 'true', videoSyndicated: 'true', videoCategoryId: '10', maxResults: '25', q });
  const ids = (r.items ?? []).map((x) => x.id?.videoId).filter((x): x is string => !!x);
  return ids.length ? videos(ids) : [];
});
const region = () => { const r = /[-_]([A-Z]{2})\b/.exec(navigator.language)?.[1]; return r ?? 'GB'; };
/** What's popular in music now. This doesn't use up a search. */
export const popularMusic = () => once('popular', async () => ((await api<{ items?: Video[] }>('videos', { part: 'snippet,contentDetails', chart: 'mostPopular', videoCategoryId: '10', maxResults: '24', regionCode: region() })).items ?? []).map(toVideo).filter((t): t is Track => !!t));
/** Checks a key without using up a search. */
export const testKey = (key: string) => api('videos', { part: 'id', chart: 'mostPopular', maxResults: '1' }, key);

/** YouTube's details may be kept for 30 days, so older ones are fetched again, and dropped when that isn't possible. */
const DAY = 864e5;
export async function refreshVideos() {
  const old = Object.values(useLibrary.getState().tracks).filter((t) => t.source === 'youtube' && Date.now() - (t.checked ?? 0) > 25 * DAY);
  const save = (l: Track[]) => { useLibrary.setState((s) => ({ tracks: { ...s.tracks, ...Object.fromEntries(l.map((t) => [t.id, t])) } })); l.forEach((t) => void db.set('tracks', t.id, t).catch(() => {})); };
  for (let i = 0; i < old.length; i += 50) {
    const part = old.slice(i, i + 50);
    try {
      if (!youTubeOn()) throw 0;
      const got = new Map((await videos(part.map((t) => videoId(t.id)))).map((t) => [t.id, t]));
      save(part.filter((t) => got.has(t.id)).map((t) => ({ ...got.get(t.id)!, addedAt: t.addedAt })));
      for (const t of part) if (!got.has(t.id)) await useLibrary.getState().removeTrack(t.id);
    } catch { save(part.filter((t) => Date.now() - (t.checked ?? 0) > 30 * DAY && t.art).map((t) => ({ ...t, title: 'YouTube video', artist: 'YouTube', albumArtist: 'YouTube', art: undefined }))); }
  }
}
