import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useSettings } from '../app/settings';
import { toast, useUi } from '../app/ui';
import type { Track } from '../library/types';
import { known, popularMusic, searchYouTube, testKey, validKey } from '../providers/youtube';
import { warm } from '../youtube/tube';
import { Button, Empty } from '../ui/kit';
import { Tile, TrackList } from '../ui/music';
import { usePlayer } from '../audio/player';

type Load = { state: 'idle' | 'busy' | 'done' | 'error'; list: Track[]; error: string };
const IDLE: Load = { state: 'idle', list: [], error: '' };
/** YouTube's answer to a search, in YouTube's own order. `sure` is true once the person presses Enter. */
export function YouTubeResults({ q, sure }: { q: string; sure: boolean }) {
  const [s, set] = useState<Load>(IDLE), [again, retry] = useState(0);
  useEffect(() => {
    if (q.length < 2) { set(IDLE); return; }
    let live = true; set({ ...IDLE, state: 'busy' });
    // Waits for a pause in typing, because YouTube only allows 100 searches a day.
    const timer = setTimeout(() => searchYouTube(q).then((list) => live && set({ state: 'done', list, error: '' })).catch((e: Error) => live && set({ state: 'error', list: [], error: e.message })), sure || known(q) ? 0 : 1100);
    return () => { live = false; clearTimeout(timer); };
  }, [q, sure, again]);
  if (s.state === 'idle') return null;
  return <section aria-label="YouTube results"><h2>From YouTube</h2>
    {s.state === 'busy' ? <p className="muted"><Loader2 className="spinner" size={18} /> Searching YouTube…</p> : s.state === 'error' ? <Empty title="YouTube search didn't work" action={<Button onClick={() => retry(again + 1)}>Try again</Button>}>{s.error}</Empty>
      : s.list.length ? <TrackList tracks={s.list} label="YouTube results" showAlbum={false} /> : <Empty title={`Nothing on YouTube for “${q}”`} />}</section>;
}
export function YouTubeFront() {
  const [list, set] = useState<Track[]>([]);
  useEffect(() => { let live = true; void warm().catch(() => {}); popularMusic().then((l) => live && set(l)).catch(() => {}); return () => { live = false; }; }, []);
  if (!list.length) return null;
  return <section className="yt-front"><h2>Popular music on YouTube</h2><div className="shelf">{list.map((t, i) => <Tile key={t.id} title={t.title} sub={t.artist} art={t.art} tracks={[t]} open={() => usePlayer.getState().playFrom(list, i)} />)}</div></section>;
}

const Out = ({ href, children }: { href: string; children: string }) => <a className="link strong" href={href} target="_blank" rel="noreferrer">{children}</a>;
export function YouTubeSetup() {
  const s = useSettings(), [key, setKey] = useState(s.youtubeKey), [busy, setBusy] = useState(false), saved = validKey(s.youtubeKey) && key === s.youtubeKey;
  const save = async () => {
    setBusy(true);
    try { await testKey(key); s.update({ youtubeKey: key }); toast('YouTube is ready.'); useUi.getState().go('search'); } catch (e) { toast((e as Error).message, { bad: true }); }
    setBusy(false);
  };
  return <div className="page settings"><h1>Set up YouTube</h1>
    <p className="muted">YouTube needs a free key of your own to search with. You only do this once, and it takes about five minutes.</p>
    <ol className="sp-steps">
      <li>Open <Out href="https://console.cloud.google.com/projectcreate">Google Cloud</Out>, sign in with your Google account, name the project Gatefold and choose Create. You don't need to add a payment card.</li>
      <li>Open <Out href="https://console.cloud.google.com/apis/library/youtube.googleapis.com">YouTube Data API v3</Out>, check Gatefold is the chosen project, and press Enable.</li>
      <li>Open <Out href="https://console.cloud.google.com/apis/credentials">Credentials</Out>, choose Create credentials, then API key.</li>
      <li>Restrict the key to YouTube Data API v3, and leave Application restrictions on None.</li>
      <li>Copy the key and paste it here. Treat it like a password and don't share it.</li>
    </ol>
    <label className="field"><span>API key</span><input type="password" spellCheck={false} autoComplete="off" value={key} onChange={(e) => setKey(e.target.value.trim())} /></label>
    <p className="muted">By using YouTube here you agree to <Out href="https://www.youtube.com/t/terms">YouTube's Terms of Service</Out>. Google's <Out href="https://policies.google.com/privacy">Privacy Policy</Out> covers what it collects. Gatefold sends your searches to YouTube and keeps the key on this device.</p>
    <div className="toolbar"><Button disabled={!validKey(key) || saved || busy} onClick={() => void save()}>{busy ? 'Checking…' : saved ? 'Key saved' : 'Save key'}</Button>{s.youtubeKey && <Button kind="quiet" onClick={() => { s.update({ youtubeKey: '' }); setKey(''); toast('Key removed.'); }}>Remove key</Button>}</div>
    <h2>What's different for YouTube songs</h2>
    <p className="muted">The video stays on screen, with synced lyrics beside it where they can be found. Ads may play, music pauses when the window is minimised, and there is no crossfade. YouTube allows 100 searches a day. Spotify rests while YouTube is your main source.</p>
  </div>;
}
