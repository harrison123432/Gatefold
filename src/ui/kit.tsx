import { useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X, type LucideIcon } from 'lucide-react';
import { closeDialog } from '../app/ui';

type Btn = ButtonHTMLAttributes<HTMLButtonElement>;
export function IconButton({ icon: I, label, size = 20, on, className = '', ...p }: Btn & { icon: LucideIcon; label: string; size?: number; on?: boolean }) {
  return <button type="button" className={`ib ${on ? 'on ' : ''}${className}`} aria-label={label} title={label} aria-pressed={on} {...p}><I size={size} /></button>;
}
export function Button({ kind = 'primary', icon: I, children, className = '', ...p }: Btn & { kind?: 'primary' | 'quiet' | 'danger'; icon?: LucideIcon }) {
  return <button type="button" className={`btn ${kind} ${className}`} {...p}>{I && <I size={18} />}{children}</button>;
}
export function Slider({ label, value, min, max, step = 1, onChange, text, className = '' }: { label: string; value: number; min: number; max: number; step?: number; onChange(v: number): void; text?: string; className?: string }) {
  return <input type="range" className={`range ${className}`} aria-label={label} aria-valuetext={text} min={min} max={max} step={step} value={value}
    style={{ '--f': `${((value - min) / (max - min || 1)) * 100}%` } as CSSProperties} onChange={(e) => onChange(+e.target.value)} />;
}
export function Toggle({ label, value, onChange, hint }: { label: string; value: boolean; onChange(v: boolean): void; hint?: string }) {
  return <label className="field row"><span>{label}{hint && <small>{hint}</small>}</span><input type="checkbox" role="switch" className="switch" checked={value} onChange={(e) => onChange(e.target.checked)} /></label>;
}
export function Choice<T extends string>({ label, value, options, onChange, hint, hideLabel }: { label: string; value: T; options: readonly { value: T; name: string }[]; onChange(v: T): void; hint?: string; hideLabel?: boolean }) {
  const id = useId();
  if (options.length > 4 || options.reduce((n, o) => n + o.name.length, 0) > 34)
    return <label className="field row"><span>{label}{hint && <small>{hint}</small>}</span><select value={value} onChange={(e) => onChange(e.target.value as T)}>{options.map((o) => <option key={o.value} value={o.value}>{o.name}</option>)}</select></label>;
  return (
    <div className="field row" role="radiogroup" aria-labelledby={id}>
      <span id={id} className={hideLabel ? 'sr' : ''}>{label}{hint && <small>{hint}</small>}</span>
      <div className="seg">{options.map((o) => <label key={o.value}><input type="radio" name={id} checked={o.value === value} onChange={() => onChange(o.value)} /><span>{o.name}</span></label>)}</div>
    </div>
  );
}
export function Dialog({ title, children, wide, onClose = closeDialog }: { title: string; children: ReactNode; wide?: boolean; onClose?(): void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={ref} className={`dialog${wide ? ' wide' : ''}`} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onMouseDown={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="dialog-in"><header><h2>{title}</h2><IconButton icon={X} label="Close" onClick={onClose} /></header>{children}</div>
    </dialog>
  );
}
/** Asks for one line of text, in place of the browser's own prompt. */
export function AskText({ title, label, initial = '', action, onDone, extra }: { title: string; label: string; initial?: string; action: string; onDone(v: string): void; extra?: ReactNode }) {
  const [v, set] = useState(initial);
  return <Dialog title={title}><form onSubmit={(e) => { e.preventDefault(); if (v.trim()) { closeDialog(); onDone(v.trim()); } }}>
    <label className="field"><span>{label}</span><input autoFocus maxLength={60} value={v} onChange={(e) => set(e.target.value)} onFocus={(e) => e.target.select()} /></label>{extra}
    <footer><Button kind="quiet" onClick={closeDialog}>Cancel</Button><Button type="submit" disabled={!v.trim()}>{action}</Button></footer></form></Dialog>;
}
export function Confirm({ title, children, action, onDone }: { title: string; children: ReactNode; action: string; onDone(): void }) {
  return <Dialog title={title}><p>{children}</p><footer><Button kind="quiet" onClick={closeDialog}>Cancel</Button><Button kind="danger" onClick={() => { closeDialog(); onDone(); }}>{action}</Button></footer></Dialog>;
}

export type MenuItem = { label: string; icon?: LucideIcon; run(): void; danger?: boolean; disabled?: boolean } | 'line';
export function Menu({ icon, label, items, children, className }: { icon?: LucideIcon; label: string; items: () => MenuItem[]; children?: ReactNode; className?: string }) {
  const [at, set] = useState<DOMRect | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const open = (e: { stopPropagation(): void }) => { e.stopPropagation(); set(at ? null : btn.current!.getBoundingClientRect()); };
  const close = (focus = true) => { set(null); if (focus) btn.current?.focus(); };
  return <>
    {icon ? <IconButton icon={icon} label={label} className={className} onClick={open} aria-haspopup="menu" aria-expanded={!!at} {...{ ref: btn }} /> : <button type="button" ref={btn} className={className} onClick={open} aria-haspopup="menu" aria-expanded={!!at}>{children}</button>}
    {at && <Popup at={at} items={items()} close={close} label={label} />}
  </>;
}
function Popup({ at, items, close, label }: { at: DOMRect; items: MenuItem[]; close(f?: boolean): void; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, set] = useState<CSSProperties>({ left: 0, top: 0, visibility: 'hidden' });
  useLayoutEffect(() => {
    const { offsetWidth: w, offsetHeight: h } = ref.current!;
    // Stays inside the app's own part of the window, so it never covers a video.
    const room = document.querySelector('.stage') ? document.querySelector('.shell')?.getBoundingClientRect() : null, right = room?.right ?? innerWidth, top = room?.top ?? 0;
    set({ left: Math.max(8, Math.min(at.right - w, right - w - 8)), maxHeight: room ? room.height - 24 : undefined, top: Math.max(top + 8, at.bottom + h + 8 > innerHeight ? at.top - h - 6 : at.bottom + 6) });
  }, [at]);
  useEffect(() => {
    if (pos.visibility) return;
    ref.current?.querySelector<HTMLElement>('button:not(:disabled)')?.focus();
    const out = (e: Event) => { if (!ref.current?.contains(e.target as Node)) close(false); };
    const t = setTimeout(() => { addEventListener('pointerdown', out); addEventListener('scroll', out, true); });
    return () => { clearTimeout(t); removeEventListener('pointerdown', out); removeEventListener('scroll', out, true); };
  }, [pos.visibility]);
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); return; }
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!step) return;
    e.preventDefault(); const l = [...ref.current!.querySelectorAll<HTMLElement>('button:not(:disabled)')];
    l[(l.indexOf(document.activeElement as HTMLElement) + step + l.length) % l.length]?.focus();
  };
  // Inside an open dialog the menu has to join it, or it would sit underneath.
  const host = document.querySelector('dialog[open]') ?? document.querySelector('.app') ?? document.body;
  return createPortal(<div ref={ref} className="menu" role="menu" aria-label={label} style={pos} onKeyDown={key} onClick={(e) => e.stopPropagation()}>
    {items.map((m, i) => m === 'line' ? <hr key={i} /> : <button key={i} role="menuitem" disabled={m.disabled} className={m.danger ? 'danger' : ''} onClick={() => { close(); m.run(); }}>{m.icon && <m.icon size={17} />}<span>{m.label}</span></button>)}
  </div>, host);
}
export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return <div className="empty"><h2>{title}</h2>{children && <p>{children}</p>}{action}</div>;
}
/** Opens the system file chooser. */
export function pickFiles(accept: string, multiple: boolean, done: (f: File[]) => void) {
  const i = document.createElement('input');
  i.type = 'file'; i.accept = accept; i.multiple = multiple; i.style.display = 'none';
  i.onchange = () => { done([...(i.files ?? [])]); i.remove(); };
  i.oncancel = () => i.remove();
  document.body.append(i); i.click();
}
export const clock = (s: number) => { if (!Number.isFinite(s) || s < 0) s = 0; const m = Math.floor(s / 60), h = Math.floor(m / 60); return (h ? `${h}:${String(m % 60).padStart(2, '0')}` : m) + ':' + String(Math.floor(s % 60)).padStart(2, '0'); };
export const bytes = (n: number) => (n > 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);
