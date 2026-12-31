import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { usePlayer, useCurrent, useProgress } from '../audio/player';
import { Backdrop, useArtColors } from '../background/Backdrop';
import { useLibrary } from '../library/store';
import { AlbumScreen, ArtistScreen, LibraryScreen, LikedScreen, MixScreen, OfflineScreen, PlaylistScreen, PlaylistsScreen, RecentScreen } from '../screens/Library';
import { Home } from '../screens/Home';
import { SearchScreen } from '../screens/Search';
import { SettingsScreen } from '../screens/Settings';
import { LyricsScreen } from '../screens/Lyrics';
import { SpotifyScreen } from '../screens/Spotify';
import { YouTubeSetup } from '../screens/YouTube';
import { Stage, useStage } from '../youtube/Stage';
import { readProfileFile } from '../studio/profiles';
import { Studio } from '../studio/Studio';
import { MiniPlayer } from '../desktop/MiniPlayer';
import { mix, readable } from '../theme/color';
import { cssVars, loadThemeFonts } from '../theme/css';
import { backgroundFor, type ScreenKey } from '../theme/schema';
import { allProfiles, useTheme } from '../theme/store';
import { Button, IconButton } from '../ui/kit';
import { Dock, Overlay, Queue, toggleFullscreen, useLook } from '../ui/Player';
import { Sidebar, TabBar } from '../ui/Sidebar';
import { importMusic } from './importMusic';
import { useReduced } from './motion';
import { useSettings } from './settings';
import { dismiss, screenFromHash, toast, useUi, type Route } from './ui';

const SCREEN_BG: Partial<Record<Route['screen'], ScreenKey>> = { home: 'home', search: 'search', studio: 'studio', library: 'library', liked: 'library', recent: 'library', offline: 'library', album: 'library', artist: 'library', playlist: 'library', playlists: 'library', mix: 'library', spotify: 'library', lyrics: 'library' };

function Page({ route: r }: { route: Route }) {
  switch (r.screen) {
    case 'home': return <Home />; case 'search': return <SearchScreen />; case 'library': return <LibraryScreen />; case 'playlists': return <PlaylistsScreen />;
    case 'liked': return <LikedScreen />; case 'recent': return <RecentScreen />; case 'offline': return <OfflineScreen />; case 'preferences': return <SettingsScreen />; case 'studio': return <Studio />;
    case 'album': return <AlbumScreen id={r.arg!} />; case 'artist': return <ArtistScreen name={r.arg!} />; case 'playlist': return <PlaylistScreen id={r.arg!} />; case 'mix': return <MixScreen id={r.arg!} />; case 'lyrics': return <LyricsScreen />; case 'youtube': return <YouTubeSetup />; case 'spotify': return <SpotifyScreen key={r.arg ?? ''} arg={r.arg} />;
  }
}

export function App() {
  const { route, overlay, queueOpen, dialog, toasts } = useUi(), theme = useLook(), trying = useTheme((s) => s.trying), track = useCurrent(), reduced = useReduced(), stage = useStage();
  const language = useSettings((s) => s.language), hardware = useSettings((s) => s.hardware), importing = useLibrary((s) => s.importing);
  const art = useArtColors(theme.player.accentFromArt ? track?.art : undefined), [drop, setDrop] = useState(false);
  const accent = art ? readable(mix(art[0], art[1], 0.25), theme.colors.background, 4.5) : undefined;
  const still = reduced || !theme.motion.ui, bgKey = SCREEN_BG[route.screen] ?? 'app';
  useEffect(() => loadThemeFonts(theme), [theme.type.ui, theme.type.display, theme.lyrics.font]); // eslint-disable-line
  useEffect(() => { document.documentElement.lang = language; }, [language]);
  useEffect(() => { document.documentElement.style.fontSize = `${(16 * theme.type.scale) / 100}px`; document.body.style.background = theme.colors.background; document.querySelector('meta[name=color-scheme]')?.setAttribute('content', readable('#808080', theme.colors.background) > '#808080' ? 'dark' : 'light'); }, [theme.type.scale, theme.colors.background]);
  useEffect(() => { document.querySelector('.main')?.scrollTo(0, 0); }, [route]);
  useEffect(() => {
    const hash = () => { const s = screenFromHash(); if (s && s !== useUi.getState().route.screen) useUi.getState().go(s); };
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement, p = usePlayer.getState();
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || el.matches('input,textarea,select,[role=slider]') || document.querySelector('dialog[open],.menu')) return;
      const { time, duration } = useProgress.getState();
      if (e.key === ' ' && !el.matches('button,summary,a')) p.toggle();
      else if (e.key === 'ArrowRight' && e.shiftKey) p.next(); else if (e.key === 'ArrowLeft' && e.shiftKey) p.prev();
      else if (e.key === 'ArrowRight') p.seek(Math.min(duration, time + 5)); else if (e.key === 'ArrowLeft') p.seek(Math.max(0, time - 5));
      else if (e.key === 'm') p.toggleMute(); else if (e.key === 'l' && p.index >= 0) useUi.setState((s) => ({ overlay: s.overlay === 'lyrics' ? null : 'lyrics' }));
      else if (e.key === 'f') toggleFullscreen(); else if (e.key === '/') useUi.getState().go('search'); else return;
      e.preventDefault();
    };
    let depth = 0;
    const files = (e: DragEvent) => e.dataTransfer?.types.includes('Files');
    const enter = (e: DragEvent) => { if (files(e)) { depth++; setDrop(true); } }, leave = (e: DragEvent) => { if (files(e) && --depth <= 0) { depth = 0; setDrop(false); } };
    const over = (e: DragEvent) => { if (files(e)) e.preventDefault(); };
    const dropped = (e: DragEvent) => { if (!files(e)) return; e.preventDefault(); depth = 0; setDrop(false); const l = [...e.dataTransfer!.files], json = l.find((f) => /\.json$/i.test(f.name)); if (json) void readProfileFile(json); else void importMusic(l); };
    addEventListener('hashchange', hash); addEventListener('keydown', key); addEventListener('dragenter', enter); addEventListener('dragleave', leave); addEventListener('dragover', over); addEventListener('drop', dropped);
    return () => { removeEventListener('hashchange', hash); removeEventListener('keydown', key); removeEventListener('dragenter', enter); removeEventListener('dragleave', leave); removeEventListener('dragover', over); removeEventListener('drop', dropped); };
  }, []);
  const applyTrial = () => { const s = useTheme.getState(), p = s.trying!; if (allProfiles(s).some((x) => x.id === p.id)) s.apply(p.id); else s.saveAs(p.name, p.description, p.creator, p.theme); toast(`${p.name} applied.`); };
  return (
    <div className="app" key={language} style={cssVars(theme, accent)} data-side={theme.sidebar.position} data-side-style={theme.sidebar.style} data-mini={theme.sidebar.collapsed} data-dock={theme.player.position} data-queue={queueOpen} data-stage={stage ?? undefined} data-still={still} data-reduced={reduced} data-gpu={hardware}>
      {/* First, so buttons drawn over it later can still be clicked in the desktop app. */}
      <div className="titlebar" />
      <Backdrop bg={backgroundFor(theme, bgKey)} track={track} covered={!!overlay} screen={bgKey !== 'app' && theme.backgrounds[bgKey].custom ? bgKey : 'app'} />
      <div className="shell" inert={!!overlay}>
        <Sidebar /><main className="main"><div className="view" key={route.screen + (route.arg ?? '')}><Page route={route} /></div></main>
        {queueOpen && <aside className="queue-side" aria-label="Queue"><Queue /></aside>}<Dock /><TabBar />
      </div>
      {stage && <Stage />}
      {overlay && track && <Overlay />}
      {trying && <div className="trying" role="status"><span>Trying <b>{trying.name}</b></span><Button kind="quiet" onClick={() => useTheme.getState().tryOn(null)}>Cancel</Button><Button onClick={applyTrial}>Apply Profile</Button></div>}
      {drop && <div className="dropzone"><p>Drop songs to add them, or a .theme.json file to import a profile</p></div>}
      {dialog}<MiniPlayer />
      <div className="toasts" role="status" aria-live="polite">{importing && <div className="toast">Adding {importing.done} of {importing.total} songs…</div>}
        {toasts.map((x) => <div key={x.id} className={`toast${x.bad ? ' bad' : ''}`}><span>{x.text}</span>{x.action && <button className="link" onClick={() => { x.action!.run(); dismiss(x.id); }}>{x.action.label}</button>}<IconButton icon={X} label="Dismiss" size={16} onClick={() => dismiss(x.id)} /></div>)}</div>
    </div>
  );
}
