// Checks the website with stand-ins for Spotify's sign-in, Web API and web player (npm run build, then node e2e/web.mjs).
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
let pw; try { pw = await import('playwright'); } catch { pw = createRequire('/opt/node-tools/')('playwright'); }
let failed = 0; const check = (what, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'} [web] ${what}${ok ? '' : ' ' + JSON.stringify(detail)}`); };
const soon = async (f, ms = 8000) => { const t = Date.now(); for (;;) { if (await f()) return true; if (Date.now() - t > ms) return false; await new Promise((r) => setTimeout(r, 100)); } };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
// In a sub-folder, like the real site.
const serve = async () => { const server = createServer(async (q, r) => { const p = new URL(q.url, 'http://x').pathname.replace('/gatefold/', '') || 'index.html'; try { const b = await readFile(new URL(`../dist/${p}`, import.meta.url)); r.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'text/plain' }).end(b); } catch { r.writeHead(404).end(); } }).listen(0, '127.0.0.1'); await new Promise((r) => server.once('listening', r)); return server; };
const ID = '0123456789abcdef0123456789abcdef';

const song = (n) => ({ type: 'track', id: `t${n}`, uri: `spotify:track:t${n}`, name: `Test song ${n}`, duration_ms: 200000, artists: [{ id: 'a1', name: 'Test artist' }], album: { id: 'al1', name: 'Test album', images: [] } });
const songs = [1, 2, 3, 4].map(song);
/** Runs in the page in place of Spotify's script. Like a phone, it refuses sound until activateElement is called in a tap. */
function fakeSdk(songs) {
  const on = {}, st = window.sdk = { paused: true, uris: [], i: 0, from: 0, since: 0, vol: null, unlocked: false, calls: [] };
  const pos = () => st.from + (st.paused ? 0 : Date.now() - st.since), tell = () => on.player_state_changed?.({});
  st.play = (b) => { if (b?.uris) { st.uris = b.uris; st.i = 0; st.from = b.position_ms ?? 0; } else st.from = pos(); st.since = Date.now(); st.paused = !st.unlocked; tell(); };
  st.skip = () => { st.i++; st.from = 0; st.since = Date.now(); tell(); };
  window.Spotify = { Player: class {
    constructor(o) { this.o = o; st.vol = o.volume; st.media = o.enableMediaSession; } addListener(e, f) { on[e] = f; }
    async connect() { this.o.getOAuthToken((t) => { st.token = t; setTimeout(() => on.ready({ device_id: 'page' }), 50); }); return true; }
    disconnect() { st.gone = true; st.paused = true; }
    async getCurrentState() { return st.uris.length ? { paused: st.paused, position: pos(), repeat_mode: 0, shuffle: false, track_window: { current_track: songs.find((s) => s.uri === st.uris[st.i]) } } : null; }
    async setVolume(v) { st.vol = v; } async pause() { st.calls.push('pause'); st.from = pos(); st.paused = true; tell(); } async resume() { st.calls.push('resume'); st.since = Date.now(); st.paused = !st.unlocked; tell(); }
    async seek(ms) { st.from = ms; st.since = Date.now(); tell(); } async activateElement() { st.unlocked = navigator.userActivation.isActive; }
  } };
  window.onSpotifyWebPlaybackSDKReady();
}

async function run(name, options, blocked = false) {
  const server = await serve(), SITE = `http://127.0.0.1:${server.address().port}/gatefold/`;
  const browser = await pw.chromium.launch(), ctx = await browser.newContext(options), page = await ctx.newPage(), errors = [], calls = []; let auth, posted, pageHits = 0;
  page.setDefaultTimeout(8000); page.on('pageerror', (e) => errors.push(e.message));
  const ok = (what, v, d) => check(`${name}: ${what}`, v, d), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  await ctx.route(/^https:\/\//, async (r) => {
    const q = r.request(), u = new URL(q.url()), p = u.pathname.replace('/v1', ''), json = (j) => r.fulfill({ json: j, headers: cors }), empty = () => r.fulfill({ status: 200, body: '', headers: cors });
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    if (u.host === 'sdk.scdn.co') return blocked ? r.abort() : r.fulfill({ contentType: 'text/javascript', body: `(${fakeSdk})(${JSON.stringify(songs)})` });
    if (u.host === 'accounts.spotify.com' && p === '/authorize') { auth = u.searchParams; return r.fulfill({ contentType: 'text/html', body: `<a href="${auth.get('redirect_uri')}?code=good&state=${auth.get('state')}">Agree</a>` }); }
    if (u.host === 'accounts.spotify.com') { posted = Object.fromEntries(new URLSearchParams(q.postData())); return json({ access_token: 'x', expires_in: 3600, refresh_token: 'keep-me' }); }
    if (u.host !== 'api.spotify.com') return r.abort();
    calls.push(`${q.method()} ${p}${u.searchParams.has('device_id') ? ' ' + u.searchParams.get('device_id') : ''}`);
    if (p === '/me') return json({ id: 'tester', display_name: 'Tester' });
    if (p === '/me/player/play') { const b = q.postDataJSON(); await page.evaluate((x) => { window.sdk.play(x); }, b); return empty(); }
    if (p === '/me/player/devices') return json({ devices: [{ id: 'page', name: 'Gatefold', type: 'Computer', is_active: true }] });
    if (p === '/me/library/contains') return json(u.searchParams.get('uris').split(',').map(() => false));
    if (p === '/me/top/tracks') return json({ items: songs });
    if (p === '/search') return json({ tracks: { items: songs } });
    return p.startsWith('/me/') ? json({ items: [] }) : r.fulfill({ status: 404, json: {}, headers: cors });
  });
  const shot = (n) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/web-${name}-${n}.png` });
  const now = () => page.locator('.dock-text b').innerText(), sdk = () => page.evaluate(() => ({ ...window.sdk, play: 0, skip: 0 }));
  try {
    await page.goto(`${SITE}?client=${ID}#spotify`); await page.getByRole('heading', { name: 'Connect Spotify' }).waitFor();
    ok('shows its own address to register', (await page.locator('.sp-steps code').innerText()) === SITE);
    ok('device link fills in the Client ID', (await page.getByLabel('Client ID').inputValue()) === ID); await shot('setup');
    ok('fits the screen', await page.evaluate(() => document.querySelector('.main').scrollWidth <= document.querySelector('.main').clientWidth + 1));
    await page.goto(`${SITE}?code=forged&state=nope`); await page.locator('.app').waitFor(); ok('a forged answer is ignored', !posted && !page.url().includes('forged'), page.url());
    await page.goto(`${SITE}?client=${ID}#spotify`);
    if (name === 'laptop') await page.getByRole('switch', { name: /Stay signed in/ }).click();
    await page.getByRole('button', { name: 'Connect Spotify' }).click(); await page.getByRole('link', { name: 'Agree' }).click();
    await page.getByRole('heading', { name: 'Your top songs this month' }).waitFor();
    ok('signs in with PKCE and no secret', auth.get('redirect_uri') === SITE && auth.get('scope').includes('streaming') && posted.redirect_uri === SITE && !!posted.code_verifier && !posted.client_secret, posted);
    ok('the code leaves the address', !page.url().includes('code='), page.url());
    const kept = await page.evaluate(() => [localStorage.getItem('gatefold-spotify'), sessionStorage.getItem('gatefold-spotify')]);
    ok('sign-in is kept only as long as asked', name === 'laptop' ? !kept[0] && !!kept[1] : !!kept[0] && !kept[1], kept);
    await shot('spotify');
    await page.getByRole('button', { name: 'Play Test song 1 by Test artist' }).click();
    if (blocked) { ok('says so when the player is blocked', await soon(() => page.getByText("Spotify's player couldn't load").first().isVisible())); }
    else {
      ok('plays in the page itself', await soon(async () => !(await sdk()).paused && calls.includes('PUT /me/player/play page')), calls);
      ok('starts at the chosen volume', (await sdk()).vol === 0.8);
      ok('time moves', await soon(async () => { await page.waitForTimeout(100); return page.evaluate(() => +document.querySelector('.dock .seek input').max === 200 && +document.querySelector('.dock .seek input').value > 1); }));
      await page.locator('.dock .play').click(); ok('pause', await soon(async () => (await sdk()).paused));
      await page.waitForTimeout(1500); await page.locator('.dock .play').click(); ok('resume', await soon(async () => !(await sdk()).paused));
      await page.evaluate(() => window.sdk.skip()); ok('follows on to the next song', await soon(async () => (await now()) === 'Test song 2'));
      await page.locator('.dock').getByRole('button', { name: 'Next' }).click(); ok('next', await soon(async () => (await now()) === 'Test song 3' && (await sdk()).uris[0] === 'spotify:track:t3'));
      ok('does not keep asking Spotify what is playing', !calls.includes('GET /me/player'), calls);
      await page.locator('.dock-text').click(); await page.waitForTimeout(700); await shot('player');
      ok('player fits', await page.evaluate(() => { const o = document.querySelector('.overlay'); return o.scrollWidth <= o.clientWidth + 1; }));
      ok('player tabs are clear of the buttons', await page.evaluate(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(); return r('.ov-tabs button:last-child').right <= r('.ov-actions').left && r('.ov-tabs button').left >= r('.ov-top > .ib').right; }));
      await page.reload(); await page.getByRole('heading', { name: 'Your top songs this month' }).waitFor(); ok('still connected after a reload', posted.grant_type === 'refresh_token');
      await page.getByRole('button', { name: /^Disconnect/ }).click(); await page.getByRole('heading', { name: 'Connect Spotify' }).waitFor();
      ok('disconnecting forgets the sign-in', await page.evaluate(() => !localStorage.getItem('gatefold-spotify') && !sessionStorage.getItem('gatefold-spotify')));
      ok('can be added to a home screen', await page.evaluate(async () => { const m = await (await fetch(document.querySelector('link[rel=manifest]').href)).json(); return m.display === 'standalone' && (await Promise.all(m.icons.map((i) => fetch(i.src)))).every((r) => r.ok); }));
      await page.evaluate(() => navigator.serviceWorker.ready.then(() => 1)); await page.reload(); await page.locator('.app').waitFor(); await page.waitForTimeout(500);
      await new Promise((r) => { server.close(r); server.closeAllConnections(); }); await page.reload(); ok('opens without a connection', await soon(() => page.locator('.app').isVisible()));
    }
    ok('no script errors', !errors.length, errors);
  } catch (e) { ok('ran to the end', false, e.message.slice(0, 500)); await page.screenshot({ path: `/tmp/fail-web-${name}.png` }); }
  await browser.close(); server.close(); server.closeAllConnections();
}
// Side by side, because none of them share anything.
await Promise.all([run('laptop', { viewport: { width: 1366, height: 768 } }), run('phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), run('blocked', { viewport: { width: 1366, height: 768 } }, true)]);
process.exit(failed ? 1 : 0);
