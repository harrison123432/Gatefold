import { desktop } from '../desktop/api';
import { toast } from '../app/ui';
import { onWeb } from '../web/host';
import { here, uriOf } from '../web/spotifyPlayer';
import { api, SpotifyError, useSpotify, type Device } from '../providers/spotify';

/**
 * Plays Spotify songs in the person's own Spotify app, or in the page itself on the website, using Spotify's official player controls.
 * Gatefold sends it a list of songs, then checks now and then what is really playing.
 */
export interface Heard { playing: boolean; time: number; id: string; name: string; volume?: number }
interface Answer { is_playing: boolean; progress_ms: number | null; shuffle_state?: boolean; repeat_state?: string; item?: { uri: string; name: string } | null; device?: { id: string; volume_percent?: number | null } }
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const LIST = 100;

export async function devices(): Promise<Device[]> { return ((await api<{ devices: Device[] }>('/me/player/devices'))?.devices ?? []).filter((d) => d.id && !d.is_restricted); }
async function device(): Promise<string> {
  // The website plays here unless another device was picked, so music never starts in a different room by surprise.
  if (onWeb) { const device = await here.ready(); useSpotify.setState({ device }); return device; }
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
  async play(ids: string[], seconds = 0, volume = 80) {
    here.unlock();
    if (onWeb) void here.setVolume(volume);
    const go = () => api(at('/me/player/play'), 'PUT', { uris: ids.slice(0, LIST), position_ms: Math.round(seconds * 1000) });
    if (!useSpotify.getState().device) await device();
    try { await go(); } catch (e) { if ((e as SpotifyError).status !== 404) throw e; useSpotify.setState({ device: '' }); if (onWeb) await wait(1000); await device(); await go(); }
    if (here.active()) await here.started(ids[0]);
  },
  async resume() {
    here.unlock();
    if (here.active() && (await here.state())) await here.resume(); else await api(at('/me/player/play'), 'PUT');
  },
  pause: () => here.active() ? here.pause() : api(at('/me/player/pause'), 'PUT'),
  seek: (s: number) => here.active() ? here.seek(s) : api(at(`/me/player/seek?position_ms=${Math.round(s * 1000)}`), 'PUT'),
  volume: (v: number) => here.active() ? here.setVolume(v) : api(at(`/me/player/volume?volume_percent=${Math.round(v)}`), 'PUT'),
  async hear(repeatOne: boolean): Promise<Heard | null> {
    if (here.active()) {
      const s = await here.state(), t = s?.track_window.current_track;
      if (!s || !t) return null;
      if (!s.paused && s.shuffle) await api(at('/me/player/shuffle?state=false'), 'PUT').catch(() => {});
      if (!s.paused && s.repeat_mode !== (repeatOne ? 2 : 0)) await api(at(`/me/player/repeat?state=${repeatOne ? 'track' : 'off'}`), 'PUT').catch(() => {});
      return { playing: !s.paused, time: s.position / 1000, id: uriOf(t), name: t.name };
    }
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
