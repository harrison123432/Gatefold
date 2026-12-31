import { create } from 'zustand';
import { engine } from '../audio/engine';
import { usePlayer, useProgress } from '../audio/player';
import { useSettings } from '../app/settings';
import { toast } from '../app/ui';
import { useLibrary } from '../library/store';
import { useTheme } from '../theme/store';
import { resumeSpotify } from '../providers/spotify';
import { desktop, type Update } from './api';

export { desktop };

export const useDesktop = create<{ update: Update; discord: string }>(() => ({ update: { state: 'idle' }, discord: '' }));

export function startDesktop() {
  if (!desktop) return;
  const d = desktop;
  document.documentElement.dataset.desktop = d.platform;
  const bar = () => d.setTitleBar(useTheme.getState().theme.colors.textMuted);
  bar(); useTheme.subscribe((a, b) => { if (a.theme.colors.textMuted !== b.theme.colors.textMuted) bar(); });
  void resumeSpotify();
  d.onUpdate((s) => {
    useDesktop.setState((o) => ({ update: { ...o.update, ...s } }));
    if (s.state === 'ready') toast(`Gatefold ${s.version ?? ''} is ready to install.`, { action: { label: 'Restart now', run: () => d.installUpdate() } });
  });

  // Discord is told about a change of song, a pause or a jump, never on every tick, because it limits how often it listens.
  let last = '', timer: ReturnType<typeof setTimeout> | undefined;
  const send = async () => {
    const { discordOn, discordId } = useSettings.getState(), p = usePlayer.getState(), t = useLibrary.getState().tracks[p.queue[p.index]];
    if (!discordOn || !/^\d{17,20}$/.test(discordId)) { if (last) { last = ''; await d.setPresence({ id: '' }); } useDesktop.setState({ discord: '' }); return; }
    // Spotify has its own Discord link, so its songs aren't announced twice.
    const live = p.playing && !p.loading && t && t.source !== 'spotify', start = Date.now() - (engine.time / p.rate) * 1000, len = useProgress.getState().duration;
    const key = live ? `${discordId}|${t.id}|${p.rate}|${Math.round(start / 3000)}` : `${discordId}|idle`;
    if (key === last) return;
    last = key;
    const r = await d.setPresence(live ? { id: discordId, title: t.title, artist: t.artist, album: t.album, art: t.art, start, end: start + (len / p.rate) * 1000 } : { id: discordId });
    useDesktop.setState({ discord: r.ok ? 'Connected to Discord.' : (r.error ?? '') });
    if (!r.ok) last = '';
  };
  const soon = () => { clearTimeout(timer); timer = setTimeout(() => void send(), 1200); };
  usePlayer.subscribe(soon); useSettings.subscribe((a, b) => { if (a.discordOn !== b.discordOn || a.discordId !== b.discordId) soon(); });
  setInterval(soon, 20_000); soon();
}
