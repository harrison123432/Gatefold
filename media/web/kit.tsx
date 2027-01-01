import { useState, type ReactNode } from 'react';
import { isFinished } from '../shared/watching.ts';
import type { Details, Item } from '../shared/types.ts';

export const go = (to: string) => { location.hash = to; };
export const showLink = (title: string) => `#/show/${encodeURIComponent(title)}`;
export const gb = (n: number) => n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(n / 1e6))} MB`;
export const clock = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, sec = String(Math.floor(s) % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
};
export const number = (i: Details) => `Season ${i.season}, episode ${i.episode}`;
export const started = (i: Item) => !!i.progress && i.progress.position > 0 && !isFinished(i.progress.position, i.progress.duration);
export const finished = (i: Item) => !!i.progress && isFinished(i.progress.position, i.progress.duration);

export function Picture({ item }: { item: Item }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className="picture">
      {item.hasPicture && !broken
        ? <img src={`/api/items/${item.id}/picture`} alt="" loading="lazy" onError={() => setBroken(true)} />
        : <span className="blank" aria-hidden="true">{item.title}</span>}
      {started(item) && <progress max={item.progress!.duration} value={item.progress!.position} aria-label="How far in you are" />}
    </span>
  );
}

export function Card({ item, href, name, detail, onRemove }: { item: Item; href: string; name: string; detail: string; onRemove?: () => void }) {
  return (
    <li className="card">
      <a href={href}><Picture item={item} /><strong>{name}</strong><small>{detail}</small></a>
      {onRemove && <button className="remove" onClick={onRemove} aria-label={`Remove ${name} from Continue watching`} title="Remove">✕</button>}
    </li>
  );
}

export function DetailsFields({ value, onChange }: { value: Details; onChange: (d: Details) => void }) {
  const count = (k: 'season' | 'episode', label: string) => (
    <label className="short">{label}
      <input type="number" min={0} max={9999} required value={value[k] ?? ''} onChange={(e) => onChange({ ...value, [k]: e.target.value === '' ? null : Math.trunc(Number(e.target.value)) })} />
    </label>
  );
  return (
    <div className="fields">
      <label className="short">Type
        <select value={value.kind} onChange={(e) => onChange(e.target.value === 'movie' ? { ...value, kind: 'movie', season: null, episode: null } : { ...value, kind: 'episode', season: 1, episode: 1 })}>
          <option value="movie">Film</option><option value="episode">TV episode</option>
        </select>
      </label>
      <label className="grow">{value.kind === 'movie' ? 'Title' : 'Show'}
        <input required maxLength={200} value={value.title} onChange={(e) => onChange({ ...value, title: e.target.value })} />
      </label>
      {value.kind === 'episode' && <>{count('season', 'Season')}{count('episode', 'Episode')}</>}
    </div>
  );
}

export const Problem = ({ children }: { children: ReactNode }) => children ? <p className="problem" role="alert">{children}</p> : null;
