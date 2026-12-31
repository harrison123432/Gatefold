import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { LocateFixed } from 'lucide-react';
import type { Lyrics, Word } from '../library/types';
import type { Theme } from '../theme/schema';
import { mix } from '../theme/color';
import { fontStack } from '../theme/css';
import { useReduced } from '../app/motion';
import { t as tr } from '../app/i18n';
import { lineAt, wordsOf } from './lrc';

type Style = Theme['lyrics'];
export function effectsOf(l: Style) {
  const only = (k: string) => l.style === k;
  return l.style === 'custom'
    ? { fade: l.fxFade, karaoke: l.fxKaraoke, glow: l.fxGlow, slide: l.fxSlide, type: l.fxType }
    : { fade: only('fade') || only('glow') || only('karaoke') || only('slide'), karaoke: only('karaoke'), glow: only('glow'), slide: only('slide'), type: only('typewriter') };
}
/** Puts syllables of one word together so a line never breaks inside it. */
function groups(w: Word[]): number[][] { const out: number[][] = [[]]; w.forEach((x, i) => { out.at(-1)!.push(i); if (!x.join && i < w.length - 1) out.push([]); }); return out; }
interface Props { lyrics: Lyrics; style: Style; now(): number; running: boolean; tick?: number; onSeek?(t: number): void; size?: number }

/** Shows lyrics and follows the song. Used by the player and by the Studio preview, each with its own clock. */
export function LyricLines({ lyrics, style, now, running, tick, onSeek, size = style.size }: Props) {
  const reduced = useReduced();
  const all = effectsOf(style), fx = reduced ? { fade: false, karaoke: false, glow: all.glow, slide: false, type: false } : all;
  const byWord = fx.karaoke || fx.type;
  const box = useRef<HTMLDivElement>(null), wordEls = useRef<HTMLElement[]>([]);
  const { lines, synced } = lyrics;
  const words = useMemo(() => lines.map(wordsOf), [lines]);
  const [active, setActive] = useState(() => (synced ? lineAt(lines, now()) : -1));
  const [free, setFree] = useState(false);
  const freeUntil = useRef(0), glide = useRef(0);

  const update = useCallback(() => {
    if (!synced) return;
    const t = now(), i = lineAt(lines, t);
    setActive(i);
    if (byWord && i >= 0) words[i].forEach((w, k) => {
      const el = wordEls.current[k];
      if (el?.dataset.line === String(i)) el.style.setProperty('--p', `${Math.max(0, Math.min(1, (t - w.t) / (w.d || 0.2))) * 100}%`);
    });
  }, [synced, now, lines, words, byWord]);

  useEffect(() => {
    update();
    if (!running || !synced) return;
    let raf = 0;
    const f = () => { update(); if (freeUntil.current && performance.now() > freeUntil.current) { freeUntil.current = 0; setFree(false); } raf = requestAnimationFrame(f); };
    raf = requestAnimationFrame(f);
    return () => cancelAnimationFrame(raf);
  }, [update, running, synced, tick, active]);

  const speed = reduced ? 0 : style.speed;
  useEffect(() => {
    const b = box.current;
    if (!b || !synced || free) return;
    const el = b.querySelectorAll<HTMLElement>('.ly')[Math.max(0, active)];
    if (!el) return;
    const from = b.scrollTop, to = Math.max(0, Math.min(b.scrollHeight - b.clientHeight, el.offsetTop - b.clientHeight * 0.4 + el.offsetHeight / 2)), t0 = performance.now();
    cancelAnimationFrame(glide.current);
    if (!speed || Math.abs(to - from) > b.clientHeight * 2) { b.scrollTop = to; return; }
    const step = (n: number) => { const k = Math.min(1, (n - t0) / (speed * 1.25)); b.scrollTop = from + (to - from) * (1 - (1 - k) ** 3); if (k < 1) glide.current = requestAnimationFrame(step); };
    glide.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(glide.current);
  }, [active, synced, free, speed, lines, size]);

  // Scrolling by hand stops the auto-scroll for a few seconds.
  const letGo = () => { if (!synced) return; cancelAnimationFrame(glide.current); freeUntil.current = performance.now() + 5000; setFree(true); };
  const origin = { left: 'left center', center: 'center', right: 'right center' }[style.align];
  const vars = {
    '--ly-size': `${size}px`, '--ly-want': `${size}px`,  '--ly-weight': style.weight, '--ly-line': style.lineSpacing / 100, '--ly-font': fontStack(style.font), '--ly-align': style.align, '--ly-origin': origin,
    '--ly-on': mix(style.color, style.highlight, 0.4 + style.intensity * 0.006), '--ly-off': style.color, '--ly-op': style.opacity / 100, '--ly-scale': style.scale / 100,
    '--ly-ms': `${fx.fade || fx.slide || fx.glow ? speed : 0}ms`,
    '--ly-shadow': style.shadow ? `0 2px ${4 + style.shadow * 0.16}px rgba(0,0,0,${style.shadow / 100})` : '0 0 0 transparent',
    '--ly-glow': fx.glow ? `0 0 ${10 + style.intensity * 0.3}px ${style.highlight}${Math.round(60 + style.intensity * 1.6).toString(16).padStart(2, '0')}` : '0 0 0 transparent',
  } as CSSProperties;
  return (
    <div className="ly-wrap" style={vars}>
      <div ref={box} className={`ly-box${synced ? '' : ' plain'}${fx.slide ? ' slide' : ''}`} onWheel={letGo} onTouchMove={letGo} tabIndex={0} role="region" aria-label={tr('lyrics')}
        onKeyDown={(e) => ['PageDown', 'PageUp', 'Home', 'End'].includes(e.key) && letGo()}>
        {lines.map((l, i) => {
          const on = synced && i === active;
          const body = !l.text ? <span className="ly-rest" aria-hidden="true"><i /><i /><i /></span>
            : on && byWord ? groups(words[i]).map((g) => <span key={g[0]}><span className="ly-group">{g.map((k) => <span key={k} data-line={i} className={`ly-word${fx.karaoke ? ' k' : ''}${fx.type ? ' tw' : ''}`} ref={(e) => { if (e) wordEls.current[k] = e; }}>{words[i][k].text}</span>)}</span>{' '}</span>)
            : l.text;
          const cls = `ly${on ? ' on' : ''}${synced && i < active ? ' past' : ''}`;
          return synced && onSeek
            ? <button key={i} className={cls} aria-current={on || undefined} onClick={() => { onSeek(l.t); freeUntil.current = 0; setFree(false); }}>{body}</button>
            : <p key={i} className={cls}>{body}</p>;
        })}
      </div>
      {free && <button className="ly-follow" onClick={() => { freeUntil.current = 0; setFree(false); }}><LocateFixed size={16} />{tr('follow')}</button>}
    </div>
  );
}
