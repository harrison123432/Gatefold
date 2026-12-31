import { useEffect, useRef, useState } from 'react';
import { useCurrent } from '../audio/player';
import { t } from '../app/i18n';
import { useUi } from '../app/ui';
import { Queue, SongLyrics } from '../ui/Player';
import { tube } from './tube';

const WIDE = matchMedia('(min-width: 1100px)');
/** Where the video goes: beside the app when there is room, or above it. Null when no YouTube song is on. */
export function useStage(): 'side' | 'top' | null {
  const on = useCurrent()?.source === 'youtube', [wide, set] = useState(WIDE.matches);
  useEffect(() => { const f = () => set(WIDE.matches); WIDE.addEventListener('change', f); return () => WIDE.removeEventListener('change', f); }, []);
  return on ? (wide ? 'side' : 'top') : null;
}
/** YouTube's own player with the words beside it. The rest of the app is laid out around it, so nothing ever covers the video. */
export function Stage() {
  const box = useRef<HTMLDivElement>(null), track = useCurrent(), [pick, setTab] = useState<'lyrics' | 'queue'>('lyrics'), covered = useUi((s) => !!s.overlay);
  // The big player already shows the words, so this shows what's next instead.
  const tab = covered ? 'queue' : pick;
  useEffect(() => { tube.attach(box.current!); return () => tube.detach(); }, []);
  return <aside className="stage" aria-label="YouTube video">
    <div className="stage-video" ref={box} />
    {track && <div className="stage-more"><div className="tabs" role="tablist" hidden={covered}><button role="tab" aria-selected={tab === 'lyrics'} onClick={() => setTab('lyrics')}>{t('lyrics')}</button><button role="tab" aria-selected={tab === 'queue'} onClick={() => setTab('queue')}>{t('queue')}</button></div>
      <div className="stage-body">{tab === 'lyrics' ? <SongLyrics track={track} size={25} /> : <Queue inline />}</div></div>}
  </aside>;
}
