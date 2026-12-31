import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Check, Disc3, Download, ExternalLink, FileMusic, Heart, ListEnd, ListPlus, ListStart, MicVocal, MoreHorizontal, Music, Pause, Play, Plus, Search, Trash2, User, X } from 'lucide-react';
import { usePlayer, useCurrent } from '../audio/player';
import { t as tr } from '../app/i18n';
import { openDialog, toast, useUi } from '../app/ui';
import { albumId, useLibrary } from '../library/store';
import { toggleSaved, useSpotify } from '../providers/spotify';
import type { Track } from '../library/types';
import { LyricsEditor } from '../lyrics/LyricsEditor';
import { AskText, bytes, clock, Confirm, IconButton, Menu, type MenuItem } from './kit';

export function Cover({ src, alt = '', className = '', round }: { src?: string; alt?: string; className?: string; round?: boolean }) {
  const [bad, setBad] = useState(false);
  useEffect(() => setBad(false), [src]);
  return <span className={`cover ${className}${round ? ' round' : ''}${src && /^https:\/\/[\w.-]*(scdn\.co|spotifycdn\.com)\//.test(src) ? ' sp' : ''}${src?.startsWith('https://i.ytimg.com/') ? ' yt' : ''}`}>{src && !bad ? <img src={src} alt={alt} loading="lazy" decoding="async" draggable={false} onError={() => setBad(true)} /> : <Music aria-hidden="true" />}</span>;
}

export function askNewPlaylist(tracks: Track[] = []) {
  openDialog(<AskText title="New playlist" label="Name" initial="" action="Create" onDone={(name) => {
    const s = useLibrary.getState(), id = s.addPlaylist(name); s.addToPlaylist(id, tracks);
    toast(`${name} created.`); if (!tracks.length) useUi.getState().go('playlist', id);
  }} />);
}
function AddTo({ tracks }: { tracks: Track[] }) {
  const lists = useLibrary((s) => s.playlists), add = useLibrary((s) => s.addToPlaylist);
  return <DialogList title="Add to playlist"><button onClick={() => askNewPlaylist(tracks)}><Plus size={18} />New playlist</button>
    {lists.map((p) => { const has = tracks.every((t) => p.trackIds.includes(t.id)); return <button key={p.id} disabled={has} onClick={() => { add(p.id, tracks); useUi.setState({ dialog: null }); toast(`Added to ${p.name}.`); }}>{has ? <Check size={18} /> : <ListPlus size={18} />}{p.name}</button>; })}</DialogList>;
}
import { Dialog } from './kit';
const DialogList = ({ title, children }: { title: string; children: ReactNode }) => <Dialog title={title}><div className="pick">{children}</div></Dialog>;
export const openAddTo = (tracks: Track[]) => openDialog(<AddTo tracks={tracks} />);

export function trackMenu(t: Track, extra: MenuItem[] = []): MenuItem[] {
  const p = usePlayer.getState(), ui = useUi.getState(), lib = useLibrary.getState();
  if (t.source === 'spotify') return [
    { label: 'Play next', icon: ListStart, run: () => { if (p.playNext([t])) toast('Plays next.'); } },
    { label: 'Add to queue', icon: ListEnd, run: () => { if (p.enqueue([t])) toast('Added to the queue.'); } },
    { label: useSpotify.getState().saved[t.id] ? tr('unlike') : tr('like'), icon: Heart, run: () => void toggleSaved(t) },
    'line',
    ...(t.links?.album ? [{ label: 'Go to album', icon: Disc3, run: () => ui.go('spotify', `album:${t.links!.album}`) }] : []),
    ...(t.links?.artist ? [{ label: 'Go to artist', icon: User, run: () => ui.go('spotify', `artist:${t.links!.artist}`) }] : []),
    { label: 'Open in Spotify', icon: ExternalLink, run: () => { window.open(t.url); } },
    ...extra,
  ];
  const items: MenuItem[] = [
    { label: 'Play next', icon: ListStart, run: () => { if (p.playNext([t])) toast('Plays next.'); } },
    { label: 'Add to queue', icon: ListEnd, run: () => { if (p.enqueue([t])) toast('Added to the queue.'); } },
    { label: 'Add to playlist', icon: ListPlus, run: () => openAddTo([t]) },
    { label: lib.liked.includes(t.id) ? tr('unlike') : tr('like'), icon: Heart, run: () => lib.toggleLike(t) },
    'line',
    ...(t.source === 'audius' || t.source === 'youtube' ? [] : [{ label: 'Go to album', icon: Disc3, run: () => ui.go('album', albumId(t)) }]),
    { label: 'Go to artist', icon: User, run: () => { lib.keep(t); ui.go('artist', t.artist); } },
    { label: 'Find lyrics', icon: Search, run: () => { lib.keep(t); openDialog(<LyricsEditor track={t} find />); } },
    { label: 'Edit lyrics', icon: MicVocal, run: () => { lib.keep(t); openDialog(<LyricsEditor track={t} />); } },
    ...(t.source === 'youtube' ? [{ label: 'Open on YouTube', icon: ExternalLink, run: () => { window.open(t.url); } }] : []),
    ...extra,
  ];
  if (t.source === 'audius' && t.downloadable && !lib.tracks[t.id]?.offline) items.push({ label: 'Download', icon: Download, run: () => { toast(`Downloading ${t.title}…`); lib.download(t).then(() => toast(`${t.title} is ready offline.`)).catch((e: Error) => toast(e.message, { bad: true })); } });
  if (lib.tracks[t.id]) items.push('line', { label: 'Remove from library', icon: Trash2, danger: true, run: () => openDialog(
    <Confirm title={`Remove ${t.title}?`} action="Remove" onDone={() => { p.dropTrack(t.id); void lib.removeTrack(t.id); toast(`${t.title} removed.`); }}>It will leave your library and playlists.{t.source === 'local' ? ' The original file on your device is not touched.' : ''}</Confirm>) });
  return items;
}

export function LikeButton({ track, size = 18 }: { track: Track; size?: number }) {
  const spotify = track.source === 'spotify', mine = useLibrary((s) => s.liked.includes(track.id)), saved = useSpotify((s) => !!s.saved[track.id]), liked = spotify ? saved : mine;
  return <button type="button" className={`ib like${liked ? ' on' : ''}`} aria-pressed={liked} aria-label={tr('like')} title={liked ? tr('unlike') : tr('like')} onClick={(e) => { e.stopPropagation(); if (spotify) void toggleSaved(track); else useLibrary.getState().toggleLike(track); }}><Heart size={size} fill={liked ? 'currentColor' : 'none'} /></button>;
}
export const SpotifyIcon = ({ size = 21 }: { size?: number }) => <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true"><path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z" /></svg>;
/** Spotify asks for its logo and a link back wherever one of its songs is shown. */
export const SpotifyLink = ({ track }: { track: Track }) => (track.source === 'youtube' ? <a className="ib" href={track.url} target="_blank" rel="noreferrer" aria-label={`Open ${track.title} on YouTube`} title="Open on YouTube"><ExternalLink size={17} /></a> : track.source === 'spotify' ? <a className="ib sp-link" href={track.url} target="_blank" rel="noreferrer" aria-label={`Open ${track.title} in Spotify`} title="Open in Spotify"><SpotifyIcon /></a> : null);
/** Bars that show which song is playing. Still when paused. */
export const Bars = ({ on }: { on: boolean }) => <span className={`bars${on ? ' go' : ''}`} aria-hidden="true"><i /><i /><i /></span>;

export function goArtist(t: Track) { const go = useUi.getState().go; if (t.source !== 'spotify') { useLibrary.getState().keep(t); go('artist', t.artist); } else if (t.links?.artist) go('spotify', `artist:${t.links.artist}`); }

const PAGE = 120;
export function TrackList({ tracks, numbered, showAlbum = true, onRemove, onMove, label = 'Songs' }: { tracks: Track[]; numbered?: boolean; showAlbum?: boolean; onRemove?(i: number): void; onMove?(from: number, to: number): void; label?: string }) {
  const current = useCurrent()?.id, playing = usePlayer((s) => s.playing), edits = useLibrary((s) => s.edits);
  const [shown, setShown] = useState(PAGE), end = useRef<HTMLDivElement>(null), drag = useRef(-1);
  useEffect(() => {
    if (!end.current) return;
    const io = new IntersectionObserver((e) => e[0].isIntersecting && setShown((n) => n + PAGE), { rootMargin: '600px' });
    io.observe(end.current); return () => io.disconnect();
  }, [shown, tracks.length]);
  const play = (i: number) => (tracks[i].id === current ? usePlayer.getState().toggle() : usePlayer.getState().playFrom(tracks, i));
  return <>
    <ol className={`tracks${showAlbum ? '' : ' no-album'}`} aria-label={label}>
      {tracks.slice(0, shown).map((t, i) => {
        const on = t.id === current;
        return <li key={t.id + i} className={on ? 'on' : ''} draggable={!!onMove} onDoubleClick={() => play(i)}
          onDragStart={() => { drag.current = i; }} onDragOver={(e) => onMove && e.preventDefault()} onDrop={(e) => { if (onMove && drag.current >= 0) { e.preventDefault(); onMove(drag.current, i); drag.current = -1; } }}>
          <button className="tr-play" aria-label={`${on && playing ? 'Pause' : 'Play'} ${t.title} by ${t.artist}`} onClick={() => play(i)}>
            {numbered && <span className="tr-no">{on ? <Bars on={playing} /> : i + 1}</span>}
            {!numbered && <Cover src={t.art} />}
            <span className="tr-icon">{on && playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}</span>
          </button>
          <span className="tr-main"><span className="tr-title">{t.title}{(edits[t.id] ?? t.lyrics)?.synced && <MicVocal size={13} className="has-ly" aria-label="Has synced lyrics" />}</span><button className="link" onClick={() => goArtist(t)}>{t.artist}</button></span>
          {showAlbum && <span className="tr-album">{t.source === 'audius' ? 'Audius' : t.source === 'youtube' ? 'YouTube' : <button className="link" onClick={() => (t.source === 'spotify' ? t.links?.album && useUi.getState().go('spotify', `album:${t.links.album}`) : useUi.getState().go('album', albumId(t)))}>{t.album}</button>}</span>}
          <LikeButton track={t} />
          <span className="tr-time">{clock(t.duration)}</span>
          <Menu icon={MoreHorizontal} label={`More for ${t.title}`} items={() => trackMenu(t, [
            ...(onMove && i > 0 ? [{ label: 'Move up', run: () => onMove(i, i - 1) }] : []), ...(onMove && i < tracks.length - 1 ? [{ label: 'Move down', run: () => onMove(i, i + 1) }] : []),
            ...(onRemove ? [{ label: 'Remove from this playlist', icon: X, run: () => onRemove(i) }] : [])])} />
        </li>;
      })}
    </ol>
    {shown < tracks.length && <div ref={end} className="more-rows" />}
  </>;
}

export function PlayFab({ tracks, label, className = '' }: { tracks: Track[]; label: string; className?: string }) {
  const id = useCurrent()?.id, playing = usePlayer((s) => s.playing), here = !!id && tracks.some((t) => t.id === id);
  return <button className={`fab ${className}${here && playing ? ' here' : ''}`} disabled={!tracks.length} aria-label={`${here && playing ? 'Pause' : 'Play'} ${label}`} onClick={(e) => { e.stopPropagation(); if (here) usePlayer.getState().toggle(); else usePlayer.getState().playFrom(tracks); }}>{here && playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}</button>;
}
export function Tile({ title, sub, art, arts, round, tracks, open }: { title: string; sub: string; art?: string; arts?: string[]; round?: boolean; tracks: Track[]; open(): void }) {
  return <article className={`tile${round ? ' round' : ''}`}>
    <div className="tile-art"><button className="tile-open" aria-label={title} onClick={open}>{arts && arts.length > 3 ? <span className="cover quad">{arts.slice(0, 4).map((a) => <img key={a} src={a} alt="" />)}</span> : <Cover src={art ?? arts?.[0]} round={round} />}</button><PlayFab tracks={tracks} label={title} /></div>
    <div className="tile-text"><button className="tile-name" onClick={open}>{title}</button><span>{sub}</span></div>
  </article>;
}
export const artsOf = (tracks: Track[]) => [...new Set(tracks.map((t) => t.art).filter((a): a is string => !!a))];

/** Artwork in the large player, in the style the theme asks for. */
export function PlayerArt({ track, kind, playing, reduced }: { track?: Track; kind: 'sleeve' | 'vinyl' | 'disc' | 'tilt' | 'glow'; playing: boolean; reduced: boolean }) {
  // Spotify's covers have to be shown as they are: no cropping, spinning, tilting or blurring.
  if (track?.source === 'spotify' || track?.source === 'youtube') kind = 'sleeve';
  const ref = useRef<HTMLDivElement>(null);
  const tilt = kind === 'tilt' && !reduced;
  const src = track?.art;
  return <div ref={ref} className={`part ${kind}${playing && !reduced ? ' spin' : ''}`} style={src ? ({ '--cover': `url("${src}")` } as CSSProperties) : undefined}
    onPointerMove={tilt ? (e) => { const r = ref.current!.getBoundingClientRect(); ref.current!.style.setProperty('--rx', `${(0.5 - (e.clientY - r.top) / r.height) * 22}deg`); ref.current!.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 22}deg`); } : undefined}
    onPointerLeave={tilt ? () => { ref.current!.style.setProperty('--rx', '0deg'); ref.current!.style.setProperty('--ry', '0deg'); } : undefined}>
    {(kind === 'vinyl' || kind === 'disc') && <div className="record"><div className="label" /></div>}
    {kind !== 'disc' && <Cover src={src} alt={track ? `Cover of ${track.album}` : ''} className="front" />}
  </div>;
}
export const fileNote = (t: Track) => [t.format, t.size ? bytes(t.size) : ''].filter(Boolean).join(', ');
export { FileMusic, IconButton };
