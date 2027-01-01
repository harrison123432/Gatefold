import type { Context } from 'hono';
import type { D1Database, R2Bucket } from '@cloudflare/workers-types';
import type { Profile } from '../shared/types.ts';

export interface App {
  Bindings: { DB: D1Database; MEDIA: R2Bucket; INVITE_CODE?: string; MAX_STORAGE_GB: string };
  Variables: { me: Profile };
}
export type Ctx = Context<App>;

export async function readJson(c: Ctx): Promise<Record<string, unknown>> {
  const body: unknown = await c.req.json().catch(() => null);
  return body && typeof body === 'object' ? body as Record<string, unknown> : {};
}
