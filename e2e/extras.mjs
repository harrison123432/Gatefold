import { session } from './helpers.mjs';
const { page, check, soon, step, nav, end, ctx } = await session('extras');
const title = () => page.locator('.dock-text b').innerText(), rows = () => page.locator('.queue-side .q-row:not(.on)').count();
await step('station', async () => {
  await page.locator('.station-play').click();
  check('station starts', await soon(async () => (await page.locator('.dock .play').getAttribute('aria-label')) === 'Pause', 12000));
  await page.locator('.dock').getByRole('button', { name: 'Queue' }).click(); check('station lines up songs', await soon(async () => (await rows()) >= 4));
  const seen = [await title()]; for (let i = 0; i < 5; i++) { await page.locator('.dock').getByRole('button', { name: 'Next' }).click(); await soon(async () => (await title()) !== seen.at(-1)); seen.push(await title()); }
  check('station keeps going without repeats', new Set(seen).size === 6 && await soon(async () => (await rows()) >= 4), seen);
  await page.locator('.station').getByText('New to me').click(); check('changing the mix refills the queue', await soon(async () => (await rows()) >= 4));
  await page.getByRole('button', { name: 'Close' }).first().click();
  await nav('Your Library'); await page.getByRole('tab', { name: 'Songs' }).click().catch(() => {}); await page.locator('.tracks li:not(.on) .tr-play').first().click(); await nav('Home');
  check('playing something else ends the station', await soon(() => page.getByText('Music that keeps going').isVisible()));
});
await step('full screen', async () => {
  await page.locator('.dock').getByRole('button', { name: 'Lyrics' }).click(); await page.locator('.overlay').waitFor();
  await page.getByRole('button', { name: 'Lyrics style' }).click(); await page.locator('.ov-style select').first().selectOption('karaoke'); await page.locator('.ov-style').getByRole('button', { name: 'Close' }).click();
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight'); // past the intro
  check('syllables stay in one word', await soon(() => page.locator('.ly-group').evaluateAll((g) => g.some((x) => x.children.length > 1)), 15000));
  await page.keyboard.press('f'); check('F fills the screen', await soon(() => page.evaluate(() => !!document.fullscreenElement)));
  check('controls hide when idle', await soon(() => page.locator('.overlay.idle').count(), 5000)); await page.mouse.move(300, 300); check('controls come back', await soon(async () => !(await page.locator('.overlay.idle').count())));
  await page.keyboard.press('f'); check('F leaves full screen', await soon(() => page.evaluate(() => !document.fullscreenElement))); await page.keyboard.press('Escape');
});
await step('mini player', async () => {
  const b = page.locator('.dock').getByRole('button', { name: 'Mini player' });
  if (await b.count()) { const [w] = await Promise.all([ctx.waitForEvent('page', { timeout: 4000 }).catch(() => null), b.click()]); if (w) check('mini player opens in Chrome', await soon(() => w.locator('.app.mini').count())); else console.log('NOTE [extras] floating windows are not available in this test browser'); if (w) await w.close(); }
});
await step('languages', async () => {
  for (const [name, home] of [['Português', 'Início'], ['Italiano', 'Cerca'], ['Nederlands', 'Zoeken'], ['Polski', 'Szukaj'], ['Türkçe', 'Ana sayfa'], ['Українська', 'Пошук'], ['日本語', '検索'], ['English', 'Search']]) {
    await page.locator('.sidebar .nav').last().click(); await page.locator('.set select').first().selectOption({ label: name });
    check(`${name} is shown`, await soon(() => page.locator('.sidebar .nav', { hasText: home }).count()));
    if (await page.locator('.sidebar .nav span').evaluateAll((l) => l.some((x) => x.scrollWidth > x.clientWidth + 1))) check(`${name} fits the sidebar`, false);
  }
});
await end();
