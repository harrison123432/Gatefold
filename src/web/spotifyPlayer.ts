import { toast } from '../app/ui';
import { accessToken, useSpotify } from '../providers/spotify';
import { onWeb } from './host';

/** Spotify's official player for web pages (Web Playback SDK). It makes this browser tab a place Spotify can play. */
interface SdkTrack { uri: string; name: string; linked_from?: { uri?: string | null } | null }
export interface SdkState { paused: boolean; position: number; repeat_mode: number; shuffle: boolean; track_window: { current_track: SdkTrack | null } }
interface Sdk {
  connect(): Promise<boolean>; disconnect(): void; addListener(e: string, f: (x: never) => void): void; getCurrentState(): Promise<SdkState | null>;
  setVolume(v: number): Promise<void>; pause(): Promise<void>; resume(): Promise<void>; seek(ms: number): Promise<void>; activateElement?(): Promise<void>;
}
type Page = typeof globalThis & { Spotify?: { Player: new (o: { name: string; getOAuthToken(f: (t: string) => void): void; volume: number; enableMediaSession: boolean }) => Sdk }; onSpotifyWebPlaybackSDKReady?: () => void };
const page = globalThis as Page, wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const BLOCKED = "Spotify's player couldn't load in this browser. An ad blocker or the network you're on may be stopping it.";

let player: Sdk | null = null, id = '', problem = '', loading: Promise<void> | null = null, volume = 0.8;
/** Told when a song starts, stops or changes. */
export const onWebChange = new Set<() => void>();
export const uriOf = (t: SdkTrack) => t.linked_from?.uri || t.uri;

function load() {
  return (loading ??= new Promise<void>((ok, no) => {
    page.onSpotifyWebPlaybackSDKReady = () => ok();
    const s = document.createElement('script'); s.src = 'https://sdk.scdn.co/spotify-player.js'; s.async = true;
    s.onerror = () => { loading = null; s.remove(); no(new Error(BLOCKED)); };
    document.head.append(s);
  }));
}
async function begin() {
  if (player) return;
  problem = '';
  try { await load(); } catch (e) { problem = (e as Error).message; return; }
  if (player || !useSpotify.getState().on) return;
  const p = new page.Spotify!.Player({ name: 'Gatefold', volume, enableMediaSession: true, getOAuthToken: (f) => void accessToken().then(f).catch(() => {}) });
  player = p;
  const bad = (event: string, text: string) => p.addListener(event, () => { problem = text; toast(text, { bad: true }); });
  p.addListener('ready', (x: { device_id: string }) => { const old = id; id = x.device_id; problem = ''; const d = useSpotify.getState().device; if (!d || d === old) useSpotify.setState({ device: id }); });
  p.addListener('not_ready', () => { if (useSpotify.getState().device === id) useSpotify.setState({ device: '' }); id = ''; });
  p.addListener('player_state_changed', () => onWebChange.forEach((f) => f()));
  bad('initialization_error', "This browser can't play Spotify, because protected music playback is missing or turned off.");
  bad('authentication_error', 'Spotify needs you to disconnect and connect again.');
  bad('account_error', 'Playing Spotify here needs a full Premium account.');
  await p.connect();
}
function end() { player?.disconnect(); player = null; id = ''; }

export function startSpotifyPlayer() {
  if (!onWeb) return;
  const follow = (on: boolean) => { if (on) void begin(); else end(); };
  follow(useSpotify.getState().on);
  useSpotify.subscribe((a, b) => { if (a.on !== b.on) follow(a.on); });
}

export const here = {
  /** True when songs should come out of this page, not another of the person's devices. */
  active: () => !!id && useSpotify.getState().device === id,
  /** Phones only allow sound that starts from a tap, so this has to run straight away in the tap itself. */
  unlock: () => { void player?.activateElement?.()?.catch(() => {}); },
  async ready(): Promise<string> {
    if (!player) void begin();
    for (let i = 0; i < 60 && !id && !problem; i++) await wait(250);
    if (!id) throw new Error(problem || "Spotify's player is taking too long to start. Check your connection and try again.");
    return id;
  },
  state: async () => (await player?.getCurrentState()) ?? null,
  /** Waits until the song can really be heard. */
  async started(uri: string) {
    let nudged = false;
    for (let i = 0; i < 40; i++) {
      const s = await here.state(), t = s?.track_window.current_track;
      // Spotify sometimes swaps in another copy of a song, so after a while any song will do.
      if (s && t && (uriOf(t) === uri || t.uri === uri || i > 16)) {
        if (!s.paused) return;
        if (!nudged && i > 3) { nudged = true; await player?.resume(); }
      }
      await wait(200);
    }
    throw new Error('The song is ready. Press play once more to start it.');
  },
  setVolume: (v: number) => { volume = v / 100; return player?.setVolume(volume) ?? Promise.resolve(); },
  pause: async () => { await player?.pause(); }, resume: async () => { await player?.resume(); }, seek: async (s: number) => { await player?.seek(Math.round(s * 1000)); },
};
