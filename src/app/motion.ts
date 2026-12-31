import { useEffect, useState, useSyncExternalStore } from 'react';
import { useSettings } from './settings';

const query = matchMedia('(prefers-reduced-motion: reduce)');
const useSystem = () => useSyncExternalStore((f) => { query.addEventListener('change', f); return () => query.removeEventListener('change', f); }, () => query.matches);
/** The global reduced-motion choice. It belongs to the listener, so an imported profile can never change it. */
export function useReduced() { const s = useSettings((x) => x.reducedMotion), sys = useSystem(); return s === 'on' || (s === 'system' && sys); }

/** False while animations should rest: reduced motion, a hidden tab, or an unfocused window if chosen. */
export function useVisible() {
  const reduced = useReduced(), pause = useSettings((s) => s.pauseUnfocused);
  const [awake, set] = useState(true);
  useEffect(() => {
    const f = () => set(!document.hidden && (!pause || document.hasFocus()));
    f();
    document.addEventListener('visibilitychange', f); addEventListener('focus', f); addEventListener('blur', f);
    return () => { document.removeEventListener('visibilitychange', f); removeEventListener('focus', f); removeEventListener('blur', f); };
  }, [pause]);
  return awake && !reduced;
}
