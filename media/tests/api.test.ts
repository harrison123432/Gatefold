import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Library, UploadStart } from '../shared/types.ts';
import { startServer } from './server.ts';

const PART = 16 * 1024 * 1024;
let server: Awaited<ReturnType<typeof startServer>>;
beforeAll(async () => { server = await startServer(['--var', 'MAX_STORAGE_GB:0.1']); }, 60_000);
afterAll(() => server?.stop());

class Person {
  cookie = '';
  async send(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const raw = body instanceof Uint8Array;
    const r = await fetch(`${server.url}/api${path}`, {
      method, headers: { cookie: this.cookie, ...(raw || body === undefined ? {} : { 'content-type': 'application/json' }), ...headers },
      body: body === undefined ? undefined : raw ? body as Uint8Array<ArrayBuffer> : JSON.stringify(body),
    });
    const set = r.headers.get('set-cookie');
    if (set) this.cookie = set.split(';')[0]!;
    return r;
  }
  signup(name: string) { return this.send('POST', '/auth/signup', { name, password: 'long enough', invite: 'let-me-in' }); }
  async library() { return await (await this.send('GET', '/library')).json() as Library; }
  async start(over: object = {}) { return this.send('POST', '/uploads', { kind: 'movie', title: 'Film', filename: 'film.mp4', size: 10, ...over }); }
  async add(bytes: Uint8Array, over: object = {}) {
    const { id } = await (await this.start({ size: bytes.length, ...over })).json() as UploadStart;
    for (let n = 1; (n - 1) * PART < bytes.length; n++) expect((await this.send('PUT', `/uploads/${id}/parts/${n}`, bytes.slice((n - 1) * PART, n * PART))).status).toBe(200);
    expect((await this.send('POST', `/uploads/${id}/complete`)).status).toBe(200);
    return id;
  }
}
const owner = new Person(), friend = new Person(), stranger = new Person();
const bytes = (n: number) => Uint8Array.from({ length: n }, (_, i) => (i * 31 + (i >> 12)) & 255);

describe('profiles', () => {
  it('needs the invite code and a decent password', async () => {
    expect((await stranger.send('POST', '/auth/signup', { name: 'x', password: 'long enough', invite: 'guess' })).status).toBe(403);
    expect((await stranger.send('POST', '/auth/signup', { name: 'x', password: 'short', invite: 'let-me-in' })).status).toBe(400);
    expect((await owner.signup('Owner')).status).toBe(200);
    expect((await friend.signup('Friend')).status).toBe(200);
    expect((await new Person().signup('owner')).status).toBe(409);
  });
  it('logs in on another device and out again', async () => {
    const tv = new Person();
    expect((await tv.send('POST', '/auth/login', { name: 'owner', password: 'wrong password' })).status).toBe(401);
    const r = await tv.send('POST', '/auth/login', { name: 'owner', password: 'long enough' });
    expect(r.status).toBe(200);
    expect(r.headers.get('set-cookie')).toMatch(/HttpOnly/i);
    const kept = tv.cookie;
    await tv.send('POST', '/auth/logout');
    tv.cookie = kept;
    expect((await tv.send('GET', '/library')).status).toBe(401);
    expect((await owner.send('GET', '/library')).status).toBe(200);
  });
  it('slows down guessing', async () => {
    const codes = [];
    for (let i = 0; i < 11; i++) codes.push((await new Person().send('POST', '/auth/login', { name: 'target', password: `guess ${i}` })).status);
    expect(codes).toEqual([...Array(10).fill(401), 429]);
  });
  it('refuses changes sent from other sites', async () => {
    expect((await owner.send('POST', '/uploads', {}, { origin: 'https://evil.example' })).status).toBe(403);
  });
});

describe('uploading and playing', () => {
  const file = bytes(PART + 5000);
  let id = '';
  it('carries on with an interrupted upload', async () => {
    const first = await (await owner.start({ size: file.length })).json() as UploadStart;
    expect(first).toMatchObject({ partSize: PART, done: [] });
    expect((await owner.send('PUT', `/uploads/${first.id}/parts/1`, file.slice(0, 100))).status).toBe(400);
    expect((await owner.send('PUT', `/uploads/${first.id}/parts/1`, file.slice(0, PART))).status).toBe(200);
    expect((await owner.send('POST', `/uploads/${first.id}/complete`)).status).toBe(409);
    expect((await owner.library()).items).toEqual([]);
    expect((await friend.send('PUT', `/uploads/${first.id}/parts/2`, file.slice(PART))).status).toBe(404);
    const again = await (await owner.start({ size: file.length, title: 'Better title' })).json() as UploadStart;
    expect(again).toMatchObject({ id: first.id, done: [1] });
    expect((await owner.send('PUT', `/uploads/${first.id}/parts/2`, file.slice(PART))).status).toBe(200);
    for (let i = 0; i < 2; i++) expect((await owner.send('POST', `/uploads/${first.id}/complete`)).status).toBe(200);
    id = first.id;
    expect((await owner.library()).items).toMatchObject([{ id, title: 'Better title', size: file.length, mine: true }]);
  });
  it('turns away other formats, bad details and a full library', async () => {
    expect((await owner.start({ filename: 'film.mkv' })).status).toBe(415);
    expect((await owner.start({ kind: 'episode', season: 1 })).status).toBe(400);
    expect((await owner.start({ size: 90e6, filename: 'big.mp4' })).status).toBe(507);
  });
  it('plays only for people who are logged in', async () => {
    for (const p of [`/items/${id}/video`, `/items/${id}/picture`, '/library']) expect((await stranger.send('GET', p)).status).toBe(401);
  });
  it('sends the whole file, and exact pieces for seeking', async () => {
    const all = await friend.send('GET', `/items/${id}/video`);
    expect(all.status).toBe(200);
    expect(Buffer.compare(Buffer.from(await all.arrayBuffer()), Buffer.from(file))).toBe(0);
    const piece = await friend.send('GET', `/items/${id}/video`, undefined, { range: `bytes=${PART - 2}-${PART + 2}` });
    expect([piece.status, piece.headers.get('content-range')]).toEqual([206, `bytes ${PART - 2}-${PART + 2}/${file.length}`]);
    expect([...new Uint8Array(await piece.arrayBuffer())]).toEqual([...file.slice(PART - 2, PART + 3)]);
    expect((await friend.send('GET', `/items/${id}/video`, undefined, { range: `bytes=${file.length}-` })).status).toBe(416);
    expect((await friend.send('HEAD', `/items/${id}/video`)).headers.get('accept-ranges')).toBe('bytes');
  });
  it('keeps a separate place for each profile', async () => {
    expect((await owner.send('PUT', `/items/${id}/progress`, { position: 42.5, duration: 100 })).status).toBe(200);
    expect((await owner.send('PUT', `/items/${id}/progress`, { position: 'x', duration: 100 })).status).toBe(400);
    expect((await owner.send('PUT', '/items/nope/progress', { position: 1, duration: 100 })).status).toBe(404);
    expect((await owner.library()).items[0]!.progress).toMatchObject({ position: 42.5, duration: 100 });
    expect((await friend.library()).items[0]!.progress).toBeNull();
    await owner.send('DELETE', `/items/${id}/progress`);
    expect((await owner.library()).items[0]!.progress).toBeNull();
  });
  it('lets the uploader and the owner change things, nobody else', async () => {
    expect((await friend.send('DELETE', `/items/${id}`)).status).toBe(403);
    expect((await friend.send('PATCH', `/items/${id}`, { kind: 'movie', title: 'Mine' })).status).toBe(403);
    const theirs = await friend.add(bytes(50), { title: 'Theirs', filename: 'theirs.mp4' });
    expect((await owner.send('PATCH', `/items/${theirs}`, { kind: 'episode', title: 'Show', season: 1, episode: 2 })).status).toBe(200);
    expect((await owner.send('PUT', `/items/${theirs}/picture`, new TextEncoder().encode('<script>'))).status).toBe(415);
    expect((await owner.send('PUT', `/items/${theirs}/picture`, Uint8Array.from([0xff, 0xd8, 0xff, 0]))).status).toBe(200);
    expect((await friend.library()).items.find((i) => i.id === theirs)).toMatchObject({ kind: 'episode', title: 'Show', season: 1, episode: 2, hasPicture: true });
    expect((await friend.send('DELETE', `/items/${theirs}`)).status).toBe(200);
    expect((await friend.send('GET', `/items/${theirs}/video`)).status).toBe(404);
    expect((await owner.library()).items).toHaveLength(1);
  });
});
