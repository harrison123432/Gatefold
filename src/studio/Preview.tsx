import { useCallback, useEffect } from 'react';
import { Heart, House, Library, Pause, Search, SkipBack, SkipForward } from 'lucide-react';
import { useCurrent } from '../audio/player';
import { covers } from '../audio/covers';
import { useVisible } from '../app/motion';
import { Backdrop } from '../background/Backdrop';
import type { Track } from '../library/types';
import { LyricLines } from '../lyrics/LyricLines';
import { parseLyrics } from '../lyrics/lrc';
import { cssVars, loadThemeFonts } from '../theme/css';
import { backgroundFor, type Theme } from '../theme/schema';
import { Cover } from '../ui/music';

const SAMPLE = parseLyrics('[00:00]Salt on the glass and a borrowed coat\n[00:03]Your hand in the pocket with mine\n[00:06]Nobody sleeps on the midnight boat\n[00:09]We are doing just fine\n[00:12]', 13);
const STAND_IN = { id: 'preview', title: 'Harbour Lights Go Low', artist: 'Night Ferry Club', art: covers.ferry } as Track;
export type PreviewView = 'app' | 'player' | 'lyrics';

/** A small working copy of the app, drawn with any theme without touching the real one. */
export function Preview({ theme, view = 'app' }: { theme: Theme; view?: PreviewView }) {
  const track = useCurrent() ?? STAND_IN, awake = useVisible();
  const now = useCallback(() => (performance.now() / 1000) % 13, []);
  useEffect(() => loadThemeFonts(theme), [theme.type.ui, theme.type.display, theme.lyrics.font]); // eslint-disable-line
  const bg = backgroundFor(theme, view === 'app' ? 'home' : view);
  return <div className={`preview v-${view} side-${theme.sidebar.position}`} style={cssVars(theme)} role="img" aria-label="Preview of this look">
    <Backdrop bg={bg} track={track} screen={view} motionOn={theme.motion.enabled} />
    {view === 'lyrics' ? <div className="pv-lyrics" inert><LyricLines lyrics={SAMPLE} style={theme.lyrics} now={now} running={awake} size={Math.max(12, theme.lyrics.size * 0.56)} /></div>
      : view === 'player' ? <div className="pv-player"><Cover src={track.art} /><b>{track.title}</b><span>{track.artist}</span><i className="pv-bar" /><div className="pv-ctl"><SkipBack size={16} /><em><Pause size={16} fill="currentColor" /></em><SkipForward size={16} /></div></div>
      : <><div className="pv-side"><i className="on"><House size={13} />{!theme.sidebar.collapsed && 'Home'}</i><i><Search size={13} />{!theme.sidebar.collapsed && 'Search'}</i><i><Library size={13} />{!theme.sidebar.collapsed && 'Library'}</i></div>
        <div className="pv-main"><b className="pv-h">Good evening</b><div className="pv-tiles">{(['glasshouse', 'radio', 'orchard'] as const).map((k, i) => <div key={k} className="pv-card"><Cover src={covers[k]} /><b>{['Glasshouse Weather', 'Small Hours Radio', 'Concrete Orchard'][i]}</b><span>{['Ottoline Frost', 'Sable & Wren', 'Kilo Harbour'][i]}</span></div>)}</div><span className="pv-btn">Play all</span></div>
        <div className="pv-dock"><Cover src={track.art} /><span><b>{track.title}</b>{track.artist}</span><Heart size={13} fill="var(--accent)" color="var(--accent)" /><i className="pv-bar" /><em><Pause size={12} fill="currentColor" /></em></div></>}
  </div>;
}
