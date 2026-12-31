import { useEffect, useState, type ReactNode } from 'react';
import { Copy, ExternalLink, Heart, Loader2, Search as Icon } from 'lucide-react';
import { useSettings } from '../app/settings';
import { toast, useUi } from '../app/ui';
import { desktop } from '../desktop/api';
import type { Track } from '../library/types';
import { checkSaved, connect, disconnect, openUrl, picture, read, REDIRECT, toTracks, useSpotify, type Item, type RawTrack } from '../providers/spotify';
import { Button, Empty, IconButton } from '../ui/kit';
import { Cover, PlayFab, SpotifyIcon, TrackList } from '../ui/music';

interface Page<T> { items: T[]; next?: string | null; total?: number }
const go = (arg?: string) => useUi.getState().go('spotify', arg);
const Out = ({ href, children = 'Open in Spotify' }: { href: string; children?: ReactNode }) => <a className="btn quiet" href={href} target="_blank" rel="noreferrer"><ExternalLink size={16} />{children}</a>;

/** Loads something from Spotify and shows waiting and failure in the same way everywhere. */
function useLoad<T>(load: () => Promise<T>, deps: unknown[]): { data?: T; error?: string; retry(): void } {
  const [s, set] = useState<{ data?: T; error?: string }>({}), [n, again] = useState(0);
  useEffect(() => { let live = true; set({}); load().then((data) => live && set({ data })).catch((e: Error) => live && set({ error: e.message })); return () => { live = false; }; }, [...deps, n]); // eslint-disable-line
  return { ...s, retry: () => again(n + 1) };
}
function Wait({ s }: { s: { data?: unknown; error?: string; retry(): void } }) {
  if (s.error) return <Empty title="That didn't load" action={<Button onClick={s.retry}>Try again</Button>}>{s.error}</Empty>;
  return s.data ? null : <p className="muted"><Loader2 className="spinner" size={18} /> Loading…</p>;
}
const Shelf = ({ items, kind, sub }: { items: (Item | null)[]; kind: 'album' | 'playlist' | 'artist'; sub(i: Item): string }) => <div className="shelf">{items.filter((i): i is Item => !!i?.id).slice(0, 20).map((i) => <article key={i.id} className="tile">
  <div className="tile-art"><button className="tile-open" aria-label={i.name} onClick={() => go(`${kind}:${i.id}`)}><Cover src={picture(i.images)} /></button></div>
  <div className="tile-text"><button className="tile-name" onClick={() => go(`${kind}:${i.id}`)}>{i.name}</button><span>{sub(i)}</span></div></article>)}</div>;
const by = (i: Item) => i.artists?.map((a) => a.name).join(', ') ?? '', owner = (i: Item) => i.owner?.display_name ?? 'Playlist';

export function SpotifyScreen({ arg }: { arg?: string }) {
  const on = useSpotify((s) => s.on);
  if (!on) return <Setup />;
  const [kind, id] = [arg?.split(':')[0], arg?.slice(arg.indexOf(':') + 1) ?? ''];
  return <div className="page"><header className="page-head sp-head"><SpotifyIcon size={32} /><h1>Spotify</h1><SearchBox start={kind === 'search' ? id : ''} /></header>
    {kind === 'search' ? <Results q={id} /> : kind === 'artist' ? <ArtistView id={id} /> : kind === 'album' || kind === 'playlist' || kind === 'liked' ? <ListView kind={kind} id={id} /> : <Front />}</div>;
}

function SearchBox({ start }: { start: string }) {
  const [q, set] = useState(start);
  return <form className="searchbox" role="search" onSubmit={(e) => { e.preventDefault(); go(q.trim() ? `search:${q.trim()}` : undefined); }}><Icon size={20} aria-hidden="true" /><input type="text" enterKeyHint="search" aria-label="Search Spotify" placeholder="Search Spotify, then press Enter" value={q} onChange={(e) => set(e.target.value)} /></form>;
}

function Front() {
  const s = useLoad(async () => {
    // One part failing shouldn't hide the rest.
    const soft = <T,>(p: Promise<T>) => p.catch((e: Error) => e), [recent, top, lists, albums] = await Promise.all([soft(read<Page<{ track: RawTrack }>>('/me/player/recently-played?limit=20', 1)), soft(read<Page<RawTrack>>('/me/top/tracks?limit=10&time_range=short_term', 60)), soft(read<Page<Item>>('/me/playlists?limit=20')), soft(read<Page<{ album: Item }>>('/me/albums?limit=20'))]);
    const all = [recent, top, lists, albums], bad = all.find((x) => x instanceof Error);
    if (bad && all.every((x) => x instanceof Error)) throw bad;
    const ok = <T,>(x: Page<T> | Error) => (x instanceof Error ? [] : (x?.items ?? []));
    const r = toTracks(ok(recent).map((x) => x.track)), tops = toTracks(ok(top));
    void checkSaved([...r.slice(0, 6), ...tops]);
    return { recent: r.filter((t, i) => r.findIndex((x) => x.id === t.id) === i).slice(0, 6), top: tops, lists: ok(lists), albums: ok(albums).map((x) => x.album) };
  }, []);
  const { name } = useSpotify(), d = s.data;
  return <><div className="toolbar"><Button icon={Heart} onClick={() => go('liked:')}>Liked songs</Button><Out href="https://open.spotify.com">Open Spotify</Out><Button kind="quiet" onClick={() => void disconnect().then(() => toast('Spotify is disconnected.'))}>Disconnect{name && ` ${name}`}</Button></div>
    <Wait s={s} />
    {d && <>{d.lists.length > 0 && <section><h2>Your playlists</h2><Shelf items={d.lists} kind="playlist" sub={owner} /></section>}
      {d.recent.length > 0 && <section><h2>Played lately</h2><TrackList tracks={d.recent} label="Played lately" /></section>}
      {d.albums.length > 0 && <section><h2>Saved albums</h2><Shelf items={d.albums} kind="album" sub={by} /></section>}
      {d.top.length > 0 && <section><h2>Your top songs this month</h2><TrackList tracks={d.top} label="Top songs" /></section>}
      {!d.lists.length && !d.recent.length && !d.albums.length && !d.top.length && <Empty title="Nothing saved yet">Search for a song above to get started.</Empty>}</>}</>;
}

function Results({ q }: { q: string }) {
  const s = useLoad(async () => {
    const r = await read<{ tracks?: Page<RawTrack>; albums?: Page<Item>; artists?: Page<Item>; playlists?: Page<Item> }>(`/search?q=${encodeURIComponent(q)}&type=track,album,artist,playlist&limit=10`), tracks = toTracks(r.tracks?.items ?? []);
    void checkSaved(tracks); return { tracks, albums: r.albums?.items ?? [], artists: r.artists?.items ?? [], lists: r.playlists?.items ?? [] };
  }, [q]), d = s.data;
  return <><Wait s={s} />{d && <>{!d.tracks.length && !d.albums.length && !d.artists.length && <Empty title={`Nothing on Spotify for “${q}”`} />}
    {d.tracks.length > 0 && <section><h2>Songs</h2><TrackList tracks={d.tracks} label="Spotify songs" /></section>}
    {d.artists.length > 0 && <section><h2>Artists</h2><Shelf items={d.artists} kind="artist" sub={() => 'Artist'} /></section>}
    {d.albums.length > 0 && <section><h2>Albums</h2><Shelf items={d.albums} kind="album" sub={by} /></section>}
    {d.lists.some(Boolean) && <section><h2>Playlists</h2><Shelf items={d.lists} kind="playlist" sub={owner} /></section>}
    <Out href={`https://open.spotify.com/search/${encodeURIComponent(q)}`}>See more in Spotify</Out></>}</>;
}

function ArtistView({ id }: { id: string }) {
  const s = useLoad(async () => {
    const [a, l] = await Promise.all([read<Item>(`/artists/${encodeURIComponent(id)}`), read<Page<Item>>(`/artists/${encodeURIComponent(id)}/albums?include_groups=album,single&limit=10`)]);
    const songs = await read<{ tracks?: Page<RawTrack> }>(`/search?q=${encodeURIComponent(`artist:"${a.name}"`)}&type=track&limit=10`).then((r) => toTracks((r.tracks?.items ?? []).filter((t) => t.artists?.some((x) => x.id === id)))).catch(() => []);
    void checkSaved(songs); return { a, albums: l.items, songs };
  }, [id]), d = s.data;
  return <><Wait s={s} />{d && <><Hero title={d.a.name} sub="Artist" art={picture(d.a.images)} tracks={d.songs} href={openUrl('artist', id)} />
    {d.songs.length > 0 && <section><h2>Songs</h2><TrackList tracks={d.songs} /></section>}{d.albums.length > 0 && <section><h2>Albums and singles</h2><Shelf items={d.albums} kind="album" sub={by} /></section>}</>}</>;
}
const Hero = ({ title, sub, art, tracks, href }: { title: string; sub: string; art?: string; tracks: Track[]; href: string }) => <header className="hero">{art && <Cover src={art} />}<div><h2>{title}</h2><p>{sub}</p><div className="toolbar"><PlayFab tracks={tracks} label={title} /><Out href={href} /></div></div></header>;

type Row = { track?: RawTrack; item?: RawTrack };
const STEP = 50, FIRST = 200;
function ListView({ kind, id }: { kind: 'album' | 'playlist' | 'liked'; id: string }) {
  const path = kind === 'liked' ? '/me/tracks' : kind === 'album' ? `/albums/${encodeURIComponent(id)}/tracks` : `/playlists/${encodeURIComponent(id)}/items`;
  const [list, set] = useState<{ tracks: Track[]; at: number; more: boolean }>({ tracks: [], at: 0, more: false }), [busy, setBusy] = useState(false);
  const page = async (at: number, about?: Item) => {
    const p = await read<Page<Row & RawTrack>>(`${path}?limit=${STEP}&offset=${at}`), tracks = kind === 'album' ? toTracks(p.items, about as RawTrack['album']) : toTracks(p.items.map((r) => r.item ?? r.track));
    if (kind === 'liked') useSpotify.setState((s) => ({ saved: { ...s.saved, ...Object.fromEntries(tracks.map((t) => [t.id, true])) } })); else void checkSaved(tracks);
    return { tracks, at: at + STEP, more: !!p.next };
  };
  const s = useLoad(async () => {
    const about: Item = kind === 'liked' ? { id: '', name: 'Liked songs', uri: '' } : await read<Item>(kind === 'album' ? `/albums/${encodeURIComponent(id)}` : `/playlists/${encodeURIComponent(id)}?fields=id,name,uri,images,owner(display_name)`);
    let got = await page(0, about); set(got);
    while (got.more && got.at < FIRST) { const n = await page(got.at, about); got = { ...n, tracks: [...got.tracks, ...n.tracks] }; set(got); }
    return about;
  }, [kind, id]), about = s.data;
  const more = async () => { setBusy(true); try { const n = await page(list.at, about); set({ ...n, tracks: [...list.tracks, ...n.tracks] }); } catch (e) { toast((e as Error).message, { bad: true }); } setBusy(false); };
  return <><Wait s={s} />{about && <><Hero title={about.name} sub={kind === 'album' ? by(about) : kind === 'playlist' ? owner(about) : `${list.tracks.length} songs${list.more ? ' so far' : ''}`} art={picture(about.images)} tracks={list.tracks} href={kind === 'liked' ? 'https://open.spotify.com/collection/tracks' : openUrl(kind, id)} />
    {list.tracks.length ? <TrackList tracks={list.tracks} numbered={kind === 'album'} showAlbum={kind !== 'album'} /> : <Empty title="No songs to show">Spotify may keep the songs in this list private.</Empty>}
    {list.more && <Button kind="quiet" disabled={busy} onClick={() => void more()}>Load more</Button>}</>}</>;
}

function Setup() {
  const s = useSettings(), busy = useSpotify((x) => x.busy), fine = /^[0-9a-f]{32}$/i.test(s.spotifyId);
  return <div className="page settings"><header className="page-head sp-head"><SpotifyIcon size={32} /><h1>Connect Spotify</h1></header>
    {!desktop ? <p>Spotify works in the Gatefold app for your computer, not in a browser.</p> : <>
      <p className="muted">You need Spotify Premium and the Spotify app on this computer. Gatefold never sees your password. You only do this once.</p>
      <ol className="sp-steps">
        <li>Open <a className="link" href="https://developer.spotify.com/dashboard" target="_blank" rel="noreferrer">Spotify's developer dashboard</a>, sign in with your Premium account and choose Create app.</li>
        <li>Name it Gatefold and write anything as the description.</li>
        <li>Under Redirect URIs, add <code>{REDIRECT}</code><IconButton icon={Copy} size={16} label="Copy the redirect address" onClick={() => void navigator.clipboard.writeText(REDIRECT).then(() => toast('Copied.')).catch(() => toast('Select the address and copy it.', { bad: true }))} /></li>
        <li>Tick Web API, accept the terms and save.</li>
        <li>Copy the Client ID it shows you, and paste it here. You don't need the client secret, so don't share it with anyone.</li>
      </ol>
      <label className="field"><span>Client ID</span><input spellCheck={false} autoComplete="off" value={s.spotifyId} onChange={(e) => s.update({ spotifyId: e.target.value.trim() })} /></label>
      {s.spotifyId && !fine && <p className="muted" role="status">A Client ID is 32 letters and numbers.</p>}
      <div className="toolbar"><Button disabled={!fine} onClick={() => void connect()}>{busy ? 'Open the sign-in page again' : 'Connect Spotify'}</Button></div>
      {busy && <p className="muted" role="status">Finish signing in on the Spotify page that opened in your browser.</p>}
      <h2>What's different for Spotify songs</h2>
      <p className="muted">They play through your Spotify app. Spotify's rules mean they can't have synced lyrics, crossfade or visuals that follow the sound, and Audius is off while Spotify is connected. Your own files keep everything.</p></>}
  </div>;
}
