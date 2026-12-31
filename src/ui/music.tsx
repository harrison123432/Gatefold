import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Check, Disc3, Download, FileMusic, Heart, ListEnd, ListPlus, ListStart, MicVocal, MoreHorizontal, Music, Pause, Play, Plus, Trash2, User, X } from 'lucide-react';
import { usePlayer, useCurrent } from '../audio/player';
import { t as tr } from '../app/i18n';
import { openDialog, toast, useUi } from '../app/ui';
import { albumId, useLibrary } from '../library/store';
import type { Track } from '../library/types';
import { LyricsEditor } from '../lyrics/LyricsEditor';
import { AskText, bytes, clock, Confirm, IconButton, Menu, type MenuItem } from './kit';

export function Cover({ src, alt = '', className = '', round }: { src?: string; alt?: string; className?: string; round?: boolean }) {
  const [bad, setBad] = useState(false);
  useEffect(() => setBad(false), [src]);
  return <span className={`cover ${className}${round ? ' round' : ''}`}>{src && !bad ? <img src={src} alt={alt} loading="lazy" decoding="async" draggable={false} onError={() => setBad(true)} /> : <Music aria-hidden="true" />}</span>;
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
  const items: MenuItem[] = [
    { label: 'Play next', icon: ListStart, run: () => { p.playNext([t]); toast('Plays next.'); } },
    { label: 'Add to queue', icon: ListEnd, run: () => { p.enqueue([t]); toast('Added to the queue.'); } },
    { label: 'Add to playlist', icon: ListPlus, run: () => openAddTo([t]) },
    { label: lib.liked.includes(t.id) ? tr('unlike') : tr('like'), icon: Heart, run: () => lib.toggleLike(t) },
    'line',
    ...(t.source === 'audius' ? [] : [{ label: 'Go to album', icon: Disc3, run: () => ui.go('album', albumId(t)) }]),
    { label: 'Go to artist', icon: User, run: () => { lib.keep(t); ui.go('artist', t.artist); } },
    { label: 'Edit lyrics', icon: MicVocal, run: () => { lib.keep(t); openDialog(<LyricsEditor track={t} />); } },
    ...extra,
  ];
  if (t.source === 'audius' && t.downloadable && !lib.tracks[t.id]?.offline) items.push({ label: 'Download', icon: Download, run: () => { toast(`Downloading ${t.title}…`); lib.download(t).then(() => toast(`${t.title} is ready offline.`)).catch((e: Error) => toast(e.message, { bad: true })); } });
  if (t.source !== 'demo' && lib.tracks[t.id]) items.push('line', { label: 'Remove from library', icon: Trash2, danger: true, run: () => openDialog(
    <Confirm title={`Remove ${t.title}?`} action="Remove" onDone={() => { p.dropTrack(t.id); void lib.removeTrack(t.id); toast(`${t.title} removed.`); }}>It will leave your library and playlists.{t.source === 'local' ? ' The original file on your device is not touched.' : ''}</Confirm>) });
  return items;
}

export function LikeButton({ track, size = 18 }: { track: Track; size?: number }) {
  const liked = useLibrary((s) => s.liked.includes(track.id));
  return <button type="button" className={`ib like${liked ? ' on' : ''}`} aria-pressed={liked} aria-label={tr('like')} title={liked ? tr('unlike') : tr('like')} onClick={(e) => { e.stopPropagation(); useLibrary.getState().toggleLike(track); }}><Heart size={size} fill={liked ? 'currentColor' : 'none'} /></button>;
}
/** Bars that show which song is playing. Still when paused. */
export const Bars = ({ on }: { on: boolean }) => <span className={`bars${on ? ' go' : ''}`} aria-hidden="true"><i /><i /><i /></span>;

const PAGE = 120;
export function TrackList({ tracks, numbered, showAlbum = true, onRemove, onMove, label = 'Songs' }: { tracks: Track[]; numbered?: boolean; showAlbum?: boolean; onRemove?(i: number): void; onMove?(from: number, to: number): void; label?: string }) {
  const current = useCurrent()?.id, playing = usePlayer((s) => s.playing);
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
          <span className="tr-main"><span className="tr-title">{t.title}</span><button className="link" onClick={() => { useLibrary.getState().keep(t); useUi.getState().go('artist', t.artist); }}>{t.artist}</button></span>
          {showAlbum && <span className="tr-album">{t.source === 'audius' ? 'Audius' : <button className="link" onClick={() => useUi.getState().go('album', albumId(t))}>{t.album}</button>}</span>}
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
