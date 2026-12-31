import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { session } from './helpers.mjs';
const { page, check, soon, step, css, nav, tab, frames, end } = await session('looks');
const upload = async (click, file) => { const [fc] = await Promise.all([page.waitForEvent('filechooser'), click()]); await fc.setFiles(file); };
const moving = async () => { const a = await frames(); await page.waitForTimeout(500); return (await frames()) - a; };
await nav('Appearance Studio');
for (const [n, bg, accent] of [['Arctic', '#071525', '#6fd3ff'], ['Minimal', '#1c1c1c', '#e6e6e6'], ['Sunset', '#250b16', '#ff8a4c'], ['Midnight', '#0b0b0e', '#a78bfa']]) await step(n, async () => {
  await page.locator('.profile', { hasText: n }).getByRole('button', { name: 'Apply' }).click(); await page.waitForTimeout(900);
  check(`${n} applies everywhere`, (await css('.app', '--bg')) === bg && (await css('.app', '--accent')) === accent);
  await page.screenshot({ path: `/tmp/s-${n}.png` }); await nav('Home'); await page.waitForTimeout(500); await page.screenshot({ path: `/tmp/h-${n}.png` }); await nav('Appearance Studio');
});
await step('colours', async () => {
  await tab('Colours'); await page.getByRole('button', { name: /^Accent/ }).click(); await page.getByLabel('HEX').fill('#00ff88'); check('HEX updates the app', (await css('.app', '--accent')) === '#00ff88'); check('preview follows', (await css('.studio-preview .preview', '--accent')) === '#00ff88');
  await page.getByLabel('Accent red value').fill('255'); check('RGB updates the app', (await css('.app', '--accent')) === '#ffff88');
  await page.getByLabel('Undo').click(); check('undo', (await css('.app', '--accent')) !== '#ffff88'); await page.getByLabel('Redo').click(); check('redo', (await css('.app', '--accent')) === '#ffff88');
  await page.getByRole('button', { name: /^Text/ }).first().click(); await page.getByLabel('HEX').last().fill('#222222'); check('warns about contrast', await page.getByText(/^Text is hard to read/).isVisible()); await page.getByRole('button', { name: 'Fix it' }).first().click(); check('fixes contrast', !(await page.getByText(/^Text is hard to read/).isVisible()));
  await page.getByRole('button', { name: 'Reset to default' }).click(); await page.getByRole('menuitem', { name: /Reset everything/ }).click(); check('reset restores the starter profile', (await css('.app', '--accent')) === '#a78bfa');
});
await step('interface', async () => {
  await tab('Interface'); await page.getByLabel('Corner radius').fill('0'); check('radius', (await css('.app', '--radius')) === '0px'); await page.getByText('Compact', { exact: true }).click(); check('density', (await css('.app', '--row')) === '46px');
  await tab('Sidebar and player'); await page.getByText('Right', { exact: true }).click(); const x = await page.locator('.sidebar').evaluate((e) => e.getBoundingClientRect().left); check('sidebar moves right', x > 900, x); await page.getByLabel('Collapse to icons').check(); check('sidebar collapses', await soon(async () => (await page.locator('.sidebar').evaluate((e) => e.offsetWidth)) < 90));
  await page.getByText('Top bar', { exact: true }).click(); check('player moves to the top', await soon(async () => (await page.locator('.dock').evaluate((e) => e.getBoundingClientRect().top)) === 0));
  await page.getByRole('button', { name: 'Reset to default' }).click(); await page.getByRole('menuitem', { name: /Reset everything/ }).click();
});
await step('animation', async () => {
  await tab('Background'); await page.locator('.studio-controls select').nth(0).selectOption('app'); const effect = page.locator('.field', { hasText: 'Animation' }).locator('select').first();
  for (const e of ['aurora', 'particles', 'ribbons', 'visualiser']) { await effect.selectOption(e); const sw = page.getByLabel('Animate this background'); await sw.check(); const on = await moving(); await sw.uncheck(); check(`${e} runs when on, stops fully when off`, on > 5 && await soon(async () => !(await moving())), on); }
  await page.getByRole('button', { name: 'Ember' }).click(); await effect.selectOption('flow'); await page.getByLabel('Animate this background').check(); const m = () => page.locator('.app > .backdrop .moving').count(); check('moving gradient on', (await m()) === 1); await page.getByLabel('Animate this background').uncheck(); check('moving gradient off leaves a still', (await m()) === 0 && (await page.locator('.app > .backdrop .bg-grad').count()) === 1);
  await effect.selectOption('particles'); await page.getByLabel('Animate this background').check(); await tab('Animation'); await page.getByLabel('Background animations').uncheck(); check('master switch stops everything', await soon(async () => !(await moving()))); await page.getByLabel('Background animations').check(); check('and starts it again', (await moving()) > 5);
  await nav('Settings'); await page.locator('.field', { hasText: 'Reduced motion' }).getByText('On', { exact: true }).click(); check('reduced motion stops everything', await soon(async () => !(await moving()))); await page.locator('.field', { hasText: 'Reduced motion' }).getByText('Off', { exact: true }).click(); await nav('Appearance Studio');
});
await step('uploads', async () => {
  execSync('ffmpeg -loglevel error -y -f lavfi -i testsrc=s=800x500:d=1 -frames:v 1 /tmp/bg.png'); execSync('ffmpeg -loglevel error -y -f lavfi -i testsrc=s=160x90:d=2 -c:v libvpx /tmp/bg.webm'); writeFileSync('/tmp/fake.png', 'nope');
  await tab('Background'); const up = () => page.getByRole('button', { name: 'Upload image' }).click();
  await upload(up, '/tmp/bg.png'); await page.locator('.app > .backdrop .bg-pic').waitFor(); check('image background shows', (await css('.app > .backdrop .bg-pic', 'background-image')).includes('data:image/jpeg')); await upload(up, '/tmp/fake.png'); check('bad image explained', await soon(() => page.getByText("couldn't be read as a picture").isVisible()));
  await page.locator('.studio-controls select').nth(0).selectOption('home'); await page.getByLabel('Give home its own background').check(); await page.getByRole('button', { name: 'Reef' }).click(); await nav('Home'); await page.waitForTimeout(1200); check('screens can differ', (await css('.app > .backdrop .bg-grad', 'background-image')).includes('4, 34, 43')); await nav('Appearance Studio'); await page.waitForTimeout(1200); check('others keep theirs', (await page.locator('.app > .backdrop .bg-pic').count()) === 1);
});
let file = '';
await step('export and import', async () => {
  await page.getByRole('button', { name: 'Export Profile' }).click(); await page.getByLabel('Profile name').fill('Midnight Purple'); await page.getByLabel('Description (optional)').fill('A test look'); await page.getByLabel('Creator name (optional)').fill('Tester');
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export', exact: true }).click()]); check('file name', d.suggestedFilename() === 'Midnight-Purple.theme.json', d.suggestedFilename()); file = '/tmp/Midnight-Purple.theme.json'; await d.saveAs(file);
  const j = JSON.parse(readFileSync(file)); check('file holds the look', j.format === 'gatefold-theme' && j.creator === 'Tester' && j.theme.backgrounds.app.image.startsWith('data:image/jpeg'));
  j.name = 'From a friend'; j.theme.colors.accent = '#12c2e9'; j.theme.colors.text = 'javascript:alert(1)'; j.theme.script = '<img src=x onerror=alert(1)>'; j.description = '<b onclick=alert(1)>hi</b>'; writeFileSync('/tmp/friend.theme.json', JSON.stringify(j)); writeFileSync('/tmp/bad.json', '{oops');
  await tab('Profiles'); const imp = () => page.getByRole('button', { name: 'Import Profile' }).click(); await upload(imp, '/tmp/bad.json'); check('bad file explained', await soon(() => page.getByText("isn't valid JSON").isVisible()));
  await upload(imp, '/tmp/friend.theme.json'); await page.getByRole('dialog').waitFor(); check('warns about unsupported settings', await page.getByText("2 settings couldn't be used").isVisible()); check('text shown as text, not markup', (await page.locator('dialog b[onclick]').count()) === 0); check('nothing changes before applying', (await css('.app', '--accent')) === '#a78bfa'); check('preview shows the import', (await css('dialog .preview', '--accent')) === '#12c2e9'); await page.screenshot({ path: '/tmp/import.png' });
  await page.getByRole('button', { name: 'Try full size' }).click(); check('full-size trial', (await css('.app', '--accent')) === '#12c2e9'); await page.locator('.trying').getByRole('button', { name: 'Cancel' }).click(); check('trial cancelled', (await css('.app', '--accent')) === '#a78bfa');
  await upload(imp, '/tmp/friend.theme.json'); await page.getByRole('dialog').getByRole('button', { name: 'Apply Profile' }).click(); check('applied', (await css('.app', '--accent')) === '#12c2e9' && (await page.locator('.profile.on', { hasText: 'From a friend' }).isVisible()));
});
await step('managing profiles', async () => {
  const more = (n, a) => page.getByLabel(`More for ${n}`, { exact: true }).click().then(() => page.getByRole('menuitem', { name: a }).click());
  await more('From a friend', 'Rename'); await page.getByRole('dialog').getByLabel('Name').fill('Renamed'); await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click(); check('rename', await page.getByLabel('More for Renamed', { exact: true }).isVisible());
  await more('Renamed', 'Duplicate'); check('duplicate', await page.getByLabel('More for Renamed copy').isVisible()); await more('Renamed copy', 'Delete'); await page.getByRole('button', { name: 'Delete profile' }).click(); check('delete', !(await page.getByLabel('More for Renamed copy').isVisible())); await page.locator('.toast', { hasText: 'Renamed copy deleted' }).getByText('Undo').click(); check('undo delete', await page.getByLabel('More for Renamed copy').isVisible());
  await page.locator('.profile', { hasText: 'Midnight' }).getByRole('button', { name: 'Apply' }).click(); check('starter is unchanged by all the edits', (await css('.app', '--accent')) === '#a78bfa' && (await css('.app', '--radius')) === '14px'); await page.locator('.plain').getByRole('button', { name: 'Restore' }).first().click(); check('restore previous', (await css('.app', '--accent')) === '#12c2e9');
  await page.waitForTimeout(600); await page.reload(); await page.locator('.app').waitFor(); check('look survives a reload', (await css('.app', '--accent')) === '#12c2e9');
});
await end();
