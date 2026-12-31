import { execSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { session } from './helpers.mjs';
const entry = (o) => ({ id: Math.round(o.duration * 100), trackName: 'Night Bus', artistName: 'Test Artist', albumName: 'Test Album', plainLyrics: 'Rolling along\nHome again', syncedLyrics: '[00:01.00]Rolling along\n[00:04.00]Home again', ...o });
const lyrics = (q) => (/night bus/i.test(q.q ?? q.track_name) ? [entry({ duration: 200 }), entry({ duration: 8 })] : /other/i.test(q.q ?? '') ? [entry({ duration: 8, trackName: 'Other words', syncedLyrics: '[00:01.00]Chosen by hand' })] : []);
const { page, check, soon, step, nav, seconds, end, asked } = await session('words', { songs: false, lyrics });
const dir = mkdtempSync('/tmp/gf-'), ff = (a) => execSync(`ffmpeg -loglevel error -y ${a}`);
ff(`-f lavfi -i sine=440:d=8 -metadata title="Night Bus (Official Audio)" -metadata artist="Test Artist feat. Someone" ${dir}/a.mp3`); ff(`-f lavfi -i sine=550:d=8 "${dir}/Wave Maker - Plain Wave.wav"`);
writeFileSync(`${dir}/Wave Maker - Plain Wave.lrc`, '[00:00.50]Paper boats\n[00:03.00]Down the drain'); writeFileSync(`${dir}/Nobody.lrc`, '[00:01.00]Hm');
const add = async (button, files) => { const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: button }).first().click()]); await fc.setFiles(files.map((f) => `${dir}/${f}`)); };
const chip = (n) => page.locator('.chips .chip', { hasText: n });
await step('first run', async () => {
  check('no songs of its own', await page.getByRole('heading', { name: 'Add your music' }).isVisible() && !(await page.locator('.tile, .onnow').count()));
  for (const n of ['Lyrics', 'Search', 'Your Library', 'Playlists']) { await nav(n); check(`${n} works while empty`, await page.locator('main h1').count() === 1); } await nav('Home');
});
await step('automatic lyrics', async () => {
  await add('Add music', ['a.mp3', 'Wave Maker - Plain Wave.wav']); check('says what it found', await soon(() => page.getByText('Found lyrics for 1 song.').isVisible(), 10000));
  check('asks with tidy names', asked[0]?.track_name === 'Night Bus' && asked[0]?.artist_name === 'Test Artist', asked[0]); check('sends only title and artist', asked.every((q) => Object.keys(q).every((k) => ['track_name', 'artist_name', 'q'].includes(k))));
  await nav('Your Library'); check('marks songs that have synced lyrics', await page.locator('.tracks li', { hasText: 'Night Bus' }).locator('.has-ly').count() === 1 && await page.locator('.tracks li', { hasText: 'Plain Wave' }).locator('.has-ly').count() === 0);
  await nav('Lyrics'); check('counts what is there', await chip('Line by line 1').isVisible() && await chip('Missing 1').isVisible());
});
await step('lyric files on their own', async () => {
  await add('Add LRC files', ['Wave Maker - Plain Wave.lrc', 'Nobody.lrc']); check('matched to the right song', await soon(() => page.getByText('Lyrics added to 1 song.').isVisible())); check('explains the one it could not match', await page.getByText('No song matches Nobody.lrc').isVisible()); check('nothing missing now', await chip('Line by line 2').isVisible());
});
await step('search by words', async () => {
  await page.getByLabel('Search by lyrics').fill('down the drain'); const hit = page.locator('.ly-hits button'); await hit.waitFor(); check('finds the song', (await hit.innerText()).includes('Plain Wave')); await page.screenshot({ path: '/tmp/w-search.png' }); await hit.click();
  check('plays from those words', await soon(async () => (await page.locator('.ly.on').innerText().catch(() => '')) === 'Down the drain')); await page.keyboard.press('Escape');
  await nav('Search'); await page.getByRole('combobox').fill('rolling along'); check('main search finds words too', await soon(() => page.locator('.ly-hits', { hasText: 'Night Bus' }).isVisible()));
});
await step('choosing by hand', async () => {
  await nav('Lyrics'); await page.getByLabel(/^More for Night Bus/).click(); await page.getByRole('menuitem', { name: 'Find lyrics' }).click(); await page.locator('.found button').first().waitFor();
  check('best length comes first', (await page.locator('.found button').first().innerText()).includes('0:08 ✓')); await page.screenshot({ path: '/tmp/w-find.png' });
  await page.getByLabel('Artist and title').fill('other'); await page.keyboard.press('Enter'); await page.locator('.found button', { hasText: 'Other words' }).click(); check('fills the editor', (await page.getByLabel(/Paste lyrics/).inputValue()) === '[00:01.00]Chosen by hand');
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save LRC file' }).click()]); await d.saveAs(`${dir}/out.lrc`); check('saves an LRC file', readFileSync(`${dir}/out.lrc`, 'utf8').includes('[ar:Test Artist feat. Someone]') && readFileSync(`${dir}/out.lrc`, 'utf8').includes('[00:01.00]Chosen by hand'), d.suggestedFilename()); await page.screenshot({ path: '/tmp/w-edit.png' });
  await page.getByLabel(/Paste lyrics/).fill('Water falls'); await page.getByRole('button', { name: 'Time each syllable' }).click(); await page.waitForTimeout(400); check('starts on the first syllable', (await page.locator('.sync-line .now').innerText()).trim() === 'Wa');
  for (let i = 0; i < 3; i++) { await page.getByRole('button', { name: /This part starts now/ }).click(); await page.waitForTimeout(300); } check('writes syllable times', /^\[00:0\d\.\d\d\]<[\d:.]+>Wa<[\d:.]+>ter <[\d:.]+>falls$/.test(await page.getByLabel(/Paste lyrics/).inputValue()), await page.getByLabel(/Paste lyrics/).inputValue());
  await page.getByRole('button', { name: 'Save lyrics' }).click(); check('counted as word by word', await soon(() => chip('Word by word 1').isVisible())); await page.waitForTimeout(400); await page.screenshot({ path: '/tmp/w-screen.png' });
});
await step('upgrading from 1.1', async () => {
  await page.waitForTimeout(600);
  await page.evaluate(() => new Promise((ok) => { const r = indexedDB.open('gatefold'); r.onsuccess = () => { const s = r.result.transaction('kv', 'readwrite').objectStore('kv'), q = s.get('library'); q.onsuccess = () => { const l = q.result, mine = l.recent[0].id; s.put({ ...l, liked: ['demo:slow-comet', mine], playlists: [{ id: 'p', name: 'Old list', description: '', trackIds: ['demo:slow-comet', mine], createdAt: 1 }], hiddenDemo: false, demoSince: 1 }, 'library'); s.put({ queue: ['demo:slow-comet', mine], natural: ['demo:slow-comet', mine], index: 0, time: 5, volume: 80 }, 'player'); s.transaction.oncomplete = () => { window.onpagehide = null; ok(); }; }; }; }));
  await page.reload(); await page.locator('.app').waitFor(); await nav('Your Library'); check('own songs are still there', await page.locator('.tracks li').count() === 2); await nav('Liked Songs'); check('likes keep only own songs', await page.locator('.tracks li').count() === 1); await page.locator('.side-list', { hasText: 'Old list' }).click(); check('playlists keep only own songs', await page.locator('.tracks li').count() === 1); check('nothing missing is queued', await page.getByText('Nothing playing').isVisible());
  await page.locator('.tracks .tr-play').first().click(); check('own songs still play', await soon(async () => (await seconds()) >= 1));
});
await end();
