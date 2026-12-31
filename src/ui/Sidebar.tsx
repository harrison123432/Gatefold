import { Clock3, Download, Heart, House, Library, ListMusic, Menu as MenuIcon, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, Paintbrush, Plus, Search, Settings, type LucideIcon } from 'lucide-react';
import { t, type TextKey } from '../app/i18n';
import { useUi, type Screen } from '../app/ui';
import { useLibrary } from '../library/store';
import { useTheme } from '../theme/store';
import { Dialog, IconButton } from './kit';
import { askNewPlaylist } from './music';
import { useLook } from './Player';
import { closeDialog, openDialog } from '../app/ui';

const NAV: [Screen, TextKey, LucideIcon][] = [['home', 'home', House], ['search', 'search', Search], ['library', 'library', Library], ['playlists', 'playlists', ListMusic], ['liked', 'liked', Heart], ['recent', 'recent', Clock3], ['offline', 'offline', Download]];
const NAV2: [Screen, TextKey, LucideIcon][] = [['studio', 'studio', Paintbrush], ['preferences', 'preferences', Settings]];
const parent = (s: Screen): Screen => (s === 'album' || s === 'artist' ? 'library' : s === 'playlist' || s === 'mix' ? 'playlists' : s);

/** Gatefold's mark: a folded ribbon in the theme's own colours. */
export const Mark = () => <svg className="mark" viewBox="0 0 32 32" aria-hidden="true"><path d="M3 5h8.5L19 27h-6.5z" fill="var(--primary)" /><path d="M29 5h-8.5l-5.6 16.4L19 27z" fill="var(--accent)" /></svg>;

export function Sidebar() {
  const screen = parent(useUi((s) => s.route.screen)), route = useUi((s) => s.route), go = useUi((s) => s.go), look = useLook().sidebar, playlists = useLibrary((s) => s.playlists), set = useTheme((s) => s.set);
  const mini = look.collapsed, left = look.position === 'left';
  const item = ([id, key, I]: (typeof NAV)[number]) => <button key={id} className="nav" aria-current={screen === id ? 'page' : undefined} title={mini ? t(key) : undefined} aria-label={t(key)} onClick={() => go(id)}><I size={20} /><span>{t(key)}</span></button>;
  return <nav className="sidebar" aria-label="Main">
    <div className="brand"><Mark /><span>Gatefold</span><IconButton icon={mini ? (left ? PanelLeftOpen : PanelRightOpen) : left ? PanelLeftClose : PanelRightClose} label={mini ? 'Expand sidebar' : 'Collapse sidebar'} size={18} onClick={() => set('sidebar.collapsed', !mini)} /></div>
    {NAV.map(item)}<hr />{NAV2.map(item)}
    {look.showPlaylists && !mini && <div className="side-lists"><header><span>{t('playlists')}</span><IconButton icon={Plus} label={t('newPlaylist')} size={16} onClick={() => askNewPlaylist()} /></header>
      {playlists.map((p) => <button key={p.id} className="side-list" aria-current={route.arg === p.id ? 'page' : undefined} onClick={() => go('playlist', p.id)}>{p.name}</button>)}</div>}
  </nav>;
}
export function TabBar() {
  const screen = parent(useUi((s) => s.route.screen)), go = useUi((s) => s.go);
  const more: Screen[] = ['playlists', 'liked', 'recent', 'offline', 'preferences'];
  const main = [NAV[0], NAV[1], NAV[2], NAV2[0]];
  return <nav className="tabbar" aria-label="Main">
    {main.map(([id, key, I]) => <button key={id} aria-current={screen === id ? 'page' : undefined} aria-label={t(key)} onClick={() => go(id)}><I size={21} /><span>{id === 'studio' ? 'Studio' : id === 'library' ? t('library').split(' ').pop() : t(key)}</span></button>)}
    <button aria-current={more.includes(screen) ? 'page' : undefined} onClick={() => openDialog(<Dialog title={t('more')}><div className="pick">{[...NAV, ...NAV2].filter(([id]) => more.includes(id)).map(([id, key, I]) => <button key={id} onClick={() => { closeDialog(); go(id); }}><I size={20} />{t(key)}</button>)}</div></Dialog>)}><MenuIcon size={21} /><span>{t('more')}</span></button>
  </nav>;
}
