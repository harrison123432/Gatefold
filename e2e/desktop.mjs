// Checks the desktop app, with stand-ins for Spotify and Discord (npm run build, then node e2e/desktop.mjs; on Linux use xvfb-run).
import { createRequire } from 'node:module';
import { mkdtempSync } from 'node:fs';
import net from 'node:net';
import { seed, serveSong } from './seed.mjs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
let pw; try { pw = await import('playwright'); } catch { pw = createRequire('/opt/node-tools/')('playwright'); }
const root = fileURLToPath(new URL('..', import.meta.url)), built = process.env.APP, windows = process.platform === 'win32', data = mkdtempSync(join(tmpdir(), 'gatefold-')), electron = built || createRequire(import.meta.url)('electron');
let failed = 0; const check = (what, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'} [desktop] ${what}${ok ? '' : ' ' + JSON.stringify(detail)}`); };
const soon = async (f, ms = 6000) => { const t = Date.now(); for (;;) { if (await f()) return true; if (Date.now() - t > ms) return false; await new Promise((r) => setTimeout(r, 100)); } };

/* Stand-in Discord */
const heard = []; const sock = windows ? '\\\\?\\pipe\\discord-ipc-0' : join(data, 'discord-ipc-0');
const discord = net.createServer((s) => { let b = Buffer.alloc(0); s.on('error', () => {}); s.on('data', (d) => { b = Buffer.concat([b, d]); while (b.length >= 8 && b.length >= 8 + b.readInt32LE(4)) { const n = b.readInt32LE(4), op = b.readInt32LE(0), j = JSON.parse(b.subarray(8, 8 + n)); b = b.subarray(8 + n); heard.push(j); if (op === 0) { const o = Buffer.from('{"evt":"READY"}'), h = Buffer.alloc(8); h.writeInt32LE(1, 0); h.writeInt32LE(o.length, 4); s.write(Buffer.concat([h, o])); } } }); }).listen(sock);

/* Stand-in Spotify */
const sp = { calls: [], playing: false, uris: [], i: 0, from: 0, since: 0, volume: 50, saved: new Set(['spotify:track:t2']), devices: true };
const song = (n) => ({ type: 'track', id: `t${n}`, uri: `spotify:track:t${n}`, name: `Test song ${n}`, duration_ms: 200000, artists: [{ id: 'a1', name: 'Test artist' }], album: { id: 'al1', name: 'Test album', images: [] } });
const songs = [1, 2, 3, 4, 5].map(song), time = () => sp.from + (sp.playing ? Date.now() - sp.since : 0);
const album = { id: 'al1', name: 'Test album', uri: 'spotify:album:al1', images: [], artists: [{ name: 'Test artist' }] };
function answer(method, u, body) {
  const p = u.pathname.replace('/v1', ''), q = u.searchParams;
  sp.calls.push(`${method} ${p}`);
  if (p === '/me') return { id: 'tester', display_name: 'Tester' };
  if (p === '/me/player/devices') return { devices: sp.devices ? [{ id: 'pc', name: 'My PC', type: 'Computer', is_active: false, is_restricted: false }] : [] };
  if (p === '/me/player/play') { if (body?.uris) { sp.uris = body.uris; sp.i = 0; sp.from = body.position_ms ?? 0; } sp.since = Date.now(); sp.playing = true; return null; }
  if (p === '/me/player/pause') { sp.from = time(); sp.playing = false; return null; }
  if (p === '/me/player/seek') { sp.from = +q.get('position_ms'); sp.since = Date.now(); return null; }
  if (p === '/me/player/volume') { sp.volume = +q.get('volume_percent'); return null; }
  if (p === '/me/player') return sp.uris.length ? { is_playing: sp.playing, progress_ms: time(), shuffle_state: false, repeat_state: 'off', device: { id: 'pc', volume_percent: sp.volume }, item: songs.find((s) => s.uri === sp.uris[sp.i]) ?? { uri: sp.uris[sp.i], name: 'Elsewhere' } } : null;
  if (p === '/me/library/contains') return q.get('uris').split(',').map((x) => sp.saved.has(x));
  if (p === '/me/library') { for (const x of q.get('uris').split(',')) if (method === 'PUT') sp.saved.add(x); else sp.saved.delete(x); return null; }
  if (p === '/me/player/recently-played') return { items: [{ track: songs[0] }] };
  if (p === '/me/top/tracks') return { items: songs.slice(0, 3) };
  if (p === '/me/playlists') return { items: [{ id: 'p1', name: 'Test playlist', uri: 'x', owner: { display_name: 'Tester' }, images: null }, null] };
  if (p === '/me/albums') return { items: [{ album }] };
  if (p === '/search') return { tracks: { items: songs }, albums: { items: [album] }, artists: { items: [] }, playlists: { items: [null] } };
  if (p === '/playlists/p1') return { id: 'p1', name: 'Test playlist', uri: 'x' };
  if (p === '/playlists/p1/items') return { items: songs.map((item) => ({ item })), next: null };
  return undefined;
}

// APP can name a finished build to test instead of the source.
const args = [...(windows ? [] : ['--no-sandbox']), ...(built ? [] : [root])];
const app = await pw._electron.launch({ executablePath: electron, args, env: { ...process.env, GATEFOLD_DATA: data, XDG_RUNTIME_DIR: data } });
await app.evaluate(({ shell }) => { globalThis.opened = []; shell.openExternal = async (u) => { globalThis.opened.push(u); }; });
await app.context().route(/^https:\/\//, async (r) => {
  if (serveSong(r)) return;
  const u = new URL(r.request().url()), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
  if (u.host === 'accounts.spotify.com') { sp.token = Object.fromEntries(new URLSearchParams(r.request().postData())); return r.fulfill({ json: { access_token: 'x', expires_in: 3600, refresh_token: 'keep-me' }, headers: cors }); }
  if (u.host === 'api.spotify.com') { const a = answer(r.request().method(), u, r.request().postDataJSON()); return a === undefined ? r.fulfill({ status: 404, json: {}, headers: cors }) : a === null ? r.fulfill({ status: 200, body: '', headers: cors }) : r.fulfill({ json: a, headers: cors }); }
  return r.abort();
});
const page = await app.firstWindow(), errors = []; page.setDefaultTimeout(8000);
page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && !/ERR_|Failed to load/.test(m.text()) && errors.push(m.text()));
const shot = (n) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${n}.png` });
const nav = (n) => page.locator('.sidebar .nav', { hasText: n }).click(), now = () => page.locator('.dock-text b').innerText();
try {
  await page.locator('.dock').waitFor();
  check('starts with no songs of its own', await page.getByRole('heading', { name: 'Add your music' }).isVisible() && (await page.locator('.tile').count()) === 0);
  await seed(page);
  check('opens from its own address', page.url().startsWith('gatefold://app/'), page.url());
  check('page has no access to the computer', await page.evaluate(() => typeof window.require === 'undefined' && typeof window.process === 'undefined' && !!window.gatefoldDesktop));
  await shot('home');

  /* Own files play here */
  await nav('Your library'); await page.locator('.tr-play').first().click().catch(async () => { await page.getByRole('tab', { name: 'Songs' }).click(); await page.locator('.tr-play').first().click(); });
  check('own song plays', await soon(async () => (await page.locator('.dock .time').first().innerText()) !== '0:00', 15000));
  const local = await now();

  /* Discord */
  await nav('Settings'); await page.getByRole('switch', { name: /Discord/ }).click().catch(() => page.getByLabel(/Discord/).first().click());
  await page.getByLabel('Discord application ID').fill('123456789012345678');
  check('Discord hears the song', await soon(() => heard.some((h) => h.cmd === 'SET_ACTIVITY' && h.args.activity?.details === local)), heard);
  await page.getByRole('button', { name: 'Check for updates' }).click();
  check('update check gives an answer', await soon(() => page.getByText(built ? /latest version|didn't work|new version/ : 'Updates only work in the installed app.').first().isVisible(), 20000));

  /* Mini player */
  const opening = app.waitForEvent('window'); await page.locator('.dock').getByRole('button', { name: 'Mini player' }).click(); const mini = await opening;
  await mini.locator('.app.mini').waitFor(); check('mini player shows the song', (await mini.locator('.dock-text b').innerText()) === local);
  check('mini player stays on top', await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.isAlwaysOnTop())));
  if (process.env.SHOTS) await mini.screenshot({ path: `${process.env.SHOTS}/mini.png` });
  await mini.getByRole('button', { name: 'Pause' }).click(); check('mini player pauses', await soon(async () => (await page.locator('.dock .play').getAttribute('aria-label')) === 'Play'));
  await mini.getByRole('button', { name: 'Close' }).click(); check('mini player closes', await soon(() => app.windows().length === 1));
  await page.locator('.dock .play').click();

  /* Spotify sign-in */
  await nav('Spotify'); await shot('spotify-setup');
  await page.getByLabel('Client ID').fill('nope'); check('bad Client ID is refused', await page.getByRole('button', { name: 'Connect Spotify' }).isDisabled());
  await page.getByLabel('Client ID').fill('0123456789abcdef0123456789abcdef'); await page.getByRole('button', { name: 'Connect Spotify' }).click();
  let url; await soon(async () => (url = (await app.evaluate(() => globalThis.opened)).find((x) => x.startsWith('https://accounts.spotify.com/authorize'))));
  const a = new URL(url).searchParams;
  check('sign-in uses the registered address and PKCE', a.get('redirect_uri') === 'http://127.0.0.1:8974/callback' && a.get('code_challenge_method') === 'S256' && !url.includes('secret'), url);
  check('a forged answer is ignored', (await fetch(`${a.get('redirect_uri')}?code=bad&state=wrong`)).status === 404);
  await fetch(`${a.get('redirect_uri')}?code=good&state=${a.get('state')}`);
  await page.getByRole('heading', { name: 'Your playlists' }).waitFor(); check('connects and shows playlists', sp.token.code === 'good' && !!sp.token.code_verifier);
  await shot('spotify');

  /* Spotify playback */
  await nav('Home'); check('home shows Spotify', await soon(() => page.getByRole('heading', { name: 'Your playlists' }).isVisible())); await shot('home-spotify');
  await nav('Search'); await page.getByRole('combobox').fill('test'); check('one search box finds Spotify songs by itself', await soon(() => page.getByRole('region', { name: 'Spotify results' }).getByText('Test song 1').first().isVisible(), 6000)); await shot('search');
  await page.getByRole('button', { name: 'Play Test song 1 by Test artist' }).first().click();
  check('song is sent to the Spotify app', await soon(() => sp.playing && sp.uris[0] === 'spotify:track:t1'));
  check('own song stopped', await page.evaluate(() => [...document.querySelectorAll('audio')].every((e) => e.paused)));
  check('time moves', await soon(async () => (await page.locator('.dock .time').first().innerText()) >= '0:02'));
  check('Spotify logo links back', (await page.locator('.dock .sp-link').getAttribute('href')) === 'https://open.spotify.com/track/t1');
  check('no speed control', (await page.locator('.dock .rate').count()) === 0);
  await page.locator('.dock .play').click(); check('pause reaches Spotify', await soon(() => !sp.playing), [sp.calls.slice(-8), await page.locator('.dock .play').getAttribute('aria-label')]);
  await page.locator('.dock .play').click(); check('resume reaches Spotify', await soon(() => sp.playing));
  await page.locator('.dock').getByRole('button', { name: 'Next' }).click(); check('next plays the next song', await soon(async () => sp.uris[0] === 'spotify:track:t2' && (await now()) === 'Test song 2'));
  await page.waitForTimeout(500); sp.i = 1; sp.from = 0; sp.since = Date.now();
  check('follows Spotify to the next song', await soon(async () => (await now()) === 'Test song 3', 18000));
  const like = page.locator('.dock .like'); await like.click(); check('like is saved to Spotify', await soon(() => sp.saved.has('spotify:track:t3')));
  await page.locator('.dock').getByRole('button', { name: 'Lyrics' }).click(); check('lyrics screen explains itself', await soon(() => page.getByText('See the lyrics in Spotify').isVisible())); await page.getByRole('button', { name: 'Open Spotify', exact: true }).last().click(); check('lyrics button opens Spotify', await soon(async () => (await app.evaluate(() => globalThis.opened)).includes('spotify:')));
  await page.waitForTimeout(600); check('window never scrolls out of place', await page.evaluate(() => document.querySelector('.app').getBoundingClientRect().top === 0 && Math.abs(document.querySelector('.dock').getBoundingClientRect().bottom - innerHeight) < 2));
  await shot('spotify-lyrics'); await page.keyboard.press('Escape');
  const stored = await page.evaluate(() => new Promise((ok) => { const r = indexedDB.open('gatefold'); r.onsuccess = () => { const names = [...r.result.objectStoreNames], out = []; let n = names.length; names.forEach((s) => { const q = r.result.transaction(s).objectStore(s).getAll(); q.onsuccess = () => { out.push(JSON.stringify(q.result)); if (!--n) ok(out.join()); }; }); if (!n) ok(''); }; }));
  check('nothing from Spotify is stored', stored.length > 100 && !stored.includes('Test song') && !stored.includes('keep-me'), stored.length);
  await nav('Search'); check('Audius rests while connected', (await page.getByRole('button', { name: 'Audius online' }).count()) === 0);
  await nav('Your library'); check('library has no Spotify songs', (await page.getByText('Test song 2').count()) === 0);
  await page.locator('.tr-play').first().click().catch(async () => { await page.getByRole('tab', { name: 'Songs' }).click(); await page.locator('.tr-play').first().click(); });
  check('playing my own song pauses Spotify', await soon(() => !sp.playing));
  /* One main source at a time */
  const source = (n) => page.locator('label', { has: page.getByRole('radio', { name: n, exact: true }) }).last().click();
  await nav('Settings'); await source('YouTube'); await nav('Spotify'); check('Spotify rests while YouTube is the main source', await soon(() => page.getByRole('heading', { name: 'Spotify is resting' }).isVisible()));
  await page.getByRole('button', { name: 'Use Spotify instead' }).click(); check('Spotify comes back without signing in again', await soon(() => page.getByRole('heading', { name: 'Your playlists' }).isVisible(), 6000));
  await page.getByRole('button', { name: /^Disconnect/ }).click();
  check('disconnects', await soon(() => page.getByRole('heading', { name: 'Connect Spotify' }).isVisible()));
  check('no script errors', !errors.length, errors);
} catch (e) { check('ran to the end', false, e.message.slice(0, 500)); await page.screenshot({ path: '/tmp/fail-desktop.png' }).catch(() => {}); }
await app.close(); discord.close(); process.exit(failed ? 1 : 0);
