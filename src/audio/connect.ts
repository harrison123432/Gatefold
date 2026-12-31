import { desktop } from '../desktop/api';
import { toast } from '../app/ui';
import { api, SpotifyError, useSpotify, type Device } from '../providers/spotify';

/**
 * Plays Spotify songs in the person's own Spotify app, using Spotify's official player controls.
 * Gatefold sends it a list of songs, then checks now and then what is really playing.
 */
export interface Heard { playing: boolean; time: number; id: string; name: string; volume?: number }
interface Answer { is_playing: boolean; progress_ms: number | null; shuffle_state?: boolean; repeat_state?: string; item?: { uri: string; name: string } | null; device?: { id: string; volume_percent?: number | null } }
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const LIST = 100;

export async function devices(): Promise<Device[]> { return ((await api<{ devices: Device[] }>('/me/player/devices'))?.devices ?? []).filter((d) => d.id && !d.is_restricted); }
async function device(): Promise<string> {
  const pick = (l: Device[]) => l.find((d) => d.id === useSpotify.getState().device) ?? l.find((d) => d.is_active) ?? l.find((d) => d.type === 'Computer') ?? l[0];
  let d = pick(await devices());
  if (!d && (await desktop?.openSpotify())) {
    toast('Opening Spotify…');
    for (let i = 0; i < 10 && !d; i++) { await wait(2000); d = pick(await devices()); }
  }
  if (!d) throw new SpotifyError('Open the Spotify app on this computer, then press play again.');
  useSpotify.setState({ device: d.id });
  return d.id;
}
const at = (path: string) => `${path}${path.includes('?') ? '&' : '?'}device_id=${encodeURIComponent(useSpotify.getState().device)}`;

export const remote = {
  async play(ids: string[], seconds = 0) {
    const go = () => api(at('/me/player/play'), 'PUT', { uris: ids.slice(0, LIST), position_ms: Math.round(seconds * 1000) });
    if (!useSpotify.getState().device) await device();
    try { await go(); } catch (e) { if ((e as SpotifyError).status !== 404) throw e; useSpotify.setState({ device: '' }); await device(); await go(); }
  },
  resume: () => api(at('/me/player/play'), 'PUT'),
  pause: () => api(at('/me/player/pause'), 'PUT'),
  seek: (s: number) => api(at(`/me/player/seek?position_ms=${Math.round(s * 1000)}`), 'PUT'),
  volume: (v: number) => api(at(`/me/player/volume?volume_percent=${Math.round(v)}`), 'PUT'),
  async hear(repeatOne: boolean): Promise<Heard | null> {
    const r = await api<Answer>('/me/player');
    if (!r?.item) return null;
    // Gatefold decides the order, so Spotify's own shuffle and repeat have to match it.
    if (r.is_playing && r.shuffle_state) await api(at('/me/player/shuffle?state=false'), 'PUT').catch(() => {});
    if (r.is_playing && r.repeat_state && r.repeat_state !== (repeatOne ? 'track' : 'off')) await api(at(`/me/player/repeat?state=${repeatOne ? 'track' : 'off'}`), 'PUT').catch(() => {});
    return { playing: r.is_playing, time: (r.progress_ms ?? 0) / 1000, id: r.item.uri, name: r.item.name, volume: r.device?.volume_percent ?? undefined };
  },
};
/** Finds the song Spotify is on in our queue, looking ahead first. Spotify sometimes swaps in another copy of a song, so names count too. */
export function locate(queue: string[], index: number, heard: { id: string; name: string }, title: (id: string) => string | undefined): number {
  const same = (i: number) => queue[i] === heard.id, order = [...queue.keys()].map((k) => (index + k) % queue.length);
  return order.find(same) ?? [index, index + 1].find((i) => i < queue.length && title(queue[i]) === heard.name) ?? -1;
}
