import { Hono, type MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { Profile } from '../shared/types.ts';
import { readJson, type App, type Ctx } from './env.ts';

const COOKIE = 'matinee';
const SESSION_MS = 90 * 24 * 3600e3;
const WINDOW_MS = 15 * 60e3;
const MAX_FAILURES = 10;
const text = new TextEncoder();
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const sha256 = async (s: string) => hex(await crypto.subtle.digest('SHA-256', text.encode(s)));

async function hashPassword(password: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', text.encode(password), 'PBKDF2', false, ['deriveBits']);
  // 100,000 rounds is the most Cloudflare Workers allow.
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: text.encode(salt), iterations: 100_000 }, key, 256));
}

/** Compares without giving away how much matched. */
async function same(a: string, b: string): Promise<boolean> {
  const [x, y] = [await sha256(a), await sha256(b)];
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

const caller = (c: Ctx) => c.req.header('cf-connecting-ip') ?? 'local';
async function tooMany(c: Ctx, key: string): Promise<boolean> {
  const row = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM failures WHERE key = ? AND at > ?').bind(key, Date.now() - WINDOW_MS).first<{ n: number }>();
  return row!.n >= MAX_FAILURES;
}
const failed = (c: Ctx, key: string) => c.env.DB.batch([
  c.env.DB.prepare('DELETE FROM failures WHERE at < ?').bind(Date.now() - WINDOW_MS),
  c.env.DB.prepare('INSERT INTO failures (key, at) VALUES (?, ?)').bind(key, Date.now()),
]);
const SLOW_DOWN = { error: 'Too many tries. Wait 15 minutes and try again.' };

async function startSession(c: Ctx, id: number) {
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(Date.now()),
    c.env.DB.prepare('INSERT INTO sessions (token_hash, profile_id, expires_at) VALUES (?, ?, ?)').bind(await sha256(token), id, Date.now() + SESSION_MS),
  ]);
  setCookie(c, COOKIE, token, { path: '/', httpOnly: true, sameSite: 'Lax', secure: new URL(c.req.url).protocol === 'https:', maxAge: SESSION_MS / 1000 });
}

async function whoIs(c: Ctx): Promise<Profile | null> {
  const token = getCookie(c, COOKIE);
  if (!token) return null;
  return c.env.DB.prepare('SELECT p.id, p.name FROM sessions s JOIN profiles p ON p.id = s.profile_id WHERE s.token_hash = ? AND s.expires_at > ?')
    .bind(await sha256(token), Date.now()).first<Profile>();
}

export const requireLogin: MiddlewareHandler<App> = async (c, next) => {
  const me = await whoIs(c);
  if (!me) return c.json({ error: 'Log in first.' }, 401);
  c.set('me', me);
  await next();
};

export const auth = new Hono<App>()
  .get('/me', async (c) => c.json({ profile: await whoIs(c) }))
  .post('/signup', async (c) => {
    const body = await readJson(c);
    const name = String(body.name ?? '').trim(), password = String(body.password ?? '');
    if (!c.env.INVITE_CODE) return c.json({ error: 'New profiles are turned off. The owner needs to set an invite code.' }, 403);
    const key = `invite:${caller(c)}`;
    if (await tooMany(c, key)) return c.json(SLOW_DOWN, 429);
    if (!await same(String(body.invite ?? '').trim(), c.env.INVITE_CODE)) {
      await failed(c, key);
      return c.json({ error: 'That invite code isn’t right.' }, 403);
    }
    if (!name || name.length > 30) return c.json({ error: 'Pick a username of 1 to 30 characters.' }, 400);
    if (password.length < 8 || password.length > 200) return c.json({ error: 'Use a password of at least 8 characters.' }, 400);
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    const made = await c.env.DB.prepare('INSERT INTO profiles (name, salt, hash, created_at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING RETURNING id, name')
      .bind(name, salt, await hashPassword(password, salt), Date.now()).first<Profile>();
    if (!made) return c.json({ error: 'That username is taken.' }, 409);
    await startSession(c, made.id);
    return c.json({ profile: made });
  })
  .post('/login', async (c) => {
    const body = await readJson(c);
    const name = String(body.name ?? '').trim().slice(0, 30), password = String(body.password ?? '').slice(0, 200);
    const key = `login:${name.toLowerCase()}:${caller(c)}`;
    if (await tooMany(c, key)) return c.json(SLOW_DOWN, 429);
    const row = await c.env.DB.prepare('SELECT id, name, salt, hash FROM profiles WHERE name = ?').bind(name).first<Profile & { salt: string; hash: string }>();
    // Do the same work for an unknown name, so timing doesn't reveal which names exist.
    const hash = await hashPassword(password, row?.salt ?? 'none');
    if (!row || !await same(hash, row.hash)) {
      await failed(c, key);
      return c.json({ error: 'That username or password isn’t right.' }, 401);
    }
    await startSession(c, row.id);
    return c.json({ profile: { id: row.id, name: row.name } });
  })
  .post('/logout', async (c) => {
    const token = getCookie(c, COOKIE);
    if (token) await c.env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
    deleteCookie(c, COOKIE, { path: '/' });
    return c.json({ profile: null });
  });
