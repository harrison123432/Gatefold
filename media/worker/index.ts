import { Hono } from 'hono';
import { auth, requireLogin } from './auth.ts';
import type { App } from './env.ts';
import { items, library } from './items.ts';
import { uploads } from './uploads.ts';

const app = new Hono<App>().basePath('/api');

app.use(async (c, next) => {
  // Browsers say which site a change came from. Refuse changes sent by other sites.
  const origin = c.req.header('origin');
  if (origin && c.req.method !== 'GET' && c.req.method !== 'HEAD' && origin !== new URL(c.req.url).origin) return c.json({ error: 'Wrong site.' }, 403);
  await next();
  c.header('x-content-type-options', 'nosniff');
  if (!c.res.headers.has('cache-control')) c.header('cache-control', 'no-store');
});

app.route('/auth', auth);
app.use(requireLogin);
app.route('/library', library);
app.route('/uploads', uploads);
app.route('/items', items);
app.notFound((c) => c.json({ error: 'Not found.' }, 404));
app.onError((e, c) => { console.error(e); return c.json({ error: 'Something went wrong. Try again.' }, 500); });

export default app;
