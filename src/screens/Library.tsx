import { useMemo, useState } from 'react';
import { ArrowLeft, Camera, Download, FolderPlus, Heart, Pencil, Plus, Shuffle, Trash2 } from 'lucide-react';
import { usePlayer } from '../audio/player';
import { chooseMusic } from '../app/importMusic';
import { t } from '../app/i18n';
import { openDialog, toast, useUi } from '../app/ui';
import { shrinkImage } from '../library/importer';
import { albumsOf, artistsOf, mixesOf, useLibrary, useTracks } from '../library/store';
import type { Track } from '../library/types';
import { AskText, bytes, Button, Confirm, Empty, IconButton, pickFiles } from '../ui/kit';
import { artsOf, askNewPlaylist, Cover, fileNote, PlayFab, Tile, TrackList } from '../ui/music';
import { useLook } from '../ui/Player';

const SORTS = { recent: 'Date added', title: 'Title', artist: 'Artist', album: 'Album', length: 'Length', plays: 'Most played' } as const;
type Sort = keyof typeof SORTS;
export function sortTracks(l: Track[], by: Sort, up: boolean, plays: Record<string, number>): Track[] {
  const f: Record<Sort, (a: Track, b: Track) => number> = {
    recent: (a, b) => b.addedAt - a.addedAt, title: (a, b) => a.title.localeCompare(b.title), artist: (a, b) => a.artist.localeCompare(b.artist) || a.title.localeCompare(b.title),
    album: (a, b) => a.album.localeCompare(b.album) || a.trackNo - b.trackNo, length: (a, b) => a.duration - b.duration, plays: (a, b) => (plays[b.id] ?? 0) - (plays[a.id] ?? 0),
  };
  const s = [...l].sort(f[by]); return up ? s : s.reverse();
}
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const total = (l: Track[]) => { const m = Math.round(l.reduce((s, x) => s + x.duration, 0) / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };
const Collection = ({ children }: { children: React.ReactNode }) => <div className={`tiles as-${useLook().layout.collection}`}>{children}</div>;

export function LibraryScreen() {
  const tracks = useTracks(), lib = useLibrary(), go = useUi((s) => s.go);
  const [tab, setTab] = useState<'songs' | 'albums' | 'artists'>('songs'), [sort, setSort] = useState<Sort>('recent'), [up, setUp] = useState(true), [q, setQ] = useState('');
  const hit = (...s: string[]) => s.join(' ').toLowerCase().includes(q.toLowerCase());
  const songs = useMemo(() => sortTracks(tracks.filter((x) => hit(x.title, x.artist, x.album)), sort, up, lib.plays), [tracks, sort, up, q, lib.plays]);
  const albums = useMemo(() => albumsOf(tracks).filter((a) => hit(a.name, a.artist)).sort((a, b) => a.name.localeCompare(b.name)), [tracks, q]);
  const artists = useMemo(() => artistsOf(tracks, lib.plays, lib.artistPhotos).filter((a) => hit(a.name)).sort((a, b) => a.name.localeCompare(b.name)), [tracks, q, lib.plays, lib.artistPhotos]);
  return <div className="page">
    <header className="page-head"><h1>{t('library')}</h1><Button icon={Plus} onClick={chooseMusic}>{t('add')}</Button></header>
    <div className="toolbar"><div className="tabs" role="tablist">{(['songs', 'albums', 'artists'] as const).map((x) => <button key={x} role="tab" aria-selected={tab === x} onClick={() => setTab(x)}>{t(x)}</button>)}</div><span className="grow" />
      <input type="search" className="filter" placeholder="Filter" aria-label="Filter library" value={q} onChange={(e) => setQ(e.target.value)} />
      {tab === 'songs' && <><select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>{Object.entries(SORTS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select><Button kind="quiet" onClick={() => setUp(!up)} aria-label="Reverse order">{up ? 'A–Z' : 'Z–A'}</Button></>}</div>
    {!tracks.length ? <Empty title="Your library is empty" action={<Button icon={Plus} onClick={chooseMusic}>{t('add')}</Button>}>Add MP3, FLAC, WAV or other audio files from your device. You can also drop them anywhere in the window.</Empty>
      : tab === 'songs' ? <><Actions tracks={songs} />{songs.length ? <TrackList tracks={songs} /> : <p className="muted">No songs match “{q}”.</p>}</>
      : tab === 'albums' ? <Collection>{albums.map((a) => <Tile key={a.id} title={a.name} sub={a.artist} art={a.art} tracks={a.tracks} open={() => go('album', a.id)} />)}</Collection>
      : <Collection>{artists.map((a) => <Tile key={a.name} title={a.name} sub={count(a.tracks.length, 'song')} art={a.art} round tracks={a.tracks} open={() => go('artist', a.name)} />)}</Collection>}
  </div>;
}
function Actions({ tracks, children }: { tracks: Track[]; children?: React.ReactNode }) {
  return <div className="toolbar"><PlayFab tracks={tracks} label="all" /><Button kind="quiet" icon={Shuffle} disabled={!tracks.length} onClick={() => usePlayer.getState().playFrom(tracks, undefined, true)}>{t('shuffle')}</Button>{children}<span className="muted">{count(tracks.length, 'song')}, {total(tracks)}</span></div>;
}
function Hero({ title, sub, art, arts, round, children }: { title: string; sub: string; art?: string; arts?: string[]; round?: boolean; children?: React.ReactNode }) {
  const { goBack, back } = useUi();
  return <header className="hero">{back.length > 0 && <IconButton className="back" icon={ArrowLeft} label={t('back')} onClick={goBack} />}
    {arts && arts.length > 3 ? <span className="cover quad">{arts.slice(0, 4).map((a) => <img key={a} src={a} alt="" />)}</span> : <Cover src={art ?? arts?.[0]} round={round} />}<div><h1>{title}</h1><p>{sub}</p>{children}</div></header>;
}
export function AlbumScreen({ id }: { id: string }) {
  const tracks = useTracks(), a = useMemo(() => albumsOf(tracks).find((x) => x.id === id), [tracks, id]), go = useUi((s) => s.go);
  if (!a) return <div className="page"><Empty title="That album isn't in your library any more" /></div>;
  return <div className="page"><Hero title={a.name} sub="" art={a.art}><button className="link big" onClick={() => go('artist', a.artist)}>{a.artist}</button>{a.year ? <span className="muted">, {a.year}</span> : null}</Hero><Actions tracks={a.tracks} /><TrackList tracks={a.tracks} numbered showAlbum={false} /></div>;
}
export function ArtistScreen({ name }: { name: string }) {
  const tracks = useTracks(), lib = useLibrary(), go = useUi((s) => s.go), mine = useMemo(() => sortTracks(tracks.filter((x) => x.artist === name || x.albumArtist === name), 'plays', true, lib.plays), [tracks, name]);
  if (!mine.length) return <div className="page"><Empty title="That artist isn't in your library any more" /></div>;
  const albums = albumsOf(mine), photo = lib.artistPhotos[name];
  const choose = () => pickFiles('image/*', false, ([f]) => f && shrinkImage(f, 1600).then((u) => lib.setPhoto(name, u)).catch(() => toast("That picture couldn't be read.", { bad: true })));
  return <div className="page"><Hero title={name} sub={count(mine.length, 'song')} art={photo ?? mine[0].art} round><div className="toolbar"><Button kind="quiet" icon={Camera} onClick={choose}>{photo ? 'Change photo' : 'Add photo'}</Button>{photo && <Button kind="quiet" onClick={() => lib.setPhoto(name, null)}>Remove photo</Button>}</div></Hero>
    <Actions tracks={mine} /><TrackList tracks={mine} />{albums.length > 0 && <><h2>{t('albums')}</h2><Collection>{albums.map((a) => <Tile key={a.id} title={a.name} sub={String(a.year ?? a.artist)} art={a.art} tracks={a.tracks} open={() => go('album', a.id)} />)}</Collection></>}</div>;
}
export function PlaylistsScreen() {
  const lists = useLibrary((s) => s.playlists), all = useLibrary((s) => s.tracks), lib = useLibrary(), tracks = useTracks(), go = useUi((s) => s.go), mixes = useMemo(() => mixesOf(tracks, lib), [tracks, lib.plays, lib.liked]);
  return <div className="page"><header className="page-head"><h1>{t('playlists')}</h1><Button icon={Plus} onClick={() => askNewPlaylist()}>{t('newPlaylist')}</Button></header>
    {lists.length ? <Collection>{lists.map((p) => { const l = p.trackIds.map((i) => all[i]).filter(Boolean); return <Tile key={p.id} title={p.name} sub={count(l.length, 'song')} arts={artsOf(l)} tracks={l} open={() => go('playlist', p.id)} />; })}</Collection> : <p className="muted">You haven't made a playlist yet.</p>}
    {mixes.length > 0 && <><h2>{t('mixes')}</h2><Collection>{mixes.map((m) => <Tile key={m.id} title={m.name} sub={m.description} arts={artsOf(m.tracks)} tracks={m.tracks} open={() => go('mix', m.id)} />)}</Collection></>}</div>;
}
export function PlaylistScreen({ id }: { id: string }) {
  const p = useLibrary((s) => s.playlists.find((x) => x.id === id)), all = useLibrary((s) => s.tracks), { editPlaylist, removePlaylist } = useLibrary.getState();
  if (!p) return <div className="page"><Empty title="That playlist was deleted" /></div>;
  const ids = p.trackIds.filter((i) => all[i]), tracks = ids.map((i) => all[i]);
  const rename = () => openDialog(<AskText title="Rename playlist" label="Name" initial={p.name} action="Rename" onDone={(name) => editPlaylist(id, { name })} />);
  const remove = () => openDialog(<Confirm title={`Delete ${p.name}?`} action="Delete playlist" onDone={() => { useUi.getState().go('playlists'); removePlaylist(id); toast(`${p.name} deleted.`, { action: { label: 'Undo', run: () => useLibrary.setState((s) => ({ playlists: [...s.playlists, p] })) } }); }}>The songs stay in your library.</Confirm>);
  return <div className="page"><Hero title={p.name} sub={`${count(tracks.length, 'song')}, ${total(tracks)}`} arts={artsOf(tracks)}><div className="toolbar"><Button kind="quiet" icon={Pencil} onClick={rename}>Rename</Button><Button kind="quiet" icon={Trash2} onClick={remove}>Delete</Button></div></Hero>
    {tracks.length ? <><Actions tracks={tracks} /><TrackList tracks={tracks} onRemove={(i) => editPlaylist(id, { trackIds: ids.filter((_, k) => k !== i) })} onMove={(a, b) => { const l = [...ids]; l.splice(b, 0, ...l.splice(a, 1)); editPlaylist(id, { trackIds: l }); }} /></>
      : <Empty title="No songs yet" action={<Button onClick={() => useUi.getState().go('library')}>Browse your library</Button>}>Open the menu on any song and choose Add to playlist.</Empty>}</div>;
}
export function MixScreen({ id }: { id: string }) {
  const tracks = useTracks(), lib = useLibrary(), [m] = useState(() => mixesOf(tracks, lib).find((x) => x.id === id));
  if (!m) return <div className="page"><Empty title="That playlist has changed" action={<Button onClick={() => useUi.getState().go('playlists')}>{t('playlists')}</Button>} /></div>;
  return <div className="page"><Hero title={m.name} sub={m.description} arts={artsOf(m.tracks)}><div className="toolbar"><Button kind="quiet" icon={FolderPlus} onClick={() => { const n = lib.addPlaylist(m.name, m.tracks.map((x) => x.id)); useUi.getState().go('playlist', n); toast('Saved to your playlists.'); }}>Save as playlist</Button></div></Hero><Actions tracks={m.tracks} /><TrackList tracks={m.tracks} /></div>;
}
export function LikedScreen() {
  const liked = useLibrary((s) => s.liked), all = useLibrary((s) => s.tracks), l = liked.map((i) => all[i]).filter(Boolean);
  return <div className="page"><header className="page-head"><h1>{t('liked')}</h1></header>{l.length ? <><Actions tracks={l} /><TrackList tracks={l} /></> : <Empty title="No liked songs yet">Press the heart <Heart size={16} aria-hidden="true" /> on a song to keep it here.</Empty>}</div>;
}
export function RecentScreen() {
  const recent = useLibrary((s) => s.recent), all = useLibrary((s) => s.tracks), l = recent.map((r) => all[r.id]).filter(Boolean);
  return <div className="page"><header className="page-head"><h1>{t('recent')}</h1>{l.length > 0 && <Button kind="quiet" onClick={() => { useLibrary.setState({ recent: [] }); toast('History cleared.', { action: { label: 'Undo', run: () => useLibrary.setState({ recent }) } }); }}>{t('clear')}</Button>}</header>
    {l.length ? <TrackList tracks={l} /> : <Empty title="Nothing played yet">Songs you play will be listed here, newest first.</Empty>}</div>;
}
export function OfflineScreen() {
  const all = useLibrary((s) => s.tracks), l = Object.values(all).filter((x) => x.offline).sort((a, b) => b.addedAt - a.addedAt), size = l.reduce((n, x) => n + (x.size ?? 0), 0), remove = useLibrary((s) => s.removeDownload);
  const got = l.filter((x) => x.source === 'audius');
  return <div className="page"><header className="page-head"><h1>{t('offline')}</h1><Button icon={Plus} onClick={chooseMusic}>{t('add')}</Button></header>
    {l.length ? <><p className="muted">{count(l.length, 'song')} stored on this device, {bytes(size)}. These play without a connection.</p><TrackList tracks={l} />
      {got.length > 0 && <><h2>Downloaded from Audius</h2><ul className="plain">{got.map((x) => <li key={x.id}><span>{x.title} <small className="muted">{fileNote(x)}</small></span><Button kind="quiet" onClick={() => void remove(x.id)}>Remove download</Button></li>)}</ul></>}</>
      : <Empty title="Nothing stored yet" action={<Button icon={Plus} onClick={chooseMusic}>{t('add')}</Button>}><Download size={16} aria-hidden="true" /> Files you add are kept here for offline listening. Songs from Audius can be downloaded when the artist allows it.</Empty>}</div>;
}
