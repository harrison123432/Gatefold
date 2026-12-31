import { useState } from 'react';
import { FileUp, Search, Timer, Undo2 } from 'lucide-react';
import { engine } from '../audio/engine';
import { useCurrent, usePlayer } from '../audio/player';
import { useSettings } from '../app/settings';
import { closeDialog, toast } from '../app/ui';
import { lyricsFor, useLibrary } from '../library/store';
import type { Track } from '../library/types';
import { findLyrics } from '../providers/lrclib';
import { Button, Dialog, pickFiles } from '../ui/kit';
import { parseLyrics, toLrc } from './lrc';

/** Paste, upload, look up or time lyrics for one song. */
export function LyricsEditor({ track }: { track: Track }) {
  const saved = useLibrary((s) => lyricsFor(s, s.tracks[track.id] ?? track)), edited = useLibrary((s) => !!s.edits[track.id]);
  const offset = useLibrary((s) => s.offsets[track.id] ?? 0), online = useSettings((s) => s.online);
  const [text, setText] = useState(() => (saved ? toLrc(saved) : ''));
  const [busy, setBusy] = useState(false), [stamps, setStamps] = useState<number[] | null>(null);
  const here = useCurrent()?.id === track.id, playing = usePlayer((s) => s.playing);
  const parsed = parseLyrics(text, track.duration), rows = parsed.lines.filter((l) => l.text);
  const save = () => { useLibrary.getState().setLyrics(track.id, text.trim() ? parsed : null); closeDialog(); toast(text.trim() ? 'Lyrics saved.' : 'Lyrics removed.'); };
  const lookUp = async () => {
    setBusy(true);
    try { const l = await findLyrics(track); if (l) { setText(toLrc(l)); toast(l.synced ? 'Found synced lyrics. Save to keep them.' : 'Found lyrics without timings. Save to keep them.'); } else toast(`No lyrics found for ${track.title}.`); }
    catch (e) { toast((e as Error).message, { bad: true }); }
    setBusy(false);
  };
  const startSync = () => { if (!here) usePlayer.getState().playFrom([track]); else { usePlayer.getState().seek(0); if (!playing) usePlayer.getState().toggle(); } setStamps([]); };
  const tap = () => {
    const next = [...stamps!, engine.time];
    if (next.length < rows.length) { setStamps(next); return; }
    setText(rows.map((r, i) => `[${String(Math.floor(next[i] / 60)).padStart(2, '0')}:${(next[i] % 60).toFixed(2).padStart(5, '0')}]${r.text}`).join('\n'));
    setStamps(null); toast('All lines are timed. Save to keep them.');
  };
  if (stamps) return <Dialog title="Time the lyrics" onClose={() => setStamps(null)}>
    <p>Press the button (or Space) at the moment each line starts.</p>
    <p className="sync-line">{rows[stamps.length].text}</p><p className="muted">{rows[stamps.length + 1]?.text ?? 'Last line'}</p>
    <footer><Button kind="quiet" icon={Undo2} disabled={!stamps.length} onClick={() => setStamps(stamps.slice(0, -1))}>Undo last</Button><Button autoFocus onClick={tap}>This line starts now ({stamps.length + 1} of {rows.length})</Button></footer></Dialog>;
  return <Dialog title={`Lyrics for ${track.title}`} wide>
    <div className="toolbar">
      <Button kind="quiet" icon={FileUp} onClick={() => pickFiles('.lrc,.txt,text/plain', false, async ([f]) => { if (!f) return; if (f.size > 1e6) toast('That file is too large to be lyrics.', { bad: true }); else setText(await f.text()); })}>Open LRC file</Button>
      {online && <Button kind="quiet" icon={Search} disabled={busy} onClick={lookUp}>{busy ? 'Looking…' : 'Find online'}</Button>}
      <Button kind="quiet" icon={Timer} disabled={!rows.length} onClick={startSync}>Time by tapping</Button>
    </div>
    <label className="field"><span>Paste lyrics, with or without [mm:ss] times</span><textarea rows={12} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} /></label>
    <p className="muted">{!text.trim() ? 'No lyrics yet.' : parsed.synced ? `${rows.length} timed lines.` : `${rows.length} lines without times. They show as plain text until you time them.`}</p>
    <label className="field row"><span>Shift timing<small>Positive numbers show lines later</small></span><span className="stepper"><input type="number" step={0.1} min={-10} max={10} value={offset} onChange={(e) => useLibrary.getState().setOffset(track.id, Math.max(-10, Math.min(10, +e.target.value || 0)))} /> seconds</span></label>
    <footer>{edited && <Button kind="quiet" onClick={() => { useLibrary.getState().setLyrics(track.id, null); closeDialog(); toast('Your lyrics changes were removed.'); }}>Use original</Button>}<Button kind="quiet" onClick={closeDialog}>Cancel</Button><Button onClick={save}>Save lyrics</Button></footer>
  </Dialog>;
}
