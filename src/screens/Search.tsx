import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Clock3, Loader2, Search as Icon, X } from 'lucide-react';
import { t } from '../app/i18n';
import { useSettings } from '../app/settings';
import { useUi } from '../app/ui';
import { albumsOf, artistsOf, rank, useLibrary, useTracks } from '../library/store';
import type { Track } from '../library/types';
import { useSpotify } from '../providers/spotify';
import { searchAudius } from '../providers/audius';
import { searchLyrics } from '../lyrics/finder';
import { LyricHits } from './Lyrics';
import { Button, Empty, IconButton } from '../ui/kit';
import { artsOf, SpotifyIcon, Tile, TrackList } from '../ui/music';

type Filter = 'all' | 'songs' | 'albums' | 'artists' | 'playlists' | 'files' | 'audius';
const best = <T,>(l: T[], score: (x: T) => number) => l.map((x) => ({ x, s: score(x) })).filter((r) => r.s > 0).sort((a, b) => b.s - a.s).map((r) => r.x);

export function SearchScreen() {
  const tracks = useTracks(), lib = useLibrary(), settingOnline = useSettings((s) => s.online), spotify = useSpotify((s) => s.on), online = settingOnline && !spotify, go = useUi((s) => s.go);
  const [q, setQ] = useState(''), [filter, setFilter] = useState<Filter>('all'), [open, setOpen] = useState(false), [pick, setPick] = useState(-1);
  const dq = useDeferredValue(q.trim()), input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (matchMedia('(hover: hover)').matches) input.current?.focus(); }, []);
  const albums = useMemo(() => albumsOf(tracks), [tracks]), artists = useMemo(() => artistsOf(tracks, lib.plays, lib.artistPhotos), [tracks, lib.plays, lib.artistPhotos]);
  const r = useMemo(() => ({
    songs: best(tracks, (x) => rank(dq, x.title, `${x.artist} ${x.album} ${x.genre}`)), albums: best(albums, (a) => rank(dq, a.name, a.artist)), artists: best(artists, (a) => rank(dq, a.name)),
    playlists: best(lib.playlists, (p) => rank(dq, p.name, p.description)), files: best(tracks.filter((x) => x.source === 'local'), (x) => rank(dq, x.title, `${x.artist} ${x.album} ${x.format}`)),
  }), [dq, tracks, albums, artists, lib.playlists]);
  const words = useMemo(() => searchLyrics(dq, tracks, lib.edits), [dq, tracks, lib.edits]);
  const suggestions = useMemo(() => [...new Set([...r.artists.map((a) => a.name), ...r.songs.map((x) => x.title), ...r.albums.map((a) => a.name), ...r.playlists.map((p) => p.name)])].slice(0, 6), [r]);
  const [web, setWeb] = useState<{ state: 'idle' | 'busy' | 'done' | 'error'; list: Track[]; error: string }>({ state: 'idle', list: [], error: '' });
  useEffect(() => {
    if (filter !== 'audius' || dq.length < 2 || !online) { setWeb({ state: 'idle', list: [], error: '' }); return; }
    const c = new AbortController();
    setWeb((w) => ({ ...w, state: 'busy' }));
    const timer = setTimeout(() => searchAudius(dq, c.signal).then((list) => setWeb({ state: 'done', list, error: '' })).catch((e: Error) => e.name !== 'AbortError' && setWeb({ state: 'error', list: [], error: e.message })), 400);
    return () => { clearTimeout(timer); c.abort(); };
  }, [dq, filter, online]);
  const use = (s: string) => { setQ(s); lib.searched(s); setOpen(false); setPick(-1); };
  const all = lib.tracks, show = (f: Filter) => filter === f || filter === 'all', none = !r.songs.length && !r.albums.length && !r.artists.length && !r.playlists.length && !words.length;
  const filters: [Filter, string][] = [['all', t('all')], ['songs', t('songs')], ['albums', t('albums')], ['artists', t('artists')], ['playlists', t('playlists')], ['files', 'My files'], ...(online ? [['audius', 'Audius online'] as [Filter, string]] : [])];
  return <div className="page"><h1 className="sr">{t('search')}</h1>
    <form className="searchbox" role="search" onSubmit={(e) => { e.preventDefault(); if (pick >= 0) use(suggestions[pick]); else { lib.searched(q); setOpen(false); } }}>
      <Icon size={22} aria-hidden="true" /><input ref={input} type="text" enterKeyHint="search" role="combobox" aria-expanded={open && suggestions.length > 0} aria-controls="suggest" aria-activedescendant={pick >= 0 ? `sg-${pick}` : undefined} aria-label={t('search')} placeholder={t('searchHint')} value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); setPick(-1); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setPick(Math.min(pick + 1, suggestions.length - 1)); } else if (e.key === 'ArrowUp') { e.preventDefault(); setPick(Math.max(-1, pick - 1)); } else if (e.key === 'Escape') setOpen(false); }} />
      {q && <IconButton icon={X} label={t('clear')} onClick={() => { setQ(''); input.current?.focus(); }} />}
      {open && q.trim() && suggestions.length > 0 && <ul id="suggest" role="listbox" className="suggest">{suggestions.map((s, i) => <li key={s} id={`sg-${i}`} role="option" aria-selected={i === pick} onPointerDown={(e) => { e.preventDefault(); use(s); }}><Icon size={16} />{s}</li>)}</ul>}
    </form>
    <div className="chips">{spotify && <button className="chip" onClick={() => go('spotify', dq ? `search:${dq}` : undefined)}><SpotifyIcon size={16} /> Search Spotify</button>}{filters.map(([f, n]) => <button key={f} className="chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>{n}</button>)}</div>
    {!dq ? <>{lib.searches.length > 0 && <section><header className="sec-head"><h2>Recent searches</h2><Button kind="quiet" onClick={lib.clearSearches}>{t('clear')}</Button></header><div className="pick">{lib.searches.map((s) => <button key={s} onClick={() => use(s)}><Clock3 size={18} />{s}</button>)}</div></section>}
      <section><h2>Browse genres</h2><div className="genres">{[...new Set(tracks.map((x) => x.genre).filter(Boolean))].slice(0, 12).map((g) => { const l = tracks.filter((x) => x.genre === g); return <button key={g} onClick={() => use(g)}><span>{g}</span>{artsOf(l)[0] && <img src={artsOf(l)[0]} alt="" />}</button>; })}</div></section></>
      : filter === 'audius' ? (web.state === 'error' ? <Empty title="Audius isn't available">{web.error}</Empty> : web.state === 'busy' ? <p className="muted"><Loader2 className="spinner" size={18} /> Searching Audius…</p> : web.list.length ? <TrackList tracks={web.list} label="Audius results" /> : <Empty title={dq.length < 2 ? 'Keep typing' : `Nothing on Audius for “${dq}”`} />)
      : filter === 'files' ? (r.files.length ? <TrackList tracks={r.files} /> : <Empty title={`None of your files match “${dq}”`} />)
      : <>{none && <Empty title={`No results for “${dq}”`} action={online && <Button onClick={() => setFilter('audius')}>Search Audius online</Button>}>Check the spelling, or try fewer words.</Empty>}
        {show('songs') && r.songs.length > 0 && <section><h2>{t('songs')}</h2><TrackList tracks={filter === 'all' ? r.songs.slice(0, 5) : r.songs} /></section>}
        {show('songs') && words.length > 0 && <section><h2>{t('lyrics')}</h2><LyricHits hits={filter === 'all' ? words.slice(0, 5) : words} /></section>}
        {show('artists') && r.artists.length > 0 && <section><h2>{t('artists')}</h2><div className="tiles">{r.artists.slice(0, 30).map((a) => <Tile key={a.name} title={a.name} sub={`${a.tracks.length} songs`} art={a.art} round tracks={a.tracks} open={() => { lib.searched(dq); go('artist', a.name); }} />)}</div></section>}
        {show('albums') && r.albums.length > 0 && <section><h2>{t('albums')}</h2><div className="tiles">{r.albums.slice(0, 30).map((a) => <Tile key={a.id} title={a.name} sub={a.artist} art={a.art} tracks={a.tracks} open={() => { lib.searched(dq); go('album', a.id); }} />)}</div></section>}
        {show('playlists') && r.playlists.length > 0 && <section><h2>{t('playlists')}</h2><div className="tiles">{r.playlists.map((p) => { const l = p.trackIds.map((i) => all[i]).filter(Boolean); return <Tile key={p.id} title={p.name} sub={`${l.length} songs`} arts={artsOf(l)} tracks={l} open={() => go('playlist', p.id)} />; })}</div></section>}
        {filter !== 'all' && !none && !r[filter as 'songs'].length && !(filter === 'songs' && words.length) && <Empty title={`No ${filter} match “${dq}”`} />}</>}
  </div>;
}
