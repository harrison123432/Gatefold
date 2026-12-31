import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, GripVertical, ListMusic, Expand, Loader2, Maximize2, MicVocal, MoreHorizontal, Pause, PictureInPicture2, Play, Repeat, Repeat1, Search, Shrink, Shuffle, SkipBack, SkipForward, SlidersHorizontal, Speaker, Volume1, Volume2, VolumeX, X } from 'lucide-react';
import { engine } from '../audio/engine';
import { heardTime, useCurrent, usePlayer, useProgress } from '../audio/player';
import { t as tr } from '../app/i18n';
import { useReduced } from '../app/motion';
import { useSettings } from '../app/settings';
import { openDialog, toast, useUi } from '../app/ui';
import { Backdrop } from '../background/Backdrop';
import { lyricsFor, useLibrary } from '../library/store';
import type { Lyrics, Track } from '../library/types';
import { LyricLines } from '../lyrics/LyricLines';
import { LyricsEditor } from '../lyrics/LyricsEditor';
import { lineAt } from '../lyrics/lrc';
import { devices } from '../audio/connect';
import { useSpotify, type Device } from '../providers/spotify';
import { lookUp, statusOf, wants } from '../lyrics/finder';
import { desktop } from '../desktop/api';
import { backgroundFor } from '../theme/schema';
import { useTheme } from '../theme/store';
import { canMini, toggleMini, useMini } from '../desktop/MiniPlayer';
import { LyricsPanel } from '../studio/panels';
import { Button, clock, Empty, IconButton, Menu, Slider } from './kit';
import { Cover, goArtist, LikeButton, PlayerArt, SpotifyLink, trackMenu } from './music';

export const useLook = () => useTheme((s) => (s.trying ?? s).theme);

export function Seek({ big }: { big?: boolean }) {
  const { time, duration } = useProgress(), track = useCurrent(), kind = useLook().player.progress;
  const [drag, setDrag] = useState<number | null>(null);
  const shown = drag ?? time, pct = duration ? Math.min(100, (shown / duration) * 100) : 0, peaks = track?.peaks;
  const wave = kind === 'wave' && peaks;
  const path = useMemo(() => peaks?.map((p, i) => { const h = Math.max(1.4, p * 19); return `M${i * 3 + 1} ${20 - h}V${20 + h}`; }).join(''), [peaks]);
  const commit = () => { if (drag !== null) { usePlayer.getState().seek(drag); setDrag(null); } };
  return <div className={`seek ${wave ? 'wave' : kind === 'line' ? 'line' : 'bar'}${big ? ' big' : ''}`}>
    <span className="time">{clock(shown)}</span>
    <div className="seek-track">
      {wave ? [0, 1].map((k) => <svg key={k} viewBox={`0 0 ${peaks.length * 3} 40`} preserveAspectRatio="none" className={k ? 'played' : ''} style={k ? { clipPath: `inset(0 ${100 - pct}% 0 0)` } : undefined} aria-hidden="true"><path d={path} /></svg>)
        : <span className="seek-bar"><i style={{ width: `${pct}%` }} /></span>}
      <input type="range" aria-label="Seek" aria-valuetext={`${clock(shown)} of ${clock(duration)}`} min={0} max={duration || 1} step={0.1} value={Math.min(shown, duration || 1)} disabled={!track}
        onChange={(e) => setDrag(+e.target.value)} onPointerUp={commit} onKeyUp={commit} onBlur={commit} onPointerCancel={() => setDrag(null)} />
    </div>
    <span className="time">{clock(duration)}</span>
  </div>;
}

export function Transport({ big }: { big?: boolean }) {
  const { playing, loading, index } = usePlayer(), { shuffle, repeat } = useSettings(), p = usePlayer.getState(), none = index < 0;
  const names = { off: `${tr('repeat')}: off`, all: `${tr('repeat')}: all`, one: `${tr('repeat')}: one song` };
  return <div className={`transport${big ? ' big' : ''}`}>
    <IconButton icon={Shuffle} label={tr('shuffle')} on={shuffle} className="side" size={18} onClick={() => p.setShuffle(!shuffle)} />
    <IconButton icon={SkipBack} label={tr('previous')} disabled={none} onClick={p.prev} />
    <button className="play" disabled={none} aria-label={playing ? tr('pause') : tr('play')} title={playing ? tr('pause') : tr('play')} onClick={p.toggle}>{loading && playing ? <Loader2 className="spinner" /> : playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}</button>
    <IconButton icon={SkipForward} label={tr('next')} disabled={none} onClick={() => p.next()} />
    <IconButton icon={repeat === 'one' ? Repeat1 : Repeat} label={names[repeat]} on={repeat !== 'off'} className="side" size={18} onClick={p.cycleRepeat} />
  </div>;
}

function Volume() {
  const { volume, muted } = usePlayer(), p = usePlayer.getState(), v = muted ? 0 : volume;
  return <div className="volume"><IconButton icon={v === 0 ? VolumeX : v < 50 ? Volume1 : Volume2} label={tr('mute')} on={muted} size={18} onClick={p.toggleMute} /><Slider label={tr('volume')} value={v} min={0} max={100} text={`${v}%`} onChange={p.setVolume} /></div>;
}
const RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];
function Speed() {
  const rate = usePlayer((s) => s.rate), spotify = useCurrent()?.source === 'spotify';
  if (spotify) return null;
  return <Menu className="ib rate" label={tr('speed')} items={() => RATES.map((r) => ({ label: `${r}×${r === 1 ? ' (normal)' : ''}`, run: () => usePlayer.getState().setRate(r) }))}><span aria-label={`${tr('speed')} ${rate}`} title={tr('speed')}>{rate}×</span></Menu>;
}
/** Only shown in browsers that can send sound to a chosen device. */
function Output() {
  const [list, set] = useState<MediaDeviceInfo[]>([]);
  useEffect(() => { if (engine.canPickOutput) navigator.mediaDevices?.enumerateDevices().then((d) => set(d.filter((x) => x.kind === 'audiooutput' && x.deviceId))).catch(() => {}); }, []);
  const source = useCurrent()?.source, spotify = source === 'spotify', [places, setPlaces] = useState<Device[]>([]);
  useEffect(() => { if (spotify) devices().then(setPlaces).catch(() => {}); }, [spotify]);
  if (spotify) return places.length < 2 ? null : <Menu icon={Speaker} label={tr('output')} items={() => places.map((d) => ({ label: d.name, run: () => { useSpotify.setState({ device: d.id }); const p = usePlayer.getState(); p.replay(); } }))} />;
  if (list.length < 2 || source === 'youtube') return null;
  return <Menu icon={Speaker} label={tr('output')} items={() => list.map((d, i) => ({ label: d.label || (d.deviceId === 'default' ? 'System default' : `Speaker ${i + 1}`), run: () => void usePlayer.getState().setOutput(d.deviceId === 'default' ? '' : d.deviceId).catch(() => toast("That device couldn't be used.", { bad: true })) }))} />;
}

function MiniButton() { const on = useMini((s) => !!s.win); return <IconButton icon={PictureInPicture2} label={tr('mini')} size={18} on={on} onClick={() => void toggleMini()} />; }

/** Fills the whole screen, and hides the controls when the mouse rests. */
export function toggleFullscreen() { if (document.fullscreenElement) void document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => toast("This browser didn't allow full screen.", { bad: true })); }
function useFullscreen() {
  const [on, set] = useState(!!document.fullscreenElement), [idle, setIdle] = useState(false);
  useEffect(() => { const f = () => set(!!document.fullscreenElement); document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f); }, []);
  useEffect(() => {
    if (!on) { setIdle(false); return; }
    let t: ReturnType<typeof setTimeout>;
    const wake = () => { setIdle(false); clearTimeout(t); t = setTimeout(() => setIdle(true), 3000); };
    wake(); for (const e of ['pointermove', 'keydown', 'pointerdown']) addEventListener(e, wake);
    return () => { clearTimeout(t); for (const e of ['pointermove', 'keydown', 'pointerdown']) removeEventListener(e, wake); };
  }, [on]);
  return { on, idle };
}

/** The compact player. */
export function Dock() {
  const track = useCurrent(), { queueOpen } = useUi();
  const open = (overlay: 'player' | 'lyrics') => useUi.setState({ overlay });
  return <section className="dock" aria-label="Player">
    <div className="dock-info">
      {track ? <><button className="dock-art" aria-label={tr('openPlayer')} title={tr('openPlayer')} onClick={() => open('player')}><Cover src={track.art} /></button>
        <button className="dock-text" onClick={() => open('player')}><b>{track.title}</b><span>{track.artist}</span></button><LikeButton track={track} /><SpotifyLink track={track} /></>
        : <span className="muted">{tr('nothing')}</span>}
    </div>
    <div className="dock-mid"><Transport /><Seek /></div>
    <div className="dock-end"><Speed /><Output />
      <button type="button" className="lyr-btn" aria-label={tr('lyrics')} title={tr('lyrics')} disabled={!track} onClick={() => open('lyrics')}><MicVocal size={17} /><span>{tr('lyrics')}</span></button>
      <IconButton icon={ListMusic} label={tr('queue')} size={18} on={queueOpen} onClick={() => useUi.setState({ queueOpen: !queueOpen })} />
      {canMini && <MiniButton />}
      <Volume /><IconButton icon={Maximize2} label={tr('openPlayer')} size={17} disabled={!track} onClick={() => open('player')} /></div>
  </section>;
}

export function Queue({ inline }: { inline?: boolean }) {
  const { queue, index } = usePlayer(), tracks = useLibrary((s) => s.tracks), p = usePlayer.getState(), drag = useRef(-1);
  const [limit, setLimit] = useState(60);
  const now = tracks[queue[index]], next = queue.slice(index + 1);
  return <div className={`queue${inline ? ' inline' : ''}`}>
    <header><h2>{tr('queue')}</h2>{next.length > 0 && <Button kind="quiet" onClick={p.clearNext}>{tr('clear')}</Button>}{!inline && <IconButton icon={X} label={tr('close')} onClick={() => useUi.setState({ queueOpen: false })} />}</header>
    {now && <><h3>{tr('now')}</h3><div className="q-row on"><Cover src={now.art} /><span className="tr-main"><b>{now.title}</b><span>{now.artist}</span></span></div></>}
    <h3>{tr('upNext')}</h3>
    {!next.length && <p className="muted">Nothing after this. Use “Add to queue” on any song.</p>}
    <ol>{next.slice(0, limit).map((id, k) => { const t = tracks[id], i = index + 1 + k; if (!t) return null;
      return <li key={id + i} className="q-row" draggable onDragStart={() => { drag.current = i; }} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (drag.current >= 0) p.move(drag.current, i); drag.current = -1; }}>
        <button className="grip" aria-label={`Move ${t.title}. Use the up and down arrow keys.`} onKeyDown={(e) => { const d = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (d) { e.preventDefault(); p.move(i, i + d); const li = e.currentTarget.closest('ol')!; setTimeout(() => (li.children[k + d]?.querySelector('.grip') as HTMLElement)?.focus()); } }}><GripVertical size={16} /></button>
        <button className="q-play" onClick={() => p.jump(i)} aria-label={`Play ${t.title}`}><Cover src={t.art} /><span className="tr-main"><b>{t.title}</b><span>{t.artist}</span></span></button>
        <IconButton icon={X} label={`Remove ${t.title}`} size={16} onClick={() => p.removeAt(i)} /></li>; })}</ol>
    {next.length > limit && <Button kind="quiet" onClick={() => setLimit(limit + 100)}>Show more</Button>}
  </div>;
}

const songTime = (id: string) => { const p = usePlayer.getState(); return (p.playing && !p.loading ? heardTime() : useProgress.getState().time) - (useLibrary.getState().offsets[id] ?? 0); };
export function useLyrics(track?: Track): Lyrics | undefined { return useLibrary((s) => lyricsFor(s, track)); }

/** The line being sung now, for the home widget and the centred player. */
export function useCurrentLine(track?: Track): string {
  const lyrics = useLyrics(track), offset = useLibrary((s) => (track ? (s.offsets[track.id] ?? 0) : 0));
  return useProgress((s) => (lyrics?.synced ? (lyrics.lines[lineAt(lyrics.lines, s.time - offset)]?.text ?? '') : ''));
}
export function SongLyrics({ track, size }: { track: Track; size?: number }) {
  const lyrics = useLyrics(track), style = useLook().lyrics, playing = usePlayer((s) => s.playing), auto = useSettings((s) => s.findLyrics && s.online);
  const offset = useLibrary((s) => s.offsets[track.id]);
  // Re-check the line after seeking while paused.
  const tick = useProgress((s) => (playing ? 0 : s.time)) + (offset ?? 0);
  const [state, setState] = useState<'idle' | 'busy' | 'none'>('idle');
  const now = useCallback(() => songTime(track.id), [track.id]);
  const online = useSettings((s) => s.online), kind = statusOf(lyrics);
  useEffect(() => {
    setState('idle');
    if (!auto || !wants(track.id)) return;
    let live = true; setState('busy');
    lookUp(track).then((l) => live && setState(l ? 'idle' : 'none')).catch(() => live && setState('idle'));
    return () => { live = false; };
  }, [track.id]); // eslint-disable-line
  if (track.source === 'spotify') return <Empty title="See the lyrics in Spotify" action={desktop && <Button icon={MicVocal} onClick={() => void desktop!.openSpotify().then((ok) => { if (!ok) toast("Spotify couldn't be opened.", { bad: true }); })}>Open Spotify</Button>}>Press the lyrics icon at the bottom of the Spotify window. Spotify doesn't let other apps show lyrics with its music, but songs from your own files get synced lyrics here.</Empty>;
  const edit = (find: boolean) => { useLibrary.getState().keep(track); openDialog(<LyricsEditor track={track} find={find} />); };
  if (kind === 'none' || kind === 'instrumental') return <Empty title={kind === 'instrumental' ? 'This one is an instrumental' : state === 'busy' ? 'Looking for lyrics…' : state === 'none' ? 'No lyrics found automatically' : 'No lyrics yet'} action={state !== 'busy' && <div className="toolbar centre">{online && <Button icon={Search} onClick={() => edit(true)}>Search for lyrics</Button>}<Button kind="quiet" onClick={() => edit(false)}>Add lyrics</Button></div>} />;
  return <LyricLines key={track.id} lyrics={lyrics!} style={style} now={now} running={playing} tick={tick} size={size} onSeek={(t) => { usePlayer.getState().seek(t + (offset ?? 0) + 0.01); if (!usePlayer.getState().playing) usePlayer.getState().toggle(); }} />;
}

/** Full-screen player and lyrics, each with its own background. */
export function Overlay() {
  const overlay = useUi((s) => s.overlay)!, theme = useLook(), track = useCurrent(), playing = usePlayer((s) => s.playing), reduced = useReduced();
  const [side, setSide] = useState<'lyrics' | 'queue'>('lyrics'), [style, setStyle] = useState(false);
  const screen = useFullscreen(), line = useCurrentLine(track), ref = useRef<HTMLElement>(null);
  const close = () => useUi.setState({ overlay: null });
  useEffect(() => { ref.current?.focus(); }, []);
  // On the window, because focus can fall back to the page after a dialog closes.
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open],.menu')) return; if (style) setStyle(false); else close(); };
    addEventListener('keydown', f); return () => removeEventListener('keydown', f);
  }, [style]);
  useEffect(() => { if (!track) close(); }, [track]);
  if (!track) return null;
  const full = overlay === 'lyrics', centred = theme.player.expandedLayout === 'centred';
  return <section className={`overlay${screen.idle && !style ? ' idle' : ''} ${full ? 'full' : theme.player.expandedLayout}`} ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={full ? tr('lyrics') : 'Expanded player'}>
    <Backdrop bg={backgroundFor(theme, full ? 'lyrics' : 'player')} track={track} screen={full ? 'lyrics' : 'player'} />
    <header className="ov-top"><IconButton icon={ChevronDown} label={tr('close')} size={24} onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); close(); }} />
      <div className="ov-tabs" role="tablist"><button role="tab" aria-selected={!full} onClick={() => useUi.setState({ overlay: 'player' })}>{tr('now')}</button><button role="tab" aria-selected={full} onClick={() => useUi.setState({ overlay: 'lyrics' })}>{tr('lyrics')}</button></div>
      <div className="ov-actions">
        {!full && !centred && <IconButton icon={ListMusic} label={tr('queue')} on={side === 'queue'} onClick={() => setSide(side === 'queue' ? 'lyrics' : 'queue')} />}
        {document.fullscreenEnabled && <IconButton icon={screen.on ? Shrink : Expand} label={tr('fullscreen')} on={screen.on} onClick={toggleFullscreen} />}
        <IconButton icon={SlidersHorizontal} label="Lyrics style" on={style} onClick={() => setStyle(!style)} />
        <Menu icon={MoreHorizontal} label="More" items={() => trackMenu(track)} /></div></header>
    <div className="ov-body">
      {!full && <div className="ov-now"><PlayerArt track={track} kind={theme.player.artwork} playing={playing} reduced={reduced} />
        <div className="ov-meta"><div><h1>{track.title}</h1><button className="link" onClick={() => goArtist(track)}>{track.artist}</button></div><LikeButton track={track} size={24} /><SpotifyLink track={track} /></div>
        {centred && <button className="ov-line" onClick={() => useUi.setState({ overlay: 'lyrics' })}>{line || '\u00a0'}</button>}
        <Seek big /><Transport big /><div className="ov-extra"><Speed /><Output /><Volume /></div></div>}
      {(full || !centred) && <div className="ov-side">{side === 'queue' && !full ? <Queue inline /> : <SongLyrics track={track} size={full ? undefined : Math.min(theme.lyrics.size, 30)} />}</div>}
      {style && <aside className="ov-style" aria-label="Lyrics style"><header><h2>Lyrics style</h2><IconButton icon={X} label={tr('close')} onClick={() => setStyle(false)} /></header><LyricsPanel /></aside>}
    </div>
    {full && <footer className="ov-mini"><Cover src={track.art} /><div className="ov-song"><div className="dock-text"><b>{track.title}</b><span>{track.artist}</span></div><SpotifyLink track={track} /></div><Seek /><Transport /></footer>}
  </section>;
}
