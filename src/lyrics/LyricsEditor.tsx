import { useMemo, useState } from 'react';
import { ArrowLeft, Download, FileUp, Loader2, Search, Timer, Undo2 } from 'lucide-react';
import { heardTime, useCurrent, usePlayer } from '../audio/player';
import { saveFile } from '../app/save';
import { useSettings } from '../app/settings';
import { closeDialog, toast } from '../app/ui';
import { lyricsFor, useLibrary } from '../library/store';
import type { LyricLine, Track } from '../library/types';
import { asSong, browseLyrics, cleanTitle, lyricsOf, mainArtist, type Found } from '../providers/lrclib';
import { Button, clock, Dialog, pickFiles } from '../ui/kit';
import { parseLyrics, syllables, toLrc } from './lrc';

const KIND = { word: 'Word by word', line: 'Line by line', plain: 'Not timed', instrumental: 'Instrumental' };
/** Paste, upload, look up, time or save lyrics for one song. */
export function LyricsEditor({ track, find = false }: { track: Track; find?: boolean }) {
  const saved = useLibrary((s) => lyricsFor(s, s.tracks[track.id] ?? track)), edited = useLibrary((s) => !!s.edits[track.id] && !!(s.tracks[track.id] ?? track).lyrics);
  const offset = useLibrary((s) => s.offsets[track.id] ?? 0), online = useSettings((s) => s.online);
  const [text, setText] = useState(() => (saved ? toLrc(saved) : '')), [source, setSource] = useState(saved?.source ?? 'Added by you');
  const [view, setView] = useState<'edit' | 'find' | 'time'>(find ? 'find' : 'edit'), [stamps, setStamps] = useState<number[]>([]), [bySyllable, setBySyllable] = useState(false);
  const here = useCurrent()?.id === track.id, playing = usePlayer((s) => s.playing);
  const parsed = parseLyrics(text, track.duration, source), rows = parsed.lines.filter((l) => l.text);
  const change = (v: string, from = 'Added by you') => { setText(v); setSource(from); };
  const save = () => { useLibrary.getState().setLyrics(track.id, text.trim() ? parsed : null); closeDialog(); toast(text.trim() ? 'Lyrics saved.' : 'Lyrics removed.'); };
  // Each thing to tap: a whole line, or every syllable of it.
  const taps = useMemo(() => rows.flatMap((r, line) => (bySyllable ? r.text.split(' ').filter(Boolean).flatMap((w) => { const s = syllables(w); return s.map((x, i) => ({ line, text: x, join: i < s.length - 1 })); }) : [{ line, text: r.text, join: false }])), [text, bySyllable]); // eslint-disable-line
  const startSync = (syl: boolean) => { if (!here) usePlayer.getState().playFrom([track]); else { usePlayer.getState().seek(0); if (!playing) usePlayer.getState().toggle(); } setBySyllable(syl); setStamps([]); setView('time'); };
  const finish = (at: number[]) => {
    const lines: LyricLine[] = rows.map((r, i) => { const mine = taps.map((x, k) => ({ ...x, t: at[k] })).filter((x) => x.line === i); return { t: mine[0].t, end: 0, text: r.text, words: bySyllable ? mine.map((x) => ({ t: x.t, d: 0, text: x.text, join: x.join })) : undefined }; });
    change(toLrc({ synced: true, source: '', lines })); setView('edit'); toast(bySyllable ? 'Every syllable is timed. Save to keep them.' : 'All lines are timed. Save to keep them.');
  };
  const tap = () => { const next = [...stamps, heardTime()]; if (next.length < taps.length) setStamps(next); else finish(next); };
  if (view === 'time') {
    const at = taps[stamps.length], first = taps.findIndex((x) => x.line === at.line);
    return <Dialog title="Time the lyrics" onClose={() => setView('edit')}>
      <p>Press the button (or Space) at the moment {bySyllable ? 'the highlighted part is sung' : 'each line starts'}.</p>
      <p className="sync-line">{bySyllable ? taps.filter((x) => x.line === at.line).map((x, i) => <span key={i} className={first + i === stamps.length ? 'now' : first + i < stamps.length ? '' : 'todo'}>{x.text}{x.join ? '' : ' '}</span>) : at.text}</p><p className="muted">{rows[at.line + 1]?.text ?? 'Last line'}</p>
      <footer><Button kind="quiet" icon={Undo2} disabled={!stamps.length} onClick={() => setStamps(stamps.slice(0, -1))}>Undo last</Button><Button autoFocus onClick={tap}>{bySyllable ? 'This part starts now' : 'This line starts now'} ({stamps.length + 1} of {taps.length})</Button></footer></Dialog>;
  }
  if (view === 'find') return <Dialog title={`Find lyrics for ${track.title}`} wide><Browse track={track} back={() => setView('edit')} pick={(f) => { if (f.kind === 'instrumental') { toast('That entry is marked as an instrumental, so it has no words.'); return; } const l = lyricsOf(f, track.duration, true); change(toLrc(l), l.source); setView('edit'); toast('Check the words below, then save.'); }} /></Dialog>;
  return <Dialog title={`Lyrics for ${track.title}`} wide>
    <div className="toolbar">
      {online && <Button kind="quiet" icon={Search} onClick={() => setView('find')}>Find online</Button>}
      <Button kind="quiet" icon={FileUp} onClick={() => pickFiles('.lrc,.txt,text/plain', false, async ([f]) => { if (!f) return; if (f.size > 1e6) toast('That file is too large to be lyrics.', { bad: true }); else change(await f.text(), 'LRC file'); })}>Open LRC file</Button>
      <Button kind="quiet" icon={Download} disabled={!rows.length} onClick={() => void saveFile(`${track.artist} - ${track.title}.lrc`.replace(/[\\/:*?"<>|]/g, '_'), `[ti:${track.title}]\n[ar:${track.artist}]\n[al:${track.album}]\n${toLrc(parsed)}\n`).then((ok) => ok && toast('LRC file saved.'))}>Save LRC file</Button>
      <Button kind="quiet" icon={Timer} disabled={!rows.length} onClick={() => startSync(false)}>Time by tapping</Button><Button kind="quiet" icon={Timer} disabled={!rows.length} onClick={() => startSync(true)}>Time each syllable</Button>
    </div>
    <label className="field"><span>Paste lyrics, with or without [mm:ss] times</span><textarea rows={12} value={text} onChange={(e) => change(e.target.value)} spellCheck={false} /></label>
    <p className="muted">{!text.trim() ? 'No lyrics yet.' : parsed.synced ? `${rows.length} timed ${rows.length === 1 ? 'line' : 'lines'}.` : `${rows.length} ${rows.length === 1 ? 'line' : 'lines'} without times. They show as plain text until you time them.`}</p>
    <label className="field row"><span>Shift timing<small>Positive numbers show lines later</small></span><span className="stepper"><input type="number" step={0.1} min={-10} max={10} value={offset} onChange={(e) => useLibrary.getState().setOffset(track.id, Math.max(-10, Math.min(10, +e.target.value || 0)))} /> seconds</span></label>
    <footer>{edited && <Button kind="quiet" onClick={() => { useLibrary.getState().setLyrics(track.id, null); closeDialog(); toast('Your lyrics changes were removed.'); }}>Use original</Button>}<Button kind="quiet" onClick={closeDialog}>Cancel</Button><Button onClick={save}>Save lyrics</Button></footer>
  </Dialog>;
}

function Browse({ track: given, pick, back }: { track: Track; pick(f: Found): void; back(): void }) {
  const track = asSong(given);
  const [q, setQ] = useState(() => `${/^unknown artist$/i.test(track.artist) ? '' : mainArtist(track.artist)} ${cleanTitle(track.title, track.artist)}`.trim()), [s, set] = useState<{ busy: boolean; list?: Found[]; error?: string }>({ busy: false });
  const go = async () => { if (!q.trim()) return; set({ busy: true }); try { set({ busy: false, list: await browseLyrics(q.trim(), track.duration) }); } catch (e) { set({ busy: false, error: (e as Error).message }); } };
  const [started, start] = useState(false); if (!started) { start(true); queueMicrotask(() => void go()); }
  return <><form className="toolbar" onSubmit={(e) => { e.preventDefault(); void go(); }}><input className="grow" aria-label="Artist and title" value={q} onChange={(e) => setQ(e.target.value)} /><Button type="submit" icon={Search} disabled={s.busy}>Search</Button></form>
    <p className="muted">Your song is {clock(track.duration)} long. Lyrics from a version of the same length fit best.</p>
    <div className="pick found" aria-live="polite">{s.busy ? <p className="muted"><Loader2 className="spinner" size={18} /> Searching…</p> : s.error ? <p>{s.error}</p> : s.list && !s.list.length ? <p>Nothing found. Try fewer words.</p>
      : s.list?.map((f) => { const near = Math.abs(f.duration - track.duration) <= 3; return <button key={f.id} onClick={() => pick(f)}><span className="tr-main"><b>{f.title}</b><span>{f.artist}{f.album && `, ${f.album}`}</span></span><span className="tag">{KIND[f.kind]}</span><span className={near ? 'fit' : 'muted'}>{clock(f.duration)}{near && ' ✓'}</span></button>; })}</div>
    <footer><Button kind="quiet" icon={ArrowLeft} onClick={back}>Back to editing</Button></footer></>;
}
