import { Hono } from 'hono';
import type { Details, UploadStart } from '../shared/types.ts';
import { readJson, type App, type Ctx } from './env.ts';

/** R2 needs every part but the last to be the same size. */
export const PART_SIZE = 16 * 1024 * 1024;
const MAX_PARTS = 10_000;
/** R2 drops unfinished uploads after 7 days. */
const STALE_MS = 6 * 24 * 3600e3;

interface Row { id: string; size: number; upload_id: string }
export const videoKey = (id: string) => `video/${id}`;
export const pictureKey = (id: string) => `picture/${id}`;
export const maxBytes = (c: Ctx) => (Number(c.env.MAX_STORAGE_GB) || 500) * 1e9;

export function readDetails(b: Record<string, unknown>): Details | null {
  const title = String(b.title ?? '').trim();
  if (!title || title.length > 200) return null;
  if (b.kind === 'movie') return { kind: 'movie', title, season: null, episode: null };
  const ok = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 9999;
  return b.kind === 'episode' && ok(b.season) && ok(b.episode) ? { kind: 'episode', title, season: b.season, episode: b.episode } : null;
}

const pending = (c: Ctx) => c.env.DB.prepare('SELECT id, size, upload_id FROM items WHERE id = ? AND uploaded_by = ? AND ready = 0')
  .bind(c.req.param('id'), c.var.me.id).first<Row>();

async function discard(c: Ctx, row: Row) {
  await c.env.MEDIA.resumeMultipartUpload(videoKey(row.id), row.upload_id).abort().catch(() => { /* already gone */ });
  await c.env.DB.prepare('DELETE FROM items WHERE id = ?').bind(row.id).run();
}

export const uploads = new Hono<App>()
  .post('/', async (c) => {
    const b = await readJson(c), details = readDetails(b);
    const filename = String(b.filename ?? '').slice(0, 300), size = b.size;
    if (!details) return c.json({ error: 'Add a title, and a season and episode number for a show.' }, 400);
    if (!/\.(mp4|m4v)$/i.test(filename)) return c.json({ error: 'This file needs converting to MP4 first.' }, 415);
    if (!Number.isSafeInteger(size) || (size as number) < 1 || (size as number) > PART_SIZE * MAX_PARTS) return c.json({ error: 'That file is empty or too big.' }, 400);

    const stale = await c.env.DB.prepare('SELECT id, size, upload_id FROM items WHERE ready = 0 AND created_at < ? LIMIT 5').bind(Date.now() - STALE_MS).all<Row>();
    for (const row of stale.results) await discard(c, row);

    const { kind, title, season, episode } = details;
    const old = await c.env.DB.prepare('SELECT id FROM items WHERE ready = 0 AND uploaded_by = ? AND filename = ? AND size = ?').bind(c.var.me.id, filename, size).first<{ id: string }>();
    if (old) {
      const [, parts] = await c.env.DB.batch<{ number: number }>([
        c.env.DB.prepare('UPDATE items SET kind = ?, title = ?, season = ?, episode = ? WHERE id = ?').bind(kind, title, season, episode, old.id),
        c.env.DB.prepare('SELECT number FROM parts WHERE item_id = ?').bind(old.id),
      ]);
      return c.json({ id: old.id, partSize: PART_SIZE, done: parts!.results.map((p) => p.number) } satisfies UploadStart);
    }

    const used = await c.env.DB.prepare('SELECT COALESCE(SUM(size), 0) AS n FROM items').first<{ n: number }>();
    if (used!.n + (size as number) > maxBytes(c)) return c.json({ error: 'There isn’t enough space left in the library.' }, 507);
    const id = crypto.randomUUID();
    const upload = await c.env.MEDIA.createMultipartUpload(videoKey(id), { httpMetadata: { contentType: 'video/mp4' } });
    await c.env.DB.prepare('INSERT INTO items (id, kind, title, season, episode, filename, size, upload_id, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, kind, title, season, episode, filename, size, upload.uploadId, c.var.me.id, Date.now()).run();
    return c.json({ id, partSize: PART_SIZE, done: [] } satisfies UploadStart);
  })
  .put('/:id/parts/:number', async (c) => {
    const row = await pending(c), number = Number(c.req.param('number'));
    if (!row) return c.json({ error: 'That upload no longer exists.' }, 404);
    const expected = Math.min(PART_SIZE, row.size - (number - 1) * PART_SIZE);
    if (!Number.isInteger(number) || number < 1 || expected <= 0) return c.json({ error: 'No such part.' }, 400);
    if (Number(c.req.header('content-length')) !== expected || !c.req.raw.body) return c.json({ error: 'That part is the wrong size.' }, 400);
    const part = await c.env.MEDIA.resumeMultipartUpload(videoKey(row.id), row.upload_id).uploadPart(number, c.req.raw.body as never);
    await c.env.DB.prepare('INSERT OR REPLACE INTO parts (item_id, number, etag) VALUES (?, ?, ?)').bind(row.id, number, part.etag).run();
    return c.json({ ok: true });
  })
  .post('/:id/complete', async (c) => {
    const row = await pending(c);
    if (!row) {
      // The answer to an earlier "complete" may have been lost on the way back.
      const ready = await c.env.DB.prepare('SELECT 1 FROM items WHERE id = ? AND uploaded_by = ? AND ready = 1').bind(c.req.param('id'), c.var.me.id).first();
      return ready ? c.json({ ok: true }) : c.json({ error: 'That upload no longer exists.' }, 404);
    }
    const parts = (await c.env.DB.prepare('SELECT number AS partNumber, etag FROM parts WHERE item_id = ? ORDER BY number').bind(row.id).all<{ partNumber: number; etag: string }>()).results;
    if (parts.length !== Math.ceil(row.size / PART_SIZE)) return c.json({ error: 'Some of the file hasn’t arrived yet.' }, 409);
    // If an earlier try got as far as storing the file, only the record is left to update.
    if (!await c.env.MEDIA.head(videoKey(row.id))) await c.env.MEDIA.resumeMultipartUpload(videoKey(row.id), row.upload_id).complete(parts);
    await c.env.DB.batch([
      c.env.DB.prepare('UPDATE items SET ready = 1, upload_id = NULL WHERE id = ?').bind(row.id),
      c.env.DB.prepare('DELETE FROM parts WHERE item_id = ?').bind(row.id),
    ]);
    return c.json({ ok: true });
  })
  .delete('/:id', async (c) => {
    const row = await pending(c);
    if (row) await discard(c, row);
    return c.json({ ok: true });
  });
