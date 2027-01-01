import type { Item } from './types.ts';

/** The last 5% is usually credits. */
export const isFinished = (position: number, duration: number) => duration > 0 && position / duration >= 0.95;

const done = (i: Item) => !!i.progress && isFinished(i.progress.position, i.progress.duration);
export const showKey = (title: string) => title.trim().toLowerCase();

export function episodesOf(items: Item[], title: string): Item[] {
  return items
    .filter((i) => i.kind === 'episode' && showKey(i.title) === showKey(title))
    .sort((a, b) => a.season! - b.season! || a.episode! - b.episode! || a.createdAt - b.createdAt);
}

export function nextEpisode(items: Item[], item: Item): Item | null {
  if (item.kind !== 'episode') return null;
  return episodesOf(items, item.title).find((e) => e.season! > item.season! || (e.season === item.season && e.episode! > item.episode!)) ?? null;
}

/** Most recent first: unfinished films, and for each show the episode to watch now. */
export function continueWatching(items: Item[]): Item[] {
  const latest = new Map<string, Item>();
  for (const i of items) {
    if (!i.progress) continue;
    const key = i.kind === 'movie' ? `m:${i.id}` : `s:${showKey(i.title)}`;
    const seen = latest.get(key);
    if (!seen || seen.progress!.updatedAt < i.progress.updatedAt) latest.set(key, i);
  }
  return [...latest.values()]
    .sort((a, b) => b.progress!.updatedAt - a.progress!.updatedAt)
    .map((i) => (done(i) ? nextEpisode(items, i) : i))
    .filter((i): i is Item => i !== null);
}
