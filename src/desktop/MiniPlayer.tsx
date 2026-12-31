import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { create } from 'zustand';
import { Maximize2, X } from 'lucide-react';
import { useCurrent } from '../audio/player';
import { t } from '../app/i18n';
import { toast } from '../app/ui';
import { Backdrop } from '../background/Backdrop';
import { cssVars } from '../theme/css';
import { backgroundFor } from '../theme/schema';
import { IconButton } from '../ui/kit';
import { Cover, LikeButton, SpotifyLink } from '../ui/music';
import { Seek, Transport, useCurrentLine, useLook } from '../ui/Player';
import { desktop } from './api';

type Pip = { requestWindow(o: { width: number; height: number }): Promise<Window> };
const pip = (window as unknown as { documentPictureInPicture?: Pip }).documentPictureInPicture;
/** Works in the desktop app, and in browsers with floating windows (Chrome and Edge). */
export const canMini = !!desktop || (!!pip && window.top === window);
export const useMini = create<{ win: Window | null }>(() => ({ win: null }));

export async function toggleMini() {
  const open = useMini.getState().win;
  if (open) { open.close(); useMini.setState({ win: null }); return; }
  try {
    const w = desktop ? window.open('about:blank', 'gatefold-mini', 'width=380,height=150') : await pip!.requestWindow({ width: 380, height: 150 });
    if (!w) throw 0;
    w.document.title = 'Gatefold';
    w.document.documentElement.lang = document.documentElement.lang;
    for (const s of document.querySelectorAll('style, link[rel=stylesheet]')) w.document.head.append(w.document.importNode(s, true));
    w.addEventListener('pagehide', () => useMini.setState({ win: null }));
    useMini.setState({ win: w });
  } catch { toast("The mini player couldn't open.", { bad: true }); }
}

/** Drawn into the small window from here, so it always matches the main app and needs no second copy of anything. */
export function MiniPlayer() {
  const win = useMini((s) => s.win), theme = useLook(), track = useCurrent(), line = useCurrentLine(track);
  const [, resized] = useState(0);
  useEffect(() => { if (!win) return; const f = () => resized((n) => n + 1); win.addEventListener('resize', f); return () => win.removeEventListener('resize', f); }, [win]);
  // Fonts load on demand, so new ones have to reach the small window too.
  useEffect(() => { if (win) for (const l of document.querySelectorAll<HTMLLinkElement>('link[rel=stylesheet]')) if (![...win.document.querySelectorAll('link')].some((x) => x.href === l.href)) win.document.head.append(win.document.importNode(l, true)); }, [win, theme.type.ui, theme.type.display]);
  if (!win) return null;
  return createPortal(<div className="app mini" style={{ ...cssVars(theme), fontSize: 15 }} data-still={!theme.motion.ui}>
    <Backdrop bg={{ ...backgroundFor(theme, 'player'), animate: false }} track={track} screen="mini" />
    <div className="mini-art"><Cover src={track?.art} /></div>
    <div className="mini-main"><div className="mini-top"><div className="dock-text"><b>{track?.title ?? t('nothing')}</b><span>{line || track?.artist}</span></div>{track && <><LikeButton track={track} size={16} /><SpotifyLink track={track} /></>}
      <IconButton icon={Maximize2} label="Show Gatefold" size={14} onClick={() => window.focus()} /><IconButton icon={X} label={t('close')} size={16} onClick={() => void toggleMini()} /></div>
      <Seek /><Transport /></div>
  </div>, win.document.body);
}
