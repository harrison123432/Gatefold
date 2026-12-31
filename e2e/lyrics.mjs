import { session } from './helpers.mjs';
const { page, check, soon, step, css, nav, tab, frames, end } = await session('lyrics');
await nav('Your Library'); await page.getByRole('button', { name: /^Play Condensation/ }).click(); await page.waitForFunction(() => document.querySelector('.dock .time').innerText !== '0:00');
await page.locator('.dock').getByLabel('Lyrics').click(); const on = () => page.locator('.ly.on').innerText().catch(() => '');
await step('sync', async () => {
  await page.getByRole('button', { name: 'By noon it ran to the sill' }).click(); await page.waitForTimeout(500); check('clicking a line jumps there', (await on()) === 'By noon it ran to the sill', await on());
  const top = await page.locator('.ly-box').evaluate((e) => e.scrollTop); await page.waitForTimeout(5600); check('moves on by itself', (await on()).startsWith('You said'), await on()); check('scrolls by itself', (await page.locator('.ly-box').evaluate((e) => e.scrollTop)) > top);
  const y = await page.locator('.ly.on').evaluate((e) => { const b = e.closest('.ly-box').getBoundingClientRect(), r = e.getBoundingClientRect(); return (r.top - b.top) / b.height; }); check('current line stays in view', y > 0.2 && y < 0.55, y);
  await page.locator('.ly-box').hover(); await page.mouse.wheel(0, 500); check('manual scroll offers a way back', await soon(() => page.getByRole('button', { name: 'Back to current line' }).isVisible())); await page.getByRole('button', { name: 'Back to current line' }).click();
});
await step('styles', async () => {
  await page.getByLabel('Lyrics style').first().click(); const sel = page.locator('.ov-style .field', { hasText: 'Animation style' }).locator('select');
  for (const s of ['karaoke', 'glow', 'slide', 'typewriter', 'minimal', 'fade']) {
    await sel.selectOption(s); await page.locator('.ov-style').getByLabel('Close').click(); await page.getByRole('button', { name: 'Everything warm leaves a mark on the pane' }).click({ timeout: 4000 }).catch(() => page.locator('.ly', { hasText: 'Everything warm' }).dispatchEvent('click')); await page.waitForTimeout(1700);
    const r = await page.evaluate(() => { const l = document.querySelector('.ly.on'), w = [...l.querySelectorAll('.ly-word')]; return { k: w.filter((x) => x.classList.contains('k')).length, tw: w.filter((x) => x.classList.contains('tw')).length, p: w.map((x) => parseFloat(x.style.getPropertyValue('--p'))), glow: getComputedStyle(l).textShadow, slide: !!l.closest('.slide'), ms: getComputedStyle(l).transitionDuration }; });
    const partial = r.p.some((x) => x === 100) && r.p.some((x) => x === 0);
    check(s, { karaoke: r.k > 0 && partial, glow: / 28px/.test(r.glow), slide: r.slide, typewriter: r.tw > 0 && partial, minimal: r.ms.startsWith('0s') && !r.k, fade: r.ms.startsWith('0.45') }[s], r);
    await page.screenshot({ path: `/tmp/ly-${s}.png` }); await page.getByLabel('Lyrics style').first().click();
  }
  await sel.selectOption('custom'); check('custom shows its own switches', await page.locator('.ov-style').getByRole('switch', { name: 'Typewriter' }).isVisible()); await page.locator('.ov-style').getByLabel('Font size').fill('50'); check('font size', (await css('.ly', 'font-size')) === '50px'); await page.locator('.ov-style').getByText('Centre', { exact: true }).click(); check('alignment', (await css('.ly', 'text-align')) === 'center');
});
await step('song change', async () => { const bg = () => css('.overlay > .backdrop .bg-layer:last-child .bg-grad', 'background-image'); const a = await bg(); await page.keyboard.press('Escape'); await page.locator('.ov-mini').getByLabel('Next', { exact: true }).click(); await page.waitForTimeout(3000); check('background changes colour with the song', (await bg()) !== a); check('new lyrics shown', (await page.locator('.ly').first().innerText()) !== 'I drew your name in the window steam'); });
await step('editing', async () => {
  await page.locator('.ov-actions').getByLabel('More').click(); await page.getByRole('menuitem', { name: 'Edit lyrics' }).click(); await page.getByLabel(/Paste lyrics/).fill('[00:00.00]Brand new line\n[00:40.00]Another'); check('counts lines', await page.getByText('2 timed lines.').isVisible()); await page.getByRole('button', { name: 'Save lyrics' }).click(); check('saved lyrics show', (await on()) === 'Brand new line', await on());
  await page.locator('.ov-actions').getByLabel('More').click(); await page.getByRole('menuitem', { name: 'Edit lyrics' }).click(); await page.getByLabel(/Paste lyrics/).fill('One\nTwo'); await page.getByRole('button', { name: 'Time by tapping' }).click(); await page.waitForTimeout(500); for (let i = 0; i < 2; i++) { await page.getByRole('button', { name: /This line starts now/ }).click(); await page.waitForTimeout(700); } check('tapping makes timings', /^\[00:0\d\.\d\d\]One\n\[00:0\d\.\d\d\]Two$/.test(await page.getByLabel(/Paste lyrics/).inputValue())); await page.getByRole('button', { name: 'Use original' }).click(); check('original lyrics return', (await page.locator('.ly').count()) > 5);
});
await step('covered backdrop rests', async () => { await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.locator('.overlay').waitFor({ state: 'detached' }); await nav('Appearance Studio'); await page.locator('.profile', { hasText: 'Arctic' }).getByRole('button', { name: 'Apply' }).click(); await page.keyboard.press('l'); await page.waitForTimeout(500); check('only the visible background runs', (await page.locator('.app > .backdrop').getAttribute('data-running')) === 'false' && (await page.locator('.overlay > .backdrop').getAttribute('data-running')) === 'true'); await tab('On now'); await page.waitForTimeout(700); await page.screenshot({ path: '/tmp/arctic-player.png' }); });
await step('settings', async () => { await page.keyboard.press('Escape'); await nav('Settings'); await page.locator('.field', { hasText: 'Language' }).locator('select').selectOption({ label: 'Español' }); check('language', await page.locator('.sidebar').getByText('Inicio').isVisible()); await page.locator('.field', { hasText: 'Idioma' }).or(page.locator('.field', { hasText: 'Language' })).locator('select').selectOption({ label: 'English' });
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Back up settings' }).click()]); await d.saveAs('/tmp/backup.json'); await page.locator('.field', { hasText: 'Active profile' }).getByText('Sunset').click(); await page.getByLabel('Crossfade').fill('5');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Restore settings' }).click()]); await fc.setFiles('/tmp/backup.json'); await page.getByRole('button', { name: 'Restore', exact: true }).click(); check('backup restores look and settings', (await css('.app', '--accent')) === '#6fd3ff' && (await page.getByLabel('Crossfade').inputValue()) === '0');
});
await step('crossfade', async () => {
  await page.getByLabel('Crossfade').fill('4'); const seek = page.locator('.dock input[aria-label=Seek]'), song = () => page.locator('.dock-text b').innerText(), was = await song();
  if (!(await page.locator('.dock .lucide-pause').count())) await page.locator('.dock .play').click();
  // Lands about six seconds before the end, in one drag.
  await seek.focus(); await page.keyboard.down('End'); for (let i = 0; i < 60; i++) await page.keyboard.down('ArrowLeft'); await page.keyboard.up('ArrowLeft');
  const left = () => page.evaluate(() => { const [a, b] = [...document.querySelectorAll('.dock .time')].map((e) => { const [m, x] = e.innerText.split(':'); return +m * 60 + +x; }); return b - a; });
  check('sought near the end', (await left()) >= 4 && (await song()) === was, await left()); const t = Date.now(); check('next song starts early', (await soon(async () => (await song()) !== was, 6000)) && Date.now() - t < 4500, Date.now() - t);
});
await end();
