import { useState } from 'react';
import type { Details, Item } from '../shared/types.ts';
import { continueWatching, episodesOf } from '../shared/watching.ts';
import { api, message } from './api.ts';
import { clock, DetailsFields, finished, gb, go, number, Picture, Problem, started } from './kit.tsx';

function Manage({ item, refresh }: { item: Item; refresh: () => void }) {
  const [draft, setDraft] = useState<Details | null>(null), [sure, setSure] = useState(false), [problem, setProblem] = useState('');
  if (!item.mine) return null;
  const act = (work: Promise<unknown>) => work.then(() => { setDraft(null); refresh(); }, (e) => setProblem(message(e)));
  return (
    <div className="manage">
      {draft ? (
        <form onSubmit={(e) => { e.preventDefault(); void act(api('PATCH', `/items/${item.id}`, draft)); }}>
          <DetailsFields value={draft} onChange={setDraft} />
          <button className="main">Save</button><button type="button" onClick={() => setDraft(null)}>Cancel</button>
        </form>
      ) : sure ? (
        <p>Delete this video for everyone? <button className="danger" onClick={() => void act(api('DELETE', `/items/${item.id}`))}>Delete</button><button onClick={() => setSure(false)}>Keep it</button></p>
      ) : (
        <><button className="plain" onClick={() => setDraft({ kind: item.kind, title: item.title, season: item.season, episode: item.episode })}>Edit</button><button className="plain" onClick={() => setSure(true)}>Delete</button></>
      )}
      <Problem>{problem}</Problem>
    </div>
  );
}

async function startAgain(item: Item) { await api('DELETE', `/items/${item.id}/progress`).catch(() => undefined); go(`/watch/${item.id}`); }

export function Film({ item, refresh }: { item: Item; refresh: () => void }) {
  return (
    <section className="title">
      <Picture item={item} />
      <div>
        <h1>{item.title}</h1>
        <p>{started(item) ? `${clock(item.progress!.position)} of ${clock(item.progress!.duration)}` : finished(item) ? 'Watched' : 'Not watched'} · {gb(item.size)}</p>
        <p className="actions">
          <a className="button main" href={`#/watch/${item.id}`}>{started(item) ? 'Resume' : 'Play'}</a>
          {started(item) && <button onClick={() => void startAgain(item)}>Start again</button>}
        </p>
        <Manage key={item.id} item={item} refresh={refresh} />
      </div>
    </section>
  );
}

export function Show({ title, items, refresh }: { title: string; items: Item[]; refresh: () => void }) {
  const eps = episodesOf(items, title), now = continueWatching(eps)[0] ?? eps[0]!;
  const seasons = [...new Set(eps.map((e) => e.season))];
  return (
    <>
      <section className="title">
        <Picture item={{ ...now, progress: null }} />
        <div><h1>{eps[0]!.title}</h1><p>{number(now)}</p>
          <p className="actions"><a className="button main" href={`#/watch/${now.id}`}>{started(now) ? 'Resume' : 'Play'}</a></p></div>
      </section>
      {seasons.map((s) => (
        <section key={s}><h2>Season {s}</h2><ul className="episodes">
          {eps.filter((e) => e.season === s).map((e) => (
            <li key={e.id}>
              <a href={`#/watch/${e.id}`}><Picture item={e} /><span><strong>Episode {e.episode}</strong><small>{finished(e) ? 'Watched' : started(e) ? `${clock(e.progress!.duration - e.progress!.position)} left` : 'Not watched'}</small></span></a>
              <Manage item={e} refresh={refresh} />
            </li>
          ))}
        </ul></section>
      ))}
    </>
  );
}
