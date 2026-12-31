import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { backgroundFields, getPath, sections, type Field, type SectionKey } from '../theme/schema';
import { alpha, fromHsv, toHex, toHsv, toRgb } from '../theme/color';
import { fontStack, loadFont } from '../theme/css';
import { useTheme } from '../theme/store';
import { Choice, Slider, Toggle } from '../ui/kit';

/** HEX, RGB and a visual picker in one place. Opens under its row so the live preview stays visible. */
export function ColorField({ label, value, onChange }: { label: string; value: string; onChange(v: string): void }) {
  const [open, setOpen] = useState(false), [text, setText] = useState(value), [hsv, setHsv] = useState(() => toHsv(value)), pad = useRef<HTMLDivElement>(null);
  // Hue is kept separately, because grey and black have none of their own.
  useEffect(() => { setText(value); setHsv((h) => (fromHsv(...h) === value ? h : toHsv(value))); }, [value]);
  const put = (h: number, s: number, v: number) => { setHsv([h, s, v]); onChange(fromHsv(h, s, v)); };
  const clamp = (n: number) => Math.max(0, Math.min(1, n));
  const drag = (e: PointerEvent) => { if (e.type === 'pointermove' && !e.buttons) return; pad.current!.setPointerCapture(e.pointerId); const r = pad.current!.getBoundingClientRect(); put(hsv[0], clamp((e.clientX - r.left) / r.width), clamp(1 - (e.clientY - r.top) / r.height)); };
  const rgb = toRgb(value);
  return <div className={`colour${open ? ' open' : ''}`}>
    <button type="button" className="colour-row" aria-expanded={open} onClick={() => setOpen(!open)}><span>{label}</span><code>{value}</code><i style={{ background: value }} /></button>
    {open && <div className="picker">
      <div ref={pad} className="pad" style={{ background: `linear-gradient(transparent, #000), linear-gradient(90deg, #fff, ${fromHsv(hsv[0], 1, 1)})` }} onPointerDown={drag} onPointerMove={drag} tabIndex={0} role="slider" aria-label={`${label} saturation and brightness`} aria-valuenow={Math.round(hsv[1] * 100)} aria-valuetext={`Saturation ${Math.round(hsv[1] * 100)}%, brightness ${Math.round(hsv[2] * 100)}%`}
        onKeyDown={(e) => { const d = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, 0.02], ArrowDown: [0, -0.02] }[e.key]; if (d) { e.preventDefault(); put(hsv[0], clamp(hsv[1] + d[0]), clamp(hsv[2] + d[1])); } }}><i style={{ left: `${hsv[1] * 100}%`, top: `${(1 - hsv[2]) * 100}%`, background: value }} /></div>
      <input type="range" className="hue" aria-label={`${label} hue`} min={0} max={359} value={Math.round(hsv[0])} onChange={(e) => put(+e.target.value, hsv[1], hsv[2])} />
      <label className="hex">HEX<input value={text} maxLength={7} spellCheck={false} onChange={(e) => { setText(e.target.value); const v = e.target.value.trim(), m = /^#?([0-9a-f]{6})$/i.exec(v); if (m) onChange('#' + m[1].toLowerCase()); }} onBlur={() => { const m = /^#?([0-9a-f]{3})$/i.exec(text.trim()); if (m) onChange('#' + [...m[1].toLowerCase()].map((c) => c + c).join('')); else setText(value); }} /></label>
      {(['Red', 'Green', 'Blue'] as const).map((n, i) => <label key={n} className="rgb"><span>{n}</span>
        <input type="range" min={0} max={255} value={rgb[i]} aria-label={`${label} ${n.toLowerCase()}`} style={{ background: `linear-gradient(90deg, ${toHex(rgb.map((v, k) => (k === i ? 0 : v)))}, ${toHex(rgb.map((v, k) => (k === i ? 255 : v)))})` }} onChange={(e) => onChange(toHex(rgb.map((v, k) => (k === i ? +e.target.value : v))))} />
        <input type="number" min={0} max={255} value={rgb[i]} aria-label={`${label} ${n.toLowerCase()} value`} onChange={(e) => onChange(toHex(rgb.map((v, k) => (k === i ? +e.target.value || 0 : v))))} /></label>)}
    </div>}
  </div>;
}
export function NumField({ label, value, min, max, step, unit, onChange }: { label: string; value: number; min: number; max: number; step: number; unit: string; onChange(v: number): void }) {
  return <div className="field num"><span>{label}</span><output>{value}{unit}</output><Slider label={label} value={value} min={min} max={max} step={step} text={`${value}${unit}`} onChange={onChange} /></div>;
}
function FontField({ label, value, options, onChange }: { label: string; value: string; options: readonly { value: string; name: string }[]; onChange(v: string): void }) {
  return <label className="field row"><span>{label}</span><select value={value} style={{ fontFamily: fontStack(value) }} onChange={(e) => { loadFont(e.target.value); onChange(e.target.value); }}>{options.map((o) => <option key={o.value} value={o.value}>{o.name}</option>)}</select></label>;
}

/** Draws the right control for any field in the theme schema and saves changes straight away. */
export function Control({ path, field }: { path: string; field: Field }) {
  const value = useTheme((s) => getPath(s.theme, path)), set = useTheme((s) => s.set), on = (v: unknown) => set(path, v);
  if (field.k === 'color') return <ColorField label={field.label} value={value as string} onChange={on} />;
  if (field.k === 'num') return <NumField {...field} value={value as number} onChange={on} />;
  if (field.k === 'bool') return <Toggle label={field.label} value={value as boolean} onChange={on} />;
  if (field.k === 'media') return null;
  const options = field.o.map((o, i) => ({ value: o, name: field.names[i] }));
  return field.o.includes('Onest') ? <FontField label={field.label} value={value as string} options={options} onChange={on} /> : <Choice label={field.label} value={value as string} options={options} onChange={on} />;
}
export function Controls({ section, only }: { section: SectionKey; only?: string[] }) {
  const spec = sections[section] as Record<string, Field>;
  return <>{(only ?? Object.keys(spec)).map((k) => <Control key={k} path={`${section}.${k}`} field={spec[k]} />)}</>;
}
export function BgControls({ screen, only }: { screen: string; only: (keyof typeof backgroundFields)[] }) {
  return <>{only.map((k) => <Control key={screen + k} path={`backgrounds.${screen}.${k}`} field={backgroundFields[k]} />)}</>;
}
export const swatch = (c: string): CSSProperties => ({ background: c, boxShadow: `0 0 0 1px ${alpha(c, 0.4)}` });
