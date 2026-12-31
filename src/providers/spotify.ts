import { create } from 'zustand';
import { useSettings } from '../app/settings';
import { toast } from '../app/ui';
import { desktop } from '../desktop/api';
import type { Track } from '../library/types';

/**
 * Spotify, through its official Web API. Sign-in needs no password or secret here, and nothing from Spotify is written
 * to the library: songs, covers and names stay in memory and go when Spotify is disconnected.
 */
export const REDIRECT = 'http://127.0.0.1:8974/callback';
const SCOPES = 'user-read-playback-state user-modify-playback-state user-read-currently-playing user-library-read user-library-modify playlist-read-private playlist-read-collaborative user-top-read user-read-recently-played';
interface Token { access: string; until: number; refresh: string }
export interface Device { id: string; name: string; type: string; is_active: boolean; is_restricted: boolean }
export const useSpotify = create<{ on: boolean; busy: boolean; name: string; device: string; saved: Record<string, boolean> }>(() => ({ on: false, busy: false, name: '', device: '', saved: {} }));
export class SpotifyError extends Error { constructor(message: string, readonly reason = '', readonly status = 0) { super(message); } }

let token: Token | null = null, refreshing: Promise<void> | null = null;
const cache = new Map<string, unknown>();
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const random = (n: number) => b64(crypto.getRandomValues(new Uint8Array(n)));

async function askToken(body: Record<string, string>) {
  let r: Response;
  try { r = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) }); }
  catch { throw new SpotifyError("Spotify can't be reached. Check your connection."); }
  const j = await r.json().catch(() => ({})) as { access_token?: string; expires_in?: number; refresh_token?: string; error?: string };
  if (!r.ok || !j.access_token) throw new SpotifyError(j.error === 'invalid_client' ? "Spotify doesn't know that Client ID. Copy it again from your Spotify dashboard." : 'Spotify needs you to connect again.', j.error ?? '', r.status);
  token = { access: j.access_token, until: Date.now() + (j.expires_in ?? 3600) * 1000 - 60_000, refresh: j.refresh_token ?? token?.refresh ?? '' };
  await desktop?.secretSet(token.refresh);
}
async function fresh(force = false) {
  if (!token) throw new SpotifyError('Connect Spotify first.');
  if (!force && Date.now() < token.until) return;
  refreshing ??= askToken({ grant_type: 'refresh_token', refresh_token: token.refresh, client_id: useSettings.getState().spotifyId }).finally(() => { refreshing = null; });
  try { await refreshing; } catch (e) { if ((e as SpotifyError).status === 400) await disconnect(); throw e; }
}

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T | null> {
  await fresh();
  const send = () => fetch(`https://api.spotify.com/v1${path}`, { method, headers: { authorization: `Bearer ${token!.access}`, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let r: Response;
  try { r = await send(); if (r.status === 401) { await fresh(true); r = await send(); } } catch (e) { if (e instanceof SpotifyError) throw e; throw new SpotifyError("Spotify can't be reached. Check your connection."); }
  const text = await r.text(); let j: unknown = null;
  try { j = text ? JSON.parse(text) : null; } catch { /* Some player commands answer with plain text. */ }
  if (r.ok) return j as T;
  const err = (j as { error?: { message?: string; reason?: string }; reason?: string } | null), reason = err?.error?.reason ?? err?.reason ?? '';
  throw new SpotifyError(
    reason === 'QUOTA_EXCEEDED' ? "Gatefold has used up Spotify's allowance for now. Try again later." : r.status === 429 ? 'Spotify asked Gatefold to slow down. Try again in a minute.'
      : reason === 'PREMIUM_REQUIRED' ? 'Spotify only allows this with a Premium account.' : reason === 'NO_ACTIVE_DEVICE' ? 'Open the Spotify app, then press play again.'
      : r.status === 403 ? "Spotify didn't allow that. If you just made your Spotify app, check your account is listed under its User Management." : r.status === 404 ? "Spotify couldn't find that." : `Spotify didn't answer properly (code ${r.status}). Try again in a minute.`, reason, r.status);
}
/** Reads once and remembers it for this visit, to stay well inside Spotify's request allowance. */
export async function read<T>(path: string, keepMinutes = 5): Promise<T> {
  const hit = cache.get(path) as { at: number; v: T } | undefined;
  if (hit && Date.now() - hit.at < keepMinutes * 60_000) return hit.v;
  const v = (await api<T>(path)) as T; cache.set(path, { at: Date.now(), v }); return v;
}

async function welcome() { const me = await api<{ display_name?: string; id: string }>('/me'); useSpotify.setState({ on: true, name: me?.display_name || me?.id || '' }); }
export async function connect() {
  if (!desktop) return;
  const clientId = useSettings.getState().spotifyId, verifier = random(48), state = random(18);
  useSpotify.setState({ busy: true });
  try {
    const challenge = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    const r = await desktop.spotifySignIn({ clientId, challenge, state, scope: SCOPES });
    if (!r.code || !r.redirect) throw new SpotifyError(r.error || "Spotify wasn't connected.");
    await askToken({ grant_type: 'authorization_code', code: r.code, redirect_uri: r.redirect, client_id: clientId, code_verifier: verifier });
    await welcome(); toast('Spotify is connected.');
  } catch (e) { token = null; await desktop.secretSet(''); toast((e as Error).message, { bad: true }); }
  useSpotify.setState({ busy: false });
}
/** Things to stop or forget when Spotify goes. */
export const onDisconnect = new Set<() => void>();
export async function disconnect() {
  onDisconnect.forEach((f) => f());
  token = null; cache.clear(); await desktop?.secretSet('');
  useSpotify.setState({ on: false, name: '', device: '', saved: {} });
}
/** Signs back in quietly when the app opens. */
export async function resumeSpotify() {
  const refresh = await desktop?.secretGet();
  if (!refresh || !useSettings.getState().spotifyId) return;
  token = { access: '', until: 0, refresh };
  // Trust the saved sign-in while offline, so Audius doesn't come and go with the connection.
  useSpotify.setState({ on: true });
  await welcome().catch(() => {});
}

/* ---------- Reading Spotify's answers ---------- */
interface Img { url: string; width?: number | null }
export interface RawTrack { type?: string; id?: string | null; uri: string; name: string; duration_ms: number; track_number?: number; is_local?: boolean; is_playable?: boolean; artists?: { id?: string; name: string }[]; album?: { id?: string; name: string; images?: Img[]; release_date?: string } }
export interface Item { id: string; name: string; images?: Img[] | null; uri: string; artists?: { name: string }[]; owner?: { display_name?: string }; external_urls?: { spotify?: string } }
export const picture = (l?: Img[] | null) => { const s = (l ?? []).filter((i) => i.url?.startsWith('https://')); return (s.find((i) => (i.width ?? 0) >= 250 && (i.width ?? 0) <= 700) ?? s[0])?.url; };
export const openUrl = (kind: string, id: string) => `https://open.spotify.com/${kind}/${encodeURIComponent(id)}`;
export function toTrack(r: RawTrack | null | undefined, album?: RawTrack['album']): Track | null {
  if (!r || !r.id || r.is_local || r.is_playable === false || (r.type && r.type !== 'track')) return null;
  const a = r.album ?? album, by = (r.artists ?? []).map((x) => x.name).join(', ') || 'Unknown artist';
  return { id: r.uri, source: 'spotify', title: r.name, artist: by, albumArtist: by, album: a?.name ?? '', genre: '', trackNo: r.track_number ?? 0, duration: r.duration_ms / 1000, art: picture(a?.images), addedAt: 0, format: 'Spotify', url: openUrl('track', r.id), links: { artist: r.artists?.[0]?.id, album: a?.id } };
}
export const toTracks = (l: (RawTrack | null | undefined)[], album?: RawTrack['album']) => l.map((r) => toTrack(r, album)).filter((t): t is Track => !!t);

/* ---------- Liked songs ---------- */
export async function checkSaved(tracks: Track[]) {
  const known = useSpotify.getState().saved, ask = [...new Set(tracks.map((t) => t.id))].filter((id) => !(id in known)).slice(0, 80);
  for (let i = 0; i < ask.length; i += 40) {
    const part = ask.slice(i, i + 40), r = await api<boolean[]>(`/me/library/contains?uris=${encodeURIComponent(part.join(','))}`).catch(() => null);
    if (r) useSpotify.setState((s) => ({ saved: { ...s.saved, ...Object.fromEntries(part.map((id, k) => [id, r[k] === true])) } }));
  }
}
export async function toggleSaved(t: Track) {
  const was = !!useSpotify.getState().saved[t.id], mark = (v: boolean) => useSpotify.setState((s) => ({ saved: { ...s.saved, [t.id]: v } }));
  mark(!was);
  try { await api(`/me/library?uris=${encodeURIComponent(t.id)}`, was ? 'DELETE' : 'PUT'); for (const k of cache.keys()) if (k.startsWith('/me/tracks')) cache.delete(k); }
  catch (e) { mark(was); toast((e as Error).message, { bad: true }); }
}
