import { useSyncExternalStore } from 'react';
import { inspectMp4 } from '../shared/mp4.ts';
import { parseName } from '../shared/names.ts';
import type { Details, UploadStart } from '../shared/types.ts';
import { api, ApiError, message } from './api.ts';

export interface Job {
  key: number; file: File; details: Details;
  state: 'checking' | 'blocked' | 'ready' | 'waiting' | 'uploading' | 'done' | 'failed';
  sent: number; note?: string;
}

const AT_ONCE = 3, TRIES = 5;
let jobs: Job[] = [], nextKey = 1, running = false;
const listeners = new Set<() => void>();
const set = (next: Job[]) => { jobs = next; listeners.forEach((l) => l()); };
const change = (key: number, over: Partial<Job>) => set(jobs.map((j) => j.key === key ? { ...j, ...over } : j));
const find = (key: number) => jobs.find((j) => j.key === key);

export const useUploads = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => jobs);
export const editUpload = (key: number, details: Details) => change(key, { details });
export const removeUpload = (key: number) => set(jobs.filter((j) => j.key !== key || j.state === 'uploading'));
export const clearDone = () => set(jobs.filter((j) => j.state !== 'done'));

export async function addFiles(files: Iterable<File>) {
  const added = [...files]
    .filter((f) => !jobs.some((j) => j.state !== 'done' && j.file.name === f.name && j.file.size === f.size))
    .map((file): Job => ({ key: nextKey++, file, details: parseName(file.name), state: 'checking', sent: 0 }));
  set([...jobs, ...added]);
  for (const j of added) {
    const check = /\.(mp4|m4v)$/i.test(j.file.name)
      ? await inspectMp4(j.file).catch(() => ({ ok: false as const, why: 'it couldn’t be read' }))
      : { ok: false as const, why: 'it isn’t an MP4' };
    change(j.key, check.ok ? { state: 'ready' } : { state: 'blocked', note: `Needs converting: ${check.why}.` });
  }
}

export function startUploads() {
  set(jobs.map((j) => j.state === 'ready' || j.state === 'failed' ? { ...j, state: 'waiting', note: undefined } : j));
  void run();
}

const warn = (e: BeforeUnloadEvent) => e.preventDefault();
async function run() {
  if (running) return;
  running = true;
  addEventListener('beforeunload', warn);
  for (let j; (j = jobs.find((x) => x.state === 'waiting'));) {
    change(j.key, { state: 'uploading' });
    try { await send(j); change(j.key, { state: 'done', sent: j.file.size }); window.dispatchEvent(new Event('library-changed')); }
    catch (e) { change(j.key, { state: 'failed', note: `${message(e)} Try again to carry on from here.` }); }
  }
  removeEventListener('beforeunload', warn);
  running = false;
}

async function keepTrying<T>(work: () => Promise<T>): Promise<T> {
  for (let n = 1; ; n++) {
    try { return await work(); } catch (e) {
      // Trying again won't help when the server has refused.
      const refused = e instanceof ApiError && e.status >= 400 && e.status < 500;
      if (refused || n === TRIES) throw e;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** (n - 1)));
    }
  }
}

async function send({ key, file, details }: Job) {
  const { id, partSize, done } = await keepTrying(() => api<UploadStart>('POST', '/uploads', { ...details, filename: file.name, size: file.size }));
  const sizeOf = (n: number) => Math.min(partSize, file.size - (n - 1) * partSize);
  change(key, { sent: done.reduce((t, n) => t + sizeOf(n), 0) });
  const todo = Array.from({ length: Math.ceil(file.size / partSize) }, (_, i) => i + 1).filter((n) => !done.includes(n));
  let stop = false;
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let n; !stop && (n = todo.shift());) {
      const part = n, blob = file.slice((part - 1) * partSize, (part - 1) * partSize + sizeOf(part));
      try { await keepTrying(() => api('PUT', `/uploads/${id}/parts/${part}`, blob)); } catch (e) { stop = true; throw e; }
      change(key, { sent: (find(key)?.sent ?? 0) + sizeOf(part) });
    }
  }));
  await keepTrying(() => api('POST', `/uploads/${id}/complete`));
  // A missing picture is fine; the title is shown instead.
  const picture = await grabFrame(file).catch(() => null);
  if (picture) await api('PUT', `/items/${id}/picture`, picture).catch(() => undefined);
}

/** A still from a little way in, so it isn't a black first frame. */
function grabFrame(file: File): Promise<Blob | null> {
  const video = document.createElement('video'), url = URL.createObjectURL(file);
  return new Promise<Blob | null>((ok) => {
    const timer = setTimeout(() => ok(null), 15_000);
    const finish = (b: Blob | null) => { clearTimeout(timer); ok(b); };
    video.muted = true; video.playsInline = true; video.preload = 'auto';
    video.onerror = () => finish(null);
    video.onloadedmetadata = () => { video.currentTime = Math.min(video.duration * 0.1, 300); };
    video.onseeked = () => {
      const c = document.createElement('canvas');
      c.width = 640; c.height = Math.round(640 * video.videoHeight / video.videoWidth) || 360;
      c.getContext('2d')!.drawImage(video, 0, 0, c.width, c.height);
      c.toBlob(finish, 'image/jpeg', 0.8);
    };
    video.src = url;
  }).finally(() => { video.removeAttribute('src'); URL.revokeObjectURL(url); });
}
