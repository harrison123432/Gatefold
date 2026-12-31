import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, GripVertical, LayoutGrid } from 'lucide-react';
import { engine } from '../audio/engine';
import { useCurrent, usePlayer } from '../audio/player';
import { t, type TextKey } from '../app/i18n';
import { useVisible } from '../app/motion';
import { useUi } from '../app/ui';
import { useArtColors } from '../background/Backdrop';
import { albumsOf, artistsOf, mixesOf, useLibrary, useTracks } from '../library/store';
import { HOME_SECTIONS, WIDGETS, type HomeId, type HomeSection, type HomeSize, type WidgetId } from '../theme/schema';
import { activeProfile, allProfiles, useTheme } from '../theme/store';
import { Button, Choice, clock, IconButton } from '../ui/kit';
import { artsOf, Cover, PlayFab, Tile } from '../ui/music';
import { Seek, useCurrentLine, useLook } from '../ui/Player';

const TITLES: Record<HomeId, TextKey> = { now: 'now', widgets: 'widgets', recent: 'recentS', artists: 'artistsS', mixes: 'mixes', added: 'added', albums: 'albumsS' };

export function Home() {
  const { sections } = useLook().home, [edit, setEdit] = useState(false), drag = useRef(-1);
  const save = (s: HomeSection[]) => useTheme.getState().set('home.sections', s);
  const move = (from: number, to: number) => { if (to < 0 || to >= sections.length) return; const s = [...sections]; s.splice(to, 0, ...s.splice(from, 1)); save(s); };
  const change = (i: number, p: Partial<HomeSection>) => save(sections.map((s, k) => (k === i ? { ...s, ...p } : s)));
  const hour = new Date().getHours();
  return <div className="page home">
    <header className="page-head"><h1>{hour < 5 ? 'Up late' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'}</h1><Button kind="quiet" icon={LayoutGrid} aria-pressed={edit} onClick={() => setEdit(!edit)}>{edit ? t('done') : t('arrange')}</Button></header>
    {edit && <p className="muted">Drag sections or use the arrows to reorder them. The layout is saved in your profile.</p>}
    <div className="home-grid">{sections.map((s, i) => (edit || s.visible) && (
      <section key={s.id} className={`home-sec size-${s.size}${edit ? ' editing' : ''}${s.visible ? '' : ' off'}`} aria-label={HOME_SECTIONS[s.id]} draggable={edit}
        onDragStart={() => { drag.current = i; }} onDragOver={(e) => edit && e.preventDefault()} onDrop={(e) => { if (edit && drag.current >= 0) { e.preventDefault(); move(drag.current, i); drag.current = -1; } }}>
        {edit && <div className="sec-tools"><GripVertical size={18} /><b>{t(TITLES[s.id])}</b>
          <Choice<HomeSize> label="Size" hideLabel value={s.size} options={[{ value: 'half', name: 'Half' }, { value: 'full', name: 'Full' }, { value: 'large', name: 'Large' }]} onChange={(size) => change(i, { size })} />
          <IconButton icon={ArrowUp} label={`Move ${HOME_SECTIONS[s.id]} up`} size={18} disabled={!i} onClick={() => move(i, i - 1)} /><IconButton icon={ArrowDown} label={`Move ${HOME_SECTIONS[s.id]} down`} size={18} disabled={i === sections.length - 1} onClick={() => move(i, i + 1)} />
          <IconButton icon={s.visible ? Eye : EyeOff} label={s.visible ? `Hide ${HOME_SECTIONS[s.id]}` : `Show ${HOME_SECTIONS[s.id]}`} size={18} onClick={() => change(i, { visible: !s.visible })} /></div>}
        {s.visible && <Section id={s.id} size={s.size} edit={edit} />}
      </section>))}</div>
  </div>;
}

function Section({ id, size, edit }: { id: HomeId; size: HomeSize; edit: boolean }) {
  const tracks = useTracks(), lib = useLibrary(), go = useUi((s) => s.go);
  const n = size === 'half' ? 4 : size === 'full' ? 8 : 24;
  const tiles = useMemo(() => {
    const albums = () => albumsOf(tracks), byId = new Map(tracks.map((x) => [x.id, x]));
    switch (id) {
      case 'recent': return lib.recent.map((r) => byId.get(r.id)).filter((x) => !!x).slice(0, n).map((x) => ({ key: x.id, title: x.title, sub: x.artist, art: x.art, tracks: [x], open: () => { usePlayer.getState().playFrom([x]); } }));
      case 'artists': return artistsOf(tracks, lib.plays, lib.artistPhotos).sort((a, b) => b.plays - a.plays || b.tracks.length - a.tracks.length).slice(0, n).map((a) => ({ key: a.name, title: a.name, sub: `${a.tracks.length} ${a.tracks.length === 1 ? 'song' : 'songs'}`, art: a.art, round: true, tracks: a.tracks, open: () => go('artist', a.name) }));
      case 'mixes': return mixesOf(tracks, lib).slice(0, n).map((m) => ({ key: m.id, title: m.name, sub: m.description, arts: artsOf(m.tracks), tracks: m.tracks, open: () => go('mix', m.id) }));
      case 'added': return albums().sort((a, b) => b.addedAt - a.addedAt).slice(0, n).map((a) => ({ key: a.id, title: a.name, sub: a.artist, art: a.art, tracks: a.tracks, open: () => go('album', a.id) }));
      case 'albums': return albums().filter((a) => a.tracks.length > 1).sort((a, b) => b.tracks.reduce((s, x) => s + (lib.plays[x.id] ?? 0), 0) - a.tracks.reduce((s, x) => s + (lib.plays[x.id] ?? 0), 0)).slice(0, n).map((a) => ({ key: a.id, title: a.name, sub: a.artist, art: a.art, tracks: a.tracks, open: () => go('album', a.id) }));
      default: return [];
    }
  }, [id, tracks, lib.recent, lib.plays, lib.artistPhotos, lib.liked, n]);
  if (id === 'now') return <OnNow large={size === 'large'} />;
  if (id === 'widgets') return <Widgets edit={edit} />;
  return <><h2>{t(TITLES[id])}</h2>{tiles.length ? <div className={size === 'large' ? 'tiles' : 'shelf'}>{tiles.map(({ key, ...x }) => <Tile key={key} {...x} />)}</div> : <p className="muted">{id === 'recent' ? 'Songs you play will show up here.' : id === 'mixes' ? 'Add more music and Gatefold will build playlists from it.' : 'Nothing here yet.'}</p>}</>;
}

function OnNow({ large }: { large: boolean }) {
  const current = useCurrent(), tracks = useTracks(), track = current ?? tracks.filter((x) => x.source !== 'audius')[0], colors = useArtColors(track?.art);
  if (!track) return <p className="muted">Add some music to get started.</p>;
  return <div className={`onnow${large ? ' large' : ''}`} style={colors ? { background: `linear-gradient(105deg, color-mix(in srgb, ${colors[0]} 55%, var(--surface)), color-mix(in srgb, ${colors[1]} 22%, var(--surface)) 65%, var(--surface))` } : undefined}>
    <button className="onnow-art" aria-label={current ? t('openPlayer') : `Play ${track.title}`} onClick={() => (current ? useUi.setState({ overlay: 'player' }) : usePlayer.getState().playFrom(tracks, tracks.indexOf(track)))}><Cover src={track.art} /></button>
    <div className="onnow-text"><h2>{track.title}</h2><p>{track.artist}, {track.album}</p>
      {current ? <Seek /> : <p className="muted">{clock(track.duration)}</p>}
      <div className="toolbar"><PlayFab tracks={current ? [current] : tracks} label={track.title} />{current && <Button kind="quiet" onClick={() => useUi.setState({ overlay: 'lyrics' })}>{t('lyrics')}</Button>}</div></div>
  </div>;
}

function Widgets({ edit }: { edit: boolean }) {
  const on = useLook().home.widgets, set = (w: WidgetId[]) => useTheme.getState().set('home.widgets', w);
  return <>
    {edit && <div className="chips">{(Object.keys(WIDGETS) as WidgetId[]).map((w) => <button key={w} className="chip" aria-pressed={on.includes(w)} onClick={() => set(on.includes(w) ? on.filter((x) => x !== w) : [...on, w])}>{WIDGETS[w]}</button>)}</div>}
    <div className="widgets">{on.map((w) => <div key={w} className={`widget w-${w}`}>{{ lyric: <LyricWidget />, visual: <VisualWidget />, profile: <ProfileWidget />, stats: <StatsWidget />, clock: <ClockWidget /> }[w]}</div>)}</div>
  </>;
}
function LyricWidget() {
  const track = useCurrent(), line = useCurrentLine(track);
  return <button onClick={() => track && useUi.setState({ overlay: 'lyrics' })} disabled={!track}><span className="w-big lyric">{line || (track ? '…' : 'Play a song to follow its words here')}</span><small>{track ? track.title : t('lyrics')}</small></button>;
}
function VisualWidget() {
  const ref = useRef<HTMLDivElement>(null), playing = usePlayer((s) => s.playing), awake = useVisible(), on = useLook().motion.enabled, covered = useUi((s) => !!s.overlay), run = playing && awake && on && !covered;
  useEffect(() => {
    const bars = [...ref.current!.children] as HTMLElement[]; let raf = 0;
    if (!run) { bars.forEach((b, i) => { b.style.transform = `scaleY(${0.14 + 0.1 * Math.sin(i * 0.7) ** 2})`; }); return; }
    const f = () => { const s = engine.spectrum(); bars.forEach((b, i) => { b.style.transform = `scaleY(${0.05 + (s[1 + Math.floor((i / bars.length) ** 1.5 * 105)] / 255) * 0.95})`; }); raf = requestAnimationFrame(f); };
    f(); return () => cancelAnimationFrame(raf);
  }, [run]);
  return <><div ref={ref} className="w-vis" aria-hidden="true">{Array.from({ length: 28 }, (_, i) => <i key={i} />)}</div><small>Sound</small></>;
}
function ProfileWidget() {
  const state = useTheme(), active = activeProfile(state);
  return <><div className="w-profiles">{allProfiles(state).slice(0, 6).map((p) => <button key={p.id} aria-pressed={p.id === active.id} aria-label={`Use ${p.name}`} title={p.name} onClick={() => state.apply(p.id)} style={{ background: `linear-gradient(135deg, ${p.theme.backgrounds.app.base === 'gradient' ? p.theme.backgrounds.app.c2 : p.theme.colors.background} 50%, ${p.theme.colors.accent} 50%)` }} />)}</div><small>{active.name} profile</small></>;
}
function StatsWidget() {
  const s = useLibrary((x) => x.seconds), plays = useLibrary((x) => Object.values(x.plays).reduce((a, b) => a + b, 0)), m = Math.floor(s / 60);
  return <><span className="w-big">{m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`}</span><small>listened, {plays} {plays === 1 ? 'play' : 'plays'}</small></>;
}
function ClockWidget() {
  const [d, set] = useState(new Date());
  useEffect(() => { const i = setInterval(() => set(new Date()), 5000); return () => clearInterval(i); }, []);
  return <><span className="w-big">{d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span><small>{d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}</small></>;
}
