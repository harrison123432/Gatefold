import { useDeferredValue, useMemo, useState } from 'react';
import { FileUp, Loader2, Search as Icon, Sparkles } from 'lucide-react';
import { usePlayer } from '../audio/player';
import { chooseLyrics, chooseMusic } from '../app/importMusic';
import { t } from '../app/i18n';
import { useSettings } from '../app/settings';
import { toast, useUi } from '../app/ui';
import { lyricsFor, useLibrary, useTracks } from '../library/store';
import type { Track } from '../library/types';
import { findAll, searchLyrics, statusOf, useFinder, type Status } from '../lyrics/finder';
import { Button, clock, Empty } from '../ui/kit';
import { Cover, TrackList } from '../ui/music';

const NAMES: Record<Status, string> = { word: 'Word by word', line: 'Line by line', plain: 'Not timed', none: 'Missing', instrumental: 'Instrumental' };
/** Every song's lyrics in one place: find a song by its words, see what is missing, and fill the gaps. */
export function LyricsScreen() {
  const tracks = useTracks(), edits = useLibrary((s) => s.edits), online = useSettings((s) => s.online), f = useFinder(), [q, setQ] = useState(''), dq = useDeferredValue(q), [only, setOnly] = useState<Status | 'all'>('all');
  const groups = useMemo(() => { const g: Record<Status, Track[]> = { word: [], line: [], plain: [], none: [], instrumental: [] }; for (const x of tracks) g[statusOf(lyricsFor({ edits }, x))].push(x); return g; }, [tracks, edits]);
  const hits = useMemo(() => searchLyrics(dq, tracks, edits), [dq, tracks, edits]), missing = groups.none.length + groups.plain.length;
  const fill = async () => { const n = await findAll([...groups.none, ...groups.plain].map((x) => x.id), true); toast(n === null ? "The lyrics service can't be reached. Check your connection." : n ? `Found lyrics for ${n} ${n === 1 ? 'song' : 'songs'}.` : 'No new lyrics found. You can add them yourself from a song’s menu.', { bad: n === null }); };
  const list = only === 'all' ? [...groups.word, ...groups.line, ...groups.plain, ...groups.none, ...groups.instrumental] : groups[only];
  return <div className="page"><header className="page-head"><h1>{t('lyrics')}</h1></header>
    {!tracks.length ? <Empty title="Lyrics for your own songs" action={<Button onClick={chooseMusic}>{t('add')}</Button>}>Add music files and Gatefold finds synced lyrics for them.</Empty> : <>
      <div className="searchbox"><Icon size={22} aria-hidden="true" /><input type="search" aria-label="Search by lyrics" placeholder="Type some words from a song" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {dq.trim().length > 2 ? (hits.length ? <LyricHits hits={hits} /> : <Empty title={`No lyrics here contain “${dq.trim()}”`}>Only songs in your library with lyrics are searched.</Empty>) : <>
        <div className="toolbar">{online && <Button icon={Sparkles} disabled={!missing || f.running} onClick={() => void fill()}>Find missing lyrics</Button>}<Button kind="quiet" icon={FileUp} onClick={chooseLyrics}>Add LRC files</Button>
          {f.running && <span className="muted" role="status"><Loader2 className="spinner" size={16} /> Checked {f.done} of {f.total}, found {f.found}</span>}</div>
        <div className="chips"><button className="chip" aria-pressed={only === 'all'} onClick={() => setOnly('all')}>{t('all')} {tracks.length}</button>{(Object.keys(NAMES) as Status[]).filter((k) => groups[k].length).map((k) => <button key={k} className="chip" aria-pressed={only === k} onClick={() => setOnly(only === k ? 'all' : k)}>{NAMES[k]} {groups[k].length}</button>)}</div>
        <TrackList tracks={list} label="Songs and their lyrics" /></>}</>}
  </div>;
}
export function LyricHits({ hits }: { hits: ReturnType<typeof searchLyrics> }) {
  return <ul className="ly-hits">{hits.map(({ track, text, t: at, synced }) => <li key={track.id}><button onClick={() => { usePlayer.getState().playAt(track, synced ? Math.max(0, at - 0.4) : 0); useUi.setState({ overlay: 'lyrics' }); }}><Cover src={track.art} /><span><q>{text}</q><small>{track.title}, {track.artist}</small></span>{synced && <span className="tr-time">{clock(at)}</span>}</button></li>)}</ul>;
}
