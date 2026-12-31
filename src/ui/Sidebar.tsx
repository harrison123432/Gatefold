import { Clock3, Download, Heart, House, Library, ListMusic, Menu as MenuIcon, MicVocal, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, Paintbrush, Plus, Search, Settings, type LucideIcon } from 'lucide-react';
import { t, type TextKey } from '../app/i18n';
import { useUi, type Screen } from '../app/ui';
import { useLibrary } from '../library/store';
import { useTheme } from '../theme/store';
import { Dialog, IconButton } from './kit';
import { canSpotify } from '../web/host';
import { useSpotify } from '../providers/spotify';
import { askNewPlaylist, SpotifyIcon } from './music';
import { useLook } from './Player';
import { closeDialog, openDialog } from '../app/ui';

const NAV: [Screen, TextKey, LucideIcon][] = [['home', 'home', House], ['search', 'search', Search], ['library', 'library', Library], ['lyrics', 'lyrics', MicVocal], ['playlists', 'playlists', ListMusic], ['liked', 'liked', Heart], ['recent', 'recent', Clock3], ['offline', 'offline', Download]];
const NAV2: [Screen, TextKey, LucideIcon][] = [['studio', 'studio', Paintbrush], ['preferences', 'preferences', Settings]];
const parent = (s: Screen): Screen => (s === 'album' || s === 'artist' ? 'library' : s === 'playlist' || s === 'mix' ? 'playlists' : s);

/** Gatefold's mark: an open gatefold sleeve with the record showing, in the theme's own colours. */
export const Mark = () => <svg className="mark" viewBox="0 0 32 32" aria-hidden="true"><path d="M2 7.5 15 4v24L2 24.5z" fill="var(--primary)" /><path fillRule="evenodd" d="M17 4l13 3.5v17L17 28zm6.5 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10m0 3.7a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6" fill="var(--accent)" /></svg>;

export function Sidebar() {
  const screen = parent(useUi((s) => s.route.screen)), route = useUi((s) => s.route), go = useUi((s) => s.go), look = useLook().sidebar, playlists = useLibrary((s) => s.playlists), set = useTheme((s) => s.set);
  const mini = look.collapsed, left = look.position === 'left';
  const item = ([id, key, I]: (typeof NAV)[number]) => <button key={id} className="nav" aria-current={screen === id ? 'page' : undefined} title={mini ? t(key) : undefined} aria-label={t(key)} onClick={() => go(id)}><I size={20} /><span>{t(key)}</span></button>;
  return <nav className="sidebar" aria-label="Main">
    <div className="brand"><Mark /><span>Gatefold</span><IconButton icon={mini ? (left ? PanelLeftOpen : PanelRightOpen) : left ? PanelLeftClose : PanelRightClose} label={mini ? 'Expand sidebar' : 'Collapse sidebar'} size={18} onClick={() => set('sidebar.collapsed', !mini)} /></div>
    {NAV.map(item)}{canSpotify && <button className="nav" aria-current={screen === 'spotify' ? 'page' : undefined} title={mini ? 'Spotify' : undefined} aria-label="Spotify" onClick={() => go('spotify')}><SpotifyIcon size={20} /><span>Spotify</span></button>}<hr />{NAV2.map(item)}
    {look.showPlaylists && !mini && <div className="side-lists"><header><span>{t('playlists')}</span><IconButton icon={Plus} label={t('newPlaylist')} size={16} onClick={() => askNewPlaylist()} /></header>
      {playlists.map((p) => <button key={p.id} className="side-list" aria-current={route.arg === p.id ? 'page' : undefined} onClick={() => go('playlist', p.id)}>{p.name}</button>)}</div>}
  </nav>;
}
export function TabBar() {
  const screen = parent(useUi((s) => s.route.screen)), go = useUi((s) => s.go), spotify = useSpotify((s) => s.on);
  const more: Screen[] = [...(spotify ? [] : ['spotify' as const]), 'lyrics', 'playlists', 'liked', 'recent', 'offline', 'preferences'];
  const main = [NAV[0], NAV[1], NAV[2], NAV2[0]];
  return <nav className="tabbar" aria-label="Main">
    {main.map(([id, key, I]) => <button key={id} aria-current={screen === id ? 'page' : undefined} aria-label={t(key)} onClick={() => go(id)}><I size={21} /><span>{id === 'studio' ? 'Studio' : id === 'library' ? t('library').split(' ').pop() : t(key)}</span></button>)}
    {spotify && <button aria-current={screen === 'spotify' ? 'page' : undefined} aria-label="Spotify" onClick={() => go('spotify')}><SpotifyIcon size={21} /><span>Spotify</span></button>}
    <button aria-current={more.includes(screen) ? 'page' : undefined} onClick={() => openDialog(<Dialog title={t('more')}><div className="pick">{[...NAV, ...NAV2].filter(([id]) => more.includes(id)).map(([id, key, I]) => <button key={id} onClick={() => { closeDialog(); go(id); }}><I size={20} />{t(key)}</button>)}{canSpotify && !spotify && <button onClick={() => { closeDialog(); go('spotify'); }}><SpotifyIcon size={20} />Spotify</button>}</div></Dialog>)}><MenuIcon size={21} /><span>{t('more')}</span></button>
  </nav>;
}
