import { execSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { session } from './helpers.mjs';
const { page, check, soon, step, nav, tab, seconds, end } = await session('playback');
const dir = mkdtempSync('/tmp/gf-');
const ff = (a) => execSync(`ffmpeg -loglevel error -y ${a}`);
ff(`-f lavfi -i color=c=orange:s=300x300:d=1 -frames:v 1 ${dir}/c.jpg`);
const meta = (t, n) => `-metadata title="${t}" -metadata artist="Test Artist" -metadata album="Test Album" -metadata genre="Jazz" -metadata track=${n}`;
ff(`-f lavfi -i sine=440:d=8 -i ${dir}/c.jpg -map 0 -map 1 -c:v copy -id3v2_version 3 ${meta('Mp Three', 3)} ${dir}/a.mp3`);
ff(`-f lavfi -i sine=550:d=8 ${meta('Flac Song', 1)} ${dir}/b.flac`);
ff(`-f lavfi -i sine=660:d=8 "${dir}/Wave Maker - Plain Wave.wav"`);
writeFileSync(`${dir}/b.lrc`, '[00:00.50]First line\n[00:03.00]Second line\n[00:05.00]Third line');
writeFileSync(`${dir}/broken.mp3`, 'this is not audio');

await step('navigation', async () => {
  for (const [n, h] of [['Search', 'Search'], ['Your Library', 'Your Library'], ['Playlists', 'Playlists'], ['Liked Songs', 'Liked Songs'], ['Recently Played', 'Recently Played'], ['Downloads', 'Downloads'], ['Settings', 'Settings'], ['Appearance Studio', 'Appearance Studio'], ['Home', 'Good']]) {
    await nav(n); check(`opens ${n}`, (await page.locator('main h1').first().innerText()).startsWith(h));
  }
});
await step('import files', async () => {
  await nav('Your Library');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Add music' }).click()]);
  await fc.setFiles(['a.mp3', 'b.flac', 'Wave Maker - Plain Wave.wav', 'b.lrc', 'broken.mp3'].map((f) => `${dir}/${f}`));
  await page.getByText('3 songs added.').waitFor({ timeout: 15000 });
  check('reports the broken file', await page.getByText(/Couldn't read broken.mp3/).isVisible());
  const row = page.locator('.tracks li', { hasText: 'Mp Three' });
  check('reads MP3 tags', (await row.innerText()).includes('Test Artist') && (await row.innerText()).includes('Test Album'));
  check('reads embedded artwork', (await row.locator('img').getAttribute('src'))?.startsWith('data:image/jpeg'));
  check('uses the filename when there are no tags', await page.locator('.tracks li', { hasText: 'Plain Wave' }).getByText('Wave Maker').isVisible());
});
for (const n of ['Mp Three', 'Flac Song', 'Plain Wave']) await step(`plays ${n}`, async () => {
  await page.getByRole('button', { name: new RegExp(`^Play ${n}`) }).click();
  await page.waitForFunction(() => /0:0[1-9]/.test(document.querySelector('.dock .time').innerText)); check(`plays ${n}`, (await page.locator('.dock-text b').innerText()) === n);
});
await step('transport', async () => {
  await page.getByRole('button', { name: /^Play Flac Song/ }).click(); await page.waitForTimeout(700);
  await page.locator('.dock .play').click(); await page.waitForTimeout(300); const a = await seconds(); await page.waitForTimeout(1300); check('pause holds the position', (await seconds()) === a);
  await page.locator('.dock .play').click(); await page.waitForTimeout(1300); check('play resumes', (await seconds()) > a);
  await page.locator('.dock input[aria-label=Seek]').focus(); await page.keyboard.press('Home'); for (let i = 0; i < 50; i++) await page.keyboard.press('ArrowRight'); await page.waitForTimeout(200); check('seeks', (await seconds()) >= 4, await seconds());
  const now = () => page.locator('.dock-text b').innerText(), was = await now();
  await page.locator('.dock').getByLabel('Next', { exact: true }).click(); await page.waitForTimeout(900); const then = await now(); check('next changes song', then !== was);
  await page.locator('.dock').getByLabel('Previous', { exact: true }).click(); await page.waitForTimeout(500); check('previous goes back', (await now()) === was);
  await page.locator('.dock').getByLabel('Shuffle').click(); check('shuffle turns on', (await page.locator('.dock').getByLabel('Shuffle').getAttribute('aria-pressed')) === 'true'); await page.locator('.dock').getByLabel('Shuffle').click(); check('song kept through shuffle', (await now()) === was);
  await page.locator('.dock').getByLabel(/^Repeat/).click(); await page.locator('.dock').getByLabel(/^Repeat/).click(); check('repeat one', await page.locator('.dock').getByLabel('Repeat: one song').isVisible());
  await page.waitForTimeout(8500); check('repeat one loops the song', (await now()) === was && (await page.locator('.dock .lucide-pause').isVisible()));
  await page.locator('.dock').getByLabel(/^Repeat/).click(); await page.locator('.dock').getByLabel('Mute').click(); check('mute', (await page.locator('.dock').getByLabel('Volume').inputValue()) === '0'); await page.locator('.dock').getByLabel('Mute').click(); check('unmute restores volume', (await page.locator('.dock').getByLabel('Volume').inputValue()) === '80');
  await page.getByRole('button', { name: 'Playback speed' }).click(); await page.getByRole('menuitem', { name: '2×' }).click(); check('speed', (await page.locator('.rate').innerText()) === '2×');
});
await step('playlists, likes and queue', async () => {
  const row = page.locator('.tracks li', { hasText: 'Mp Three' });
  await row.getByLabel('Like').click(); await row.getByLabel('More for Mp Three').click(); await page.getByRole('menuitem', { name: 'Add to playlist' }).click(); await page.getByRole('button', { name: 'New playlist' }).last().click(); await page.getByLabel('Name').fill('My list'); await page.getByRole('button', { name: 'Create' }).click();
  await page.locator('.side-list', { hasText: 'My list' }).click(); check('playlist holds the song', await page.locator('.tracks li', { hasText: 'Mp Three' }).isVisible());
  await nav('Liked Songs'); check('liked song listed', await page.locator('.tracks li', { hasText: 'Mp Three' }).isVisible()); await nav('Recently Played'); check('history listed', (await page.locator('.tracks li').count()) >= 3);
  await page.locator('.dock').getByLabel('Queue').click(); const n = await page.locator('.queue li').count(); await page.locator('.queue li').first().getByLabel(/^Remove/).click(); check('queue remove', (await page.locator('.queue li').count()) === n - 1);
  const first = await page.locator('.queue li b').first().innerText(); await page.locator('.queue .grip').first().focus(); await page.keyboard.press('ArrowDown'); check('queue reorder', (await page.locator('.queue li b').nth(1).innerText()) === first);
  await page.locator('.queue').getByRole('button', { name: 'Clear' }).click(); check('queue clear', (await page.locator('.queue li').count()) === 0); await page.locator('.queue').getByLabel('Close').click();
});
await step('search', async () => {
  await nav('Search'); const box = page.getByRole('combobox'); await box.fill('harb'); await page.locator('.suggest li').first().waitFor(); await box.press('ArrowDown'); await box.press('Enter');
  check('finds songs, artists', (await page.locator('main h2').allInnerTexts()).join().includes('Artists')); await page.getByRole('button', { name: 'My files' }).click(); await box.fill('flac'); await page.locator('.tracks li').first().waitFor(); check('local file filter', (await page.locator('.tracks li').count()) === 1);
  await page.getByRole('button', { name: 'All', exact: true }).click(); await box.fill('zzzz'); check('no results message', await soon(() => page.getByText('No results for').isVisible())); await box.fill(''); check('recent searches', await soon(() => page.getByText('Recent searches').isVisible()));
  await box.fill('love'); await page.getByRole('button', { name: 'Audius online', exact: true }).click(); check('online search answers or explains', await page.locator('.empty, .tracks li').first().waitFor({ timeout: 12000 }).then(() => true, () => false));
});
await step('saved after reload', async () => { await page.waitForTimeout(500); await page.reload(); await page.locator('.app').waitFor(); await nav('Your Library'); check('files kept', await page.locator('.tracks li', { hasText: 'Flac Song' }).isVisible()); await page.getByRole('button', { name: /^Play Mp Three/ }).click(); await page.waitForFunction(() => /0:0[1-9]/.test(document.querySelector('.dock .time').innerText)); check('kept file plays', true); });
await end();
