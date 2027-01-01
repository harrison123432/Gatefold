import type { Item } from '../shared/types.ts';
import { continueWatching, episodesOf, showKey } from '../shared/watching.ts';
import { api } from './api.ts';
import { Card, clock, finished, number, showLink, started } from './kit.tsx';

const left = (i: Item) => started(i) ? `${clock(i.progress!.duration - i.progress!.position)} left` : 'Up next';

export function Home({ items, refresh }: { items: Item[]; refresh: () => void }) {
  const going = continueWatching(items), films = items.filter((i) => i.kind === 'movie');
  const shows = [...new Map(items.filter((i) => i.kind === 'episode').map((i) => [showKey(i.title), i.title])).values()];
  async function remove(item: Item) {
    if (!confirm(`Take ${item.title} off Continue watching? This forgets ${item.kind === 'movie' ? 'your place' : 'your place and which episodes you’ve watched'}.`)) return;
    const group = item.kind === 'movie' ? [item] : episodesOf(items, item.title);
    await Promise.all(group.filter((i) => i.progress).map((i) => api('DELETE', `/items/${i.id}/progress`))).catch(() => undefined);
    refresh();
  }
  if (!items.length) return <section className="empty"><h1>Nothing here yet</h1><p>Add your first film or episode and it will show up on every device.</p><a className="button main" href="#/upload">Add videos</a></section>;
  return (
    <>
      {going.length > 0 && <section><h2>Continue watching</h2><ul className="row wide">
        {going.map((i) => <Card key={i.id} item={i} href={`#/watch/${i.id}`} name={i.title} detail={i.kind === 'movie' ? left(i) : `${number(i)} · ${left(i)}`} onRemove={() => void remove(i)} />)}
      </ul></section>}
      {films.length > 0 && <section><h2>Films</h2><ul className="grid">
        {films.map((i) => <Card key={i.id} item={i} href={`#/film/${i.id}`} name={i.title} detail={finished(i) ? 'Watched' : started(i) ? left(i) : 'Not watched'} />)}
      </ul></section>}
      {shows.length > 0 && <section><h2>TV shows</h2><ul className="grid">
        {shows.map((t) => { const eps = episodesOf(items, t); return <Card key={t} item={{ ...eps[0]!, progress: null }} href={showLink(t)} name={t} detail={`${eps.length} episode${eps.length === 1 ? '' : 's'}`} />; })}
      </ul></section>}
    </>
  );
}
