import { create } from 'zustand';
import { db, saveSoon } from '../library/db';

export type Language = 'en' | 'es' | 'fr' | 'de' | 'pt' | 'it' | 'nl' | 'pl' | 'tr' | 'uk' | 'ja';
export type MainSource = 'spotify' | 'youtube';
export const defaults = {
  /** What Search and Home use. Chosen once and remembered. */
  main: 'spotify' as MainSource,
  /** The person's own YouTube Data API key. Left out of backups. */
  youtubeKey: '',
  language: 'en' as Language,
  startScreen: 'home' as 'home' | 'search' | 'library' | 'liked' | 'studio',
  startup: 'remember' as 'fresh' | 'remember',
  startVolume: 80,
  crossfade: 0,
  spreadArtists: true,
  shuffle: false,
  repeat: 'off' as 'off' | 'all' | 'one',
  hardware: true,
  reducedMotion: 'system' as 'system' | 'on' | 'off',
  performance: 'balanced' as 'smooth' | 'balanced' | 'saver',
  renderScale: 100,
  pauseUnfocused: false,
  online: true,
  findLyrics: true,
  /** The Client ID of the person's own Spotify developer app. It isn't a secret. */
  spotifyId: '',
  /** On the website: stay signed in after the tab closes. */
  spotifyKeep: true,
  discordOn: false,
  discordId: '',
};
export type Settings = typeof defaults;
export const useSettings = create<Settings & { update(p: Partial<Settings>): void }>((set) => ({ ...defaults, update: (p) => set(p) }));
export const settingsData = (): Settings => { const s = useSettings.getState(); return Object.fromEntries(Object.keys(defaults).map((k) => [k, s[k as keyof Settings]])) as Settings; };

const ALLOWED: Partial<Record<keyof Settings, readonly unknown[]>> = {
  language: ['en', 'es', 'fr', 'de', 'pt', 'it', 'nl', 'pl', 'tr', 'uk', 'ja'], startScreen: ['home', 'search', 'library', 'liked', 'studio'], startup: ['fresh', 'remember'], repeat: ['off', 'all', 'one'], main: ['spotify', 'youtube'],
  reducedMotion: ['system', 'on', 'off'], performance: ['smooth', 'balanced', 'saver'],
};
const LIMITS: Partial<Record<keyof Settings, [number, number]>> = { startVolume: [0, 100], crossfade: [0, 12], renderScale: [40, 100] };
export function restoreSettings(raw: unknown) {
  if (!raw || typeof raw !== 'object') return;
  const out: Record<string, unknown> = {};
  for (const [k, d] of Object.entries(defaults) as [keyof Settings, unknown][]) {
    const v = (raw as Record<string, unknown>)[k], lim = LIMITS[k];
    if (typeof v === typeof d && (!ALLOWED[k] || ALLOWED[k]!.includes(v)) && (!lim || ((v as number) >= lim[0] && (v as number) <= lim[1]))) out[k] = v;
  }
  useSettings.setState(out);
}
export async function loadSettings(onError: (e: unknown) => void) {
  restoreSettings(await db.get('kv', 'settings').catch(() => undefined));
  useSettings.subscribe(() => saveSoon('settings', settingsData, onError));
}
