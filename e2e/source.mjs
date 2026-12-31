// The one search box and the YouTube source, with stand-ins for YouTube's API and player.
process.env.URL ??= 'http://127.0.0.1:4173/';
const { session } = await import('./helpers.mjs');
const KEY = 'AIza' + 'x'.repeat(35), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const video = (n) => ({ id: `vid${n}`, snippet: { title: `Test Artist - Night Bus ${n} (Official Video)`, channelTitle: 'TestArtistVEVO', thumbnails: { medium: { url: `https://i.ytimg.com/vi/vid${n}/mq.jpg` } } }, contentDetails: { duration: n === 9 ? 'P0D' : 'PT3M20S' } });
// A small copy of the player's documented calls and events.
const PLAYER = `window.YT={Player:class{constructor(el,o){this.o=o;this.t=0;this.s=-1;this.log=window.ytLog??=[];const f=document.createElement('div');f.className='fake-yt';f.style.cssText='width:100%;height:100%;background:#234;color:#fff;display:grid;place-items:center';f.textContent='YouTube player';el.replaceWith(f);window.yt=this;setTimeout(()=>o.events.onReady({}),30);this.i=setInterval(()=>{if(this.s===1){this.t+=.1;}},100)}
set(s){this.s=s;setTimeout(()=>this.o.events.onStateChange({data:s}),10)}loadVideoById(v){this.log.push('load '+v.videoId);this.v=v.videoId;this.t=v.startSeconds||0;this.set(1)}cueVideoById(v){this.log.push('cue '+v.videoId);this.v=v.videoId;this.set(5)}playVideo(){this.log.push('play');this.set(1)}pauseVideo(){this.log.push('pause');this.set(2)}stopVideo(){this.set(5)}seekTo(t){this.log.push('seek '+Math.round(t));this.t=t}setVolume(v){this.vol=v}unMute(){}setPlaybackRate(r){this.rate=r}getCurrentTime(){return this.t}getDuration(){return 200}destroy(){clearInterval(this.i);window.ytGone=true}}};window.onYouTubeIframeAPIReady&&window.onYouTubeIframeAPIReady()`;
for (const mobile of [false, true]) {
  const name = mobile ? 'source-phone' : 'source', calls = [];
  const lyrics = () => [{ id: 1, trackName: 'Night Bus 1', artistName: 'Test Artist', duration: 200, syncedLyrics: '[00:01.00]First line here\n[00:40.00]Second line here' }];
  const { page, ctx, asked, check, soon, step, end } = await session(name, { lyrics, songs: !mobile, mobile, ...(mobile ? { width: 390, height: 844 } : {}) });
  await ctx.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: PLAYER }));
  await ctx.route('https://i.ytimg.com/**', (r) => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#a43"/></svg>' }));
  await ctx.route('https://www.googleapis.com/youtube/**', (r) => {
    const u = new URL(r.request().url()); if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
    calls.push(`${u.pathname.split('/').pop()} ${u.searchParams.get('q') ?? u.searchParams.get('chart') ?? 'ids'}`);
    if (r.request().headers()['x-goog-api-key'] !== KEY) return r.fulfill({ status: 400, headers: cors, json: { error: { details: [{ reason: 'API_KEY_INVALID' }] } } });
    if (u.searchParams.get('q') === 'too many') return r.fulfill({ status: 403, headers: cors, json: { error: { errors: [{ reason: 'quotaExceeded' }] } } });
    return r.fulfill({ headers: cors, json: { items: u.pathname.endsWith('search') ? [2, 1, 9, 3].map((n) => ({ id: { videoId: `vid${n}` } })) : (u.searchParams.get('id')?.split(',') ?? ['vid4', 'vid5']).map((id) => video(+id.slice(3))) } });
  });
  const go = (s) => page.evaluate((x) => { location.hash = x; }, s), log = () => page.evaluate(() => window.ytLog ?? []);
  await step('set up', async () => {
    await go('search'); await page.getByRole('combobox').fill('night'); check('asks to connect Spotify, the default', await soon(() => page.locator('.notice').getByRole('button', { name: 'Connect Spotify' }).isVisible()));
    await go('preferences'); await page.locator('.page.settings').waitFor(); await page.locator('label', { has: page.getByRole('radio', { name: 'YouTube', exact: true }) }).last().click();
    check('choosing YouTube opens its setup', await soon(() => page.getByRole('heading', { name: 'Set up YouTube' }).isVisible()));
    await page.getByLabel('API key').fill('AIza' + 'y'.repeat(35)); await page.getByRole('button', { name: 'Save key' }).click(); check('wrong key is explained', await soon(() => page.getByText("YouTube doesn't know that API key").isVisible()));
    await page.getByLabel('API key').fill(KEY); await page.getByRole('button', { name: 'Save key' }).click(); check('good key goes to search', await soon(() => page.getByRole('combobox').isVisible()));
  });
  await step('search', async () => {
    const box = page.getByRole('combobox'); await box.fill(''); calls.length = 0; await box.pressSequentially('night bus', { delay: 40 });
    const row = page.locator('[aria-label="YouTube results"] .tracks li'); check('results appear by themselves', await soon(async () => (await row.count()) === 3, 4000), await row.count());
    check('one search for all that typing', calls.filter((c) => c.startsWith('search')).length === 1, calls);
    check('YouTube order and titles are kept', (await row.first().locator('.tr-title').textContent()).startsWith('Test Artist - Night Bus 2 (Official Video)'), await row.allInnerTexts());
    if (!mobile) await page.screenshot({ path: '/tmp/y-search.png' });
    await row.nth(1).locator('.tr-play').click(); check('plays in YouTube\'s player', await soon(async () => (await log()).includes('load vid1')), await log());
    check('shows as playing', await soon(async () => /Pause/.test(await page.locator('.dock .play').getAttribute('aria-label'))));
  });
  await step('video', async () => {
    const seen = async () => page.evaluate(() => { const b = document.querySelector('.fake-yt').getBoundingClientRect(), pts = [[.03, .05], [.5, .5], [.97, .05], [.03, .95], [.97, .95]].map(([x, y]) => document.elementFromPoint(b.x + b.width * x, b.y + b.height * y)?.className); return { w: b.width, h: b.height, ok: b.x >= 0 && b.y >= 0 && b.right <= innerWidth + .5 && b.bottom <= innerHeight && pts.every((c) => c === 'fake-yt'), pts }; });
    const free = async (what) => { await page.waitForTimeout(350); const s = await seen(); check(`video is big enough and uncovered: ${what}`, s.ok && s.w >= 200 && s.h >= 200, s); };
    check('library stays free of videos', (await page.locator('.main h2', { hasText: 'Your Library' }).count()) === 0 || (await page.locator('.main .tracks').count()) === 1, await page.locator('.main .tracks').count()); await free('normal'); await page.screenshot({ path: `/tmp/y-${name}.png` });
    if (!mobile) { check('synced lyrics beside the video', await soon(() => page.locator('.stage .ly', { hasText: 'First line here' }).isVisible()), asked.slice(-3)); check('looked up by artist and title', asked.some((a) => a.artist_name === 'Test Artist' && a.track_name === 'Night Bus 1'), asked); }
    await page.locator('.dock-text').first().click(); await free('big player'); if (!mobile) await page.getByRole('tab', { name: 'Lyrics' }).first().click(); else await page.getByRole('tab', { name: 'Lyrics' }).click();
    check('lyrics view follows the video', await soon(() => page.locator('.overlay .ly.on', { hasText: 'First line here' }).isVisible(), 4000)); await free('lyrics view'); await page.screenshot({ path: `/tmp/y-${name}-lyrics.png` });
    await page.keyboard.press('Escape'); await page.locator('[aria-label="YouTube results"] .tracks li').first().getByRole('button', { name: /^More for/ }).click(); await free('menu');
    await page.getByRole('menuitem', { name: 'Edit lyrics' }).click(); check('dialog and its shade leave the video clear', await page.evaluate(() => { const v = document.querySelector('.stage').getBoundingClientRect(), d = document.querySelector('dialog'), r = d.getBoundingClientRect(), b = getComputedStyle(d, '::backdrop'); return v.width < innerWidth ? r.right <= v.left && parseFloat(b.right) >= v.width - 1 : r.top >= v.bottom && parseFloat(b.top) >= v.bottom - 1; })); await page.screenshot({ path: `/tmp/y-${name}-dialog.png` }); await page.keyboard.press('Escape');
  });
  await step('controls', async () => {
    await page.locator('.dock .play').click(); check('pause', await soon(async () => (await log()).at(-1) === 'pause')); await page.locator('.dock .play').click(); check('resume', await soon(async () => (await log()).at(-1) === 'play'));
    // Hiding the window.
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); }); check('pauses when hidden', await soon(async () => (await log()).at(-1) === 'pause'));
    await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }); check('carries on when back', await soon(async () => (await log()).at(-1) === 'play'));
    await page.locator('.dock').getByRole('button', { name: 'Next' }).click(); check('next song', await soon(async () => (await log()).at(-1) === 'load vid3'), await log());
    await page.locator('.dock .like').first().click(); await go('liked'); check('likes work', await soon(async () => (await page.locator('.main .tracks li').count()) === 1));
  });
  await step('rest', async () => {
    await go('search'); const box = page.getByRole('combobox'); await box.fill('too many'); await box.press('Enter'); check('daily limit is explained', await soon(() => page.getByText('YouTube allows 100 a day').isVisible(), 4000));
    await go('home'); check('home shows YouTube music', await soon(() => page.getByRole('heading', { name: 'Popular music on YouTube' }).isVisible())); if (!mobile) await page.screenshot({ path: '/tmp/y-home.png' });
    if (!mobile) { await go('library'); await page.locator('.main .tracks li', { hasText: 'Slow Comet' }).locator('.tr-play').click(); check('own files take over and the video goes', await soon(async () => (await page.locator('.stage').count()) === 0 && (await page.evaluate(() => window.ytGone === true)))); await page.locator('.dock').getByRole('button', { name: 'Pause' }).click();
      await go('liked'); await page.locator('.main .tr-play').first().click(); await soon(async () => (await page.locator('.stage').count()) === 1); }
    await go('preferences'); await page.locator('.page.settings').waitFor(); await page.locator('label', { has: page.getByRole('radio', { name: 'Spotify', exact: true }) }).last().click();
    check('switching to Spotify stops YouTube', await soon(async () => (await page.locator('.stage').count()) === 0));
    if (!mobile) { await go('liked'); await page.locator('.main .tr-play').first().click(); check('YouTube songs explain why they rest', await soon(() => page.getByText('YouTube is off while Spotify is your main source').isVisible())); }
  });
  await end(); if (process.exitCode) console.log(calls.slice(-5));
}
