import { Hono } from 'hono';
import type { Item, Kind, Library } from '../shared/types.ts';
import { readJson, type App, type Ctx } from './env.ts';
import { maxBytes, pictureKey, readDetails, videoKey } from './uploads.ts';

interface Row {
  id: string; kind: Kind; title: string; season: number | null; episode: number | null; size: number; has_picture: number;
  uploaded_by: number | null; created_at: number; position: number | null; duration: number | null; updated_at: number | null;
}

/** The owner is whoever made the first profile. */
const isOwner = async (c: Ctx) => (await c.env.DB.prepare('SELECT MIN(id) AS id FROM profiles').first<{ id: number }>())!.id === c.var.me.id;

async function changeable(c: Ctx): Promise<Response | null> {
  const row = await c.env.DB.prepare('SELECT uploaded_by FROM items WHERE id = ? AND ready = 1').bind(c.req.param('id')).first<{ uploaded_by: number | null }>();
  if (!row) return c.json({ error: 'That video isn’t in the library.' }, 404);
  if (row.uploaded_by !== c.var.me.id && !await isOwner(c)) return c.json({ error: 'Only the person who uploaded this, or the owner, can change it.' }, 403);
  return null;
}

/** One `bytes=` range. null: send everything. 'bad': can't be satisfied. */
export function parseRange(header: string | undefined, size: number): { start: number; end: number } | null | 'bad' {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header?.trim() ?? '');
  if (!m || (!m[1] && !m[2])) return null;
  if (!m[1]) { const n = Number(m[2]); return n ? { start: Math.max(0, size - n), end: size - 1 } : 'bad'; }
  const start = Number(m[1]), end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (m[2] && Number(m[2]) < start) return null;
  return start >= size ? 'bad' : { start, end };
}

export const library = new Hono<App>().get('/', async (c) => {
  const [rows, used] = await c.env.DB.batch([
    c.env.DB.prepare(`SELECT i.*, p.position, p.duration, p.updated_at FROM items i
      LEFT JOIN progress p ON p.item_id = i.id AND p.profile_id = ? WHERE i.ready = 1 ORDER BY i.created_at DESC`).bind(c.var.me.id),
    c.env.DB.prepare('SELECT COALESCE(SUM(size), 0) AS n FROM items'),
  ]);
  const owner = await isOwner(c);
  const items = (rows!.results as unknown as Row[]).map((r): Item => ({
    id: r.id, kind: r.kind, title: r.title, season: r.season, episode: r.episode, size: r.size, hasPicture: !!r.has_picture, createdAt: r.created_at,
    mine: owner || r.uploaded_by === c.var.me.id,
    progress: r.updated_at === null ? null : { position: r.position!, duration: r.duration!, updatedAt: r.updated_at },
  }));
  return c.json({ items, usedBytes: (used!.results[0] as { n: number }).n, maxBytes: maxBytes(c) } satisfies Library);
});

export const items = new Hono<App>()
  .patch('/:id', async (c) => {
    const no = await changeable(c); if (no) return no;
    const d = readDetails(await readJson(c));
    if (!d) return c.json({ error: 'Add a title, and a season and episode number for a show.' }, 400);
    await c.env.DB.prepare('UPDATE items SET kind = ?, title = ?, season = ?, episode = ? WHERE id = ?').bind(d.kind, d.title, d.season, d.episode, c.req.param('id')).run();
    return c.json({ ok: true });
  })
  .delete('/:id', async (c) => {
    const no = await changeable(c); if (no) return no;
    const id = c.req.param('id');
    // Files first: if this fails, the video is still listed and can be deleted again.
    await c.env.MEDIA.delete([videoKey(id), pictureKey(id)]);
    await c.env.DB.prepare('DELETE FROM items WHERE id = ?').bind(id).run();
    return c.json({ ok: true });
  })
  .put('/:id/picture', async (c) => {
    const no = await changeable(c); if (no) return no;
    if (Number(c.req.header('content-length') ?? Infinity) > 1e6) return c.json({ error: 'That picture is too big.' }, 413);
    const bytes = new Uint8Array(await c.req.arrayBuffer());
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return c.json({ error: 'The picture must be a JPEG.' }, 415);
    await c.env.MEDIA.put(pictureKey(c.req.param('id')), bytes);
    await c.env.DB.prepare('UPDATE items SET has_picture = 1 WHERE id = ?').bind(c.req.param('id')).run();
    return c.json({ ok: true });
  })
  .get('/:id/picture', async (c) => {
    const file = await c.env.MEDIA.get(pictureKey(c.req.param('id')));
    if (!file) return c.json({ error: 'No picture.' }, 404);
    return new Response(file.body as unknown as BodyInit, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=86400' } });
  })
  // Hono answers HEAD from this too, without the body.
  .get('/:id/video', async (c) => {
    const key = videoKey(c.req.param('id'));
    const info = await c.env.MEDIA.head(key);
    if (!info) return c.json({ error: 'That video isn’t in the library.' }, 404);
    const headers = new Headers({ 'content-type': 'video/mp4', 'accept-ranges': 'bytes', etag: info.httpEtag, 'cache-control': 'private, no-store' });
    const ifRange = c.req.header('if-range');
    const range = ifRange && ifRange !== info.httpEtag ? null : parseRange(c.req.header('range'), info.size);
    if (range === 'bad') { headers.set('content-range', `bytes */${info.size}`); return new Response(null, { status: 416, headers }); }
    const length = range ? range.end - range.start + 1 : info.size;
    headers.set('content-length', String(length));
    if (range) headers.set('content-range', `bytes ${range.start}-${range.end}/${info.size}`);
    const status = range ? 206 : 200;
    if (c.req.method === 'HEAD') return new Response(null, { status, headers });
    const file = await c.env.MEDIA.get(key, range ? { range: { offset: range.start, length } } : undefined);
    if (!file) return c.json({ error: 'That video isn’t in the library.' }, 404);
    return new Response(file.body as unknown as BodyInit, { status, headers });
  })
  .put('/:id/progress', async (c) => {
    const b = await readJson(c), { position, duration } = b as { position: number; duration: number };
    if (!Number.isFinite(position) || !Number.isFinite(duration) || duration <= 0 || position < 0) return c.json({ error: 'Bad position.' }, 400);
    const saved = await c.env.DB.prepare(`INSERT INTO progress (profile_id, item_id, position, duration, updated_at)
      SELECT ?, id, ?, ?, ? FROM items WHERE id = ? AND ready = 1
      ON CONFLICT (profile_id, item_id) DO UPDATE SET position = excluded.position, duration = excluded.duration, updated_at = excluded.updated_at`)
      .bind(c.var.me.id, Math.min(position, duration), duration, Date.now(), c.req.param('id')).run();
    return saved.meta.changes ? c.json({ ok: true }) : c.json({ error: 'That video isn’t in the library.' }, 404);
  })
  .delete('/:id/progress', async (c) => {
    await c.env.DB.prepare('DELETE FROM progress WHERE profile_id = ? AND item_id = ?').bind(c.var.me.id, c.req.param('id')).run();
    return c.json({ ok: true });
  });
