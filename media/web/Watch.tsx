import { useEffect, useRef, useState } from 'react';
import type { Item, Library } from '../shared/types.ts';
import { nextEpisode } from '../shared/watching.ts';
import { api, message } from './api.ts';
import { finished, number, showLink } from './kit.tsx';

const SAVE_EVERY = 5000;

/** Stays on the page between episodes, so full screen and permission to play carry over. */
export function Watch({ id }: { id: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [now, setNow] = useState<{ item: Item; next: Item | null } | null>(null);
  const [problem, setProblem] = useState(''), [unsaved, setUnsaved] = useState(false);

  useEffect(() => {
    const v = video.current!;
    let item: Item | null = null, next: Item | null = null, placed = false, left = false, last = 0, saved = -1;
    setProblem('');

    const save = (keepalive = false) => {
      // Nothing is saved until the old place has been restored, so opening a film can't lose it.
      if (!item || !placed || !Number.isFinite(v.duration) || v.currentTime === saved) return;
      last = Date.now(); saved = v.currentTime;
      api('PUT', `/items/${item.id}/progress`, { position: v.currentTime, duration: v.duration }, { keepalive })
        .then(() => { if (left) window.dispatchEvent(new Event('library-changed')); else setUnsaved(false); }, () => { if (!left) { saved = -1; setUnsaved(true); } });
    };
    const on = {
      loadedmetadata: () => {
        if (!item) return;
        const at = item.progress && !finished(item) ? item.progress.position : 0;
        if (at > 0) v.currentTime = at; else placed = true;
        v.play().catch(() => { /* the browser wants a tap on play first */ });
      },
      seeked: () => { placed = true; if (v.paused) save(); },
      timeupdate: () => { if (!v.paused && Date.now() - last >= SAVE_EVERY) save(); },
      pause: () => save(),
      ended: () => { save(); if (next) location.replace(`#/watch/${next.id}`); },
      error: () => { if (v.getAttribute('src')) setProblem('This video couldn’t be played. Check your connection, then open it again.'); },
    };
    const leaving = () => { if (document.visibilityState === 'hidden') save(true); };
    const gone = () => save(true);
    for (const [k, f] of Object.entries(on)) v.addEventListener(k, f);
    document.addEventListener('visibilitychange', leaving); addEventListener('pagehide', gone);

    // Ask afresh: another device may have moved on since this page was opened.
    api<Library>('GET', '/library').then(({ items }) => {
      if (left) return;
      item = items.find((i) => i.id === id) ?? null;
      if (!item) { setProblem('That video isn’t in the library any more.'); return; }
      next = nextEpisode(items, item);
      setNow({ item, next });
      v.src = `/api/items/${id}/video`;
    }).catch((e) => { if (!left) setProblem(message(e)); });

    return () => {
      save(true); left = true;
      for (const [k, f] of Object.entries(on)) v.removeEventListener(k, f);
      document.removeEventListener('visibilitychange', leaving); removeEventListener('pagehide', gone);
      v.pause();
    };
  }, [id]);

  // Let go of the video when leaving the player altogether, so it stops downloading.
  useEffect(() => { const v = video.current!; return () => { v.removeAttribute('src'); v.load(); }; }, []);

  const item = now?.item;
  const back = !item ? '#/' : item.kind === 'movie' ? `#/film/${item.id}` : showLink(item.title);
  return (
    <main className="watch">
      <header>
        <a className="button" href={back}>← Back</a>
        {item && <h1>{item.title}{item.kind === 'episode' && <small>{number(item)}</small>}</h1>}
        {now?.next && <a className="button" href={`#/watch/${now.next.id}`} onClick={(e) => { e.preventDefault(); location.replace(`#/watch/${now.next!.id}`); }}>Next episode</a>}
      </header>
      {problem && <p className="problem" role="alert">{problem}</p>}
      {unsaved && !problem && <p className="problem" role="status">Your place isn’t being saved right now. Trying again…</p>}
      <video ref={video} controls playsInline preload="metadata" />
    </main>
  );
}
