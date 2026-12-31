import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { engine } from '../audio/engine';
import { usePlayer } from '../audio/player';
import { useSettings } from '../app/settings';
import { useVisible } from '../app/motion';
import { db } from '../library/db';
import { useLibrary } from '../library/store';
import type { Track } from '../library/types';
import { artPalette } from '../theme/color';
import { useTheme } from '../theme/store';
import type { Background } from '../theme/schema';
import { EFFECTS } from './effects';

/** Counts frames drawn by background canvases. It stays still when animations are off, which the tests rely on. */
export const drawn = { frames: 0 };
(window as unknown as { gatefoldFrames: typeof drawn }).gatefoldFrames = drawn;

export function useArtColors(art?: string): string[] | null {
  const [c, set] = useState<{ art: string; colors: string[] } | null>(null);
  useEffect(() => { let live = true; if (art) artPalette(art).then((colors) => live && set({ art, colors })); return () => { live = false; }; }, [art]);
  return art && c ? c.colors : null;
}
function useMedia(id: string) {
  const [url, set] = useState('');
  useEffect(() => {
    let u = '', live = true;
    if (id) db.get<Blob>('media', id).then((b) => { if (b && live) set((u = URL.createObjectURL(b))); }).catch(() => {});
    return () => { live = false; set(''); if (u) URL.revokeObjectURL(u); };
  }, [id]);
  return url;
}

export function EffectCanvas({ bg, colors, running }: { bg: Background; colors: string[]; running: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { performance: perf, renderScale, hardware } = useSettings();
  const clock = useRef(12);
  const effect = EFFECTS[bg.effect as keyof typeof EFFECTS];
  const look = useRef({ bg, colors }); look.current = { bg, colors };
  const redraw = useRef<() => void>(() => {});
  useEffect(() => { redraw.current(); });
  useEffect(() => {
    const c = ref.current!, g = c.getContext('2d', { willReadFrequently: !hardware })!;
    const softness = effect === EFFECTS.aurora ? 1 : 1 / (1 + bg.effectBlur / 12);
    const scale = effect.scale * softness * (renderScale / 100) * (perf === 'smooth' ? Math.min(2, devicePixelRatio) ** (effect.scale < 0.5 ? 0 : 1) : perf === 'saver' ? 0.6 : 1);
    const paint = () => {
      const { bg: b, colors: cs } = look.current, w = c.width / scale, h = c.height / scale;
      g.setTransform(scale, 0, 0, scale, 0, 0); g.clearRect(0, 0, w, h);
      const live = running && usePlayer.getState().playing;
      effect.draw({ g, w, h, t: clock.current, colors: cs, amount: (b.intensity / 100) * (perf === 'saver' ? 0.6 : 1), angle: (b.direction * Math.PI) / 180, level: b.reactive && live ? engine.level() : 0, bins: live ? engine.spectrum() : null });
      drawn.frames++;
    };
    const size = () => { c.width = Math.max(1, Math.round(c.clientWidth * scale)); c.height = Math.max(1, Math.round(c.clientHeight * scale)); paint(); };
    const ro = new ResizeObserver(size); ro.observe(c); size();
    if (!running) { redraw.current = paint; return () => { ro.disconnect(); redraw.current = () => {}; }; }
    const gap = 1000 / { smooth: 240, balanced: 60, saver: 24 }[perf] - 2;
    let raf = 0, last = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < gap) return;
      clock.current += (Math.min(100, now - (last || now)) / 1000) * (look.current.bg.speed / 40);
      last = now; paint();
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [effect, running, perf, renderScale, hardware, bg.effectBlur]);
  return <canvas ref={ref} className="bg-canvas" style={{ opacity: bg.effectOpacity / 100, filter: bg.effectBlur ? `blur(${bg.effectBlur}px)` : undefined }} />;
}

interface Look { art?: string; video: string; colors: string[] }
function Layer({ bg, look, running }: { bg: Background; look: Look; running: boolean }) {
  const { art, video, colors: [a, b, c] } = look;
  const picture = bg.base === 'image' ? bg.image : bg.base === 'artwork' || bg.base === 'artist' ? art : '';
  const secs = 90 / (bg.speed / 40), rad = (bg.direction * Math.PI) / 180, far = 2 + bg.intensity * 0.1;
  const move = { '--dx': `${Math.cos(rad) * far}%`, '--dy': `${Math.sin(rad) * far}%`, '--secs': `${secs}s` } as CSSProperties;
  const moving = running && (bg.effect === 'drift' || bg.effect === 'flow') ? ' moving' : '';
  const edge = bg.blur ? -bg.blur * 2 : 0;
  const vref = useRef<HTMLVideoElement>(null);
  useEffect(() => { const v = vref.current; if (v) { if (running) void v.play().catch(() => {}); else v.pause(); } }, [running, video]);
  const gradient = `linear-gradient(${bg.angle}deg, ${a}, ${b} 50%, ${c})`;
  return <>
    <div className="bg-fill" style={{ opacity: bg.opacity / 100, filter: bg.blur && (picture || video) ? `blur(${bg.blur}px)` : undefined, inset: edge }}>
      {video && bg.base === 'video' ? <video ref={vref} src={video} muted loop playsInline />
        : picture ? <div className={'bg-pic' + moving} style={{ ...move, backgroundImage: `url("${picture}")` }} />
        : bg.base === 'solid' || bg.base === 'theme' ? <div className="bg-fill" style={{ background: bg.base === 'theme' ? 'var(--bg)' : a }} />
        : <div className={'bg-grad' + moving} style={{ ...move, background: gradient }} />}
      {picture && bg.effect === 'flow' && <div className={'bg-grad veil' + moving} style={{ ...move, background: gradient }} />}
    </div>
    {bg.effect in EFFECTS && <EffectCanvas bg={bg} colors={bg.base === 'solid' || bg.base === 'theme' ? [b, c, a] : [b, c, b]} running={running} />}
    <div className="bg-fill" style={{ background: bg.overlay, opacity: bg.overlayOpacity / 100 }} />
  </>;
}

/** Draws a background. When animation is off or the backdrop is covered, it holds a still frame and does no work. */
export function Backdrop({ bg, track, covered = false, screen = '', motionOn }: { bg: Background; track?: Track; covered?: boolean; screen?: string; motionOn?: boolean }) {
  const awake = useVisible();
  const themeOn = useTheme((s) => (s.trying ?? s).theme.motion.enabled), on = motionOn ?? themeOn;
  const photo = useLibrary((s) => (track ? s.artistPhotos[track.artist] : undefined));
  // Spotify's covers can't be blurred or animated, so its songs lend a background their colours instead.
  const cover = track?.source === 'spotify' || track?.source === 'youtube' ? undefined : track?.art, art = bg.base === 'artist' ? (photo ?? cover) : cover;
  const synced = useArtColors(bg.syncArt ? track?.art : undefined);
  const video = useMedia(bg.base === 'video' ? bg.video : '');
  const running = bg.animate && on && awake && !covered;
  const look: Look = { art, video, colors: synced ? [synced[0], synced[1], synced[2]] : [bg.c1, bg.c2, bg.c3] };
  // Only a change of song, screen or type fades. Studio sliders update in place.
  const usesArt = bg.base === 'artwork' || bg.base === 'artist';
  const key = `${screen}|${bg.base}|${usesArt ? art : ''}|${synced ? synced.join() : ''}`;
  const [stack, setStack] = useState([{ key, bg, look }]);
  const top = stack[stack.length - 1];
  if (top.key !== key) setStack([top, { key, bg, look }]);
  useEffect(() => { if (stack.length > 1) { const t = setTimeout(() => setStack((s) => s.slice(-1)), bg.transition + 80); return () => clearTimeout(t); } }, [stack, bg.transition]);
  return (
    <div className="backdrop" aria-hidden="true" data-running={running}>
      {stack.map((l, i) => {
        const last = i === stack.length - 1;
        return <div key={l.key} className={'bg-layer' + (stack.length > 1 && last ? ' enter' : '')} style={{ animationDuration: `${bg.transition}ms` }}><Layer bg={last ? bg : l.bg} look={last ? look : l.look} running={running && last} /></div>;
      })}
    </div>
  );
}
