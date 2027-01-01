// Uploads real videos and watches them, in a desktop browser and then as if on a phone. Needs ffmpeg and Playwright.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startServer } from '../tests/server.ts';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const dir = mkdtempSync(join(tmpdir(), 'matinee-e2e-')), shots = process.env.SHOTS;
const make = (name, seconds, source = 'testsrc2', extra = []) => {
  const f = join(dir, name);
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', `${source}=d=${seconds}:s=640x360:r=24`, '-f', 'lavfi', '-i', `sine=d=${seconds}`, '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', ...extra, f]);
  return f;
};
const film = make('The.Long.Night.2010.1080p.mp4', 40);
const one = make('Harbour.Lights.S01E01.mp4', 6, 'smptehdbars'), two = make('Harbour Lights - s01e02.mp4', 20, 'rgbtestsrc');
const big = make('Snow.mp4', 20, 'testsrc2', ['-vf', 'noise=alls=60:allf=t', '-b:v', '9M', '-maxrate', '9M', '-bufsize', '9M']);
const mkv = make('Old.Film.mkv', 1);
assert(statSync(big).size > 17e6, 'the big file needs two parts');

const server = await startServer(), browser = await chromium.launch();
const step = (s) => console.log(`✓ ${s}`);
const errors = [];
const watchErrors = (p) => p.on('pageerror', (e) => errors.push(e.message)).on('console', (m) => { if (m.type() === 'error' && !/status of (401|403)/.test(m.text())) errors.push(m.text()); });
const time = (p) => p.$eval('video', (v) => v.currentTime);
const until = (p, f, arg) => p.waitForFunction(f, arg, { timeout: 20_000 });
const shot = async (p, name) => { if (shots) await p.screenshot({ path: join(shots, `${name}.png`) }); };
const fits = async (p, where) => assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${where} is wider than the screen`);
try {
  const laptop = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage(); watchErrors(laptop);
  await laptop.goto(server.url);
  await shot(laptop, 'login');
  await laptop.getByRole('button', { name: 'Make a new profile' }).click();
  await laptop.getByLabel('Username').fill('Sam');
  await laptop.getByLabel('Password').fill('long enough');
  await laptop.getByLabel('Invite code').fill('wrong');
  await laptop.getByRole('button', { name: 'Make profile' }).click();
  await laptop.getByText('invite code isn’t right').waitFor();
  await laptop.getByLabel('Invite code').fill('let-me-in');
  await laptop.getByRole('button', { name: 'Make profile' }).click();
  await laptop.getByText('Nothing here yet').waitFor();
  step('a profile needs the right invite code');

  await laptop.getByRole('link', { name: 'Add videos' }).first().click();
  const picker = laptop.locator('input[type=file]');
  await picker.setInputFiles([film, one, two, mkv]);
  await laptop.getByText('Needs converting').waitFor();
  assert.equal(await laptop.getByLabel('Title').inputValue(), 'The Long Night (2010)');
  await shot(laptop, 'upload');
  await laptop.getByRole('button', { name: 'Upload 3 videos' }).click();
  await until(laptop, () => document.querySelectorAll('.jobs .done').length === 3);
  step('three videos upload, and an MKV is turned away');

  await laptop.route('**/parts/2', () => { /* never answered, like a lost connection */ });
  await picker.setInputFiles(big);
  await laptop.getByRole('button', { name: 'Upload 1 video' }).click();
  await until(laptop, () => document.querySelector('.jobs .uploading progress')?.value > 0);
  laptop.once('dialog', (d) => void d.accept());
  await laptop.reload();
  await laptop.unroute('**/parts/2');
  const sent = [];
  laptop.on('request', (r) => { const m = /parts\/(\d+)/.exec(r.url()); if (m) sent.push(m[1]); });
  await picker.setInputFiles(big);
  await laptop.getByRole('button', { name: 'Upload 1 video' }).click();
  await until(laptop, () => document.querySelectorAll('.jobs .done').length === 1);
  assert.deepEqual(sent, ['2']);
  step('an interrupted upload carries on from where it stopped');

  await laptop.getByRole('link', { name: 'Matinee' }).click();
  await until(laptop, () => { const i = [...document.images]; return i.length === 3 && i.every((x) => x.naturalWidth > 0); });
  await laptop.getByRole('link', { name: /The Long Night/ }).click();
  await laptop.getByRole('link', { name: 'Play' }).click();
  await until(laptop, () => document.querySelector('video')?.currentTime > 1);
  await laptop.$eval('video', (v) => { v.currentTime = 25; });
  await until(laptop, () => document.querySelector('video')?.currentTime > 26);
  await shot(laptop, 'player');
  await laptop.getByRole('link', { name: '← Back' }).click();
  await laptop.getByText(/0:2\d of 0:40/).waitFor();
  step('a film plays and seeks, and its place is saved on leaving');

  const phone = await (await browser.newContext({ ...devices['iPhone 15'] })).newPage(); watchErrors(phone);
  await phone.goto(server.url);
  await fits(phone, 'Log in');
  await phone.getByLabel('Username').fill('sam');
  await phone.getByLabel('Password').fill('long enough');
  await phone.getByRole('button', { name: 'Log in' }).click();
  await phone.getByText('Continue watching').waitFor();
  await until(phone, () => [...document.images].every((x) => x.naturalWidth > 0));
  await fits(phone, 'Home'); await shot(phone, 'phone-home');
  await phone.locator('.row a').first().click();
  await until(phone, () => document.querySelector('video')?.currentTime >= 25);
  assert(await time(phone) < 32, 'the phone carries on from the same place');
  step('a second device carries on from the same place');

  // Leaving before the video has loaded must not lose the place.
  await phone.getByRole('link', { name: '← Back' }).click();
  await phone.getByText(/0:[23]\d of 0:40/).waitFor();
  await phone.route('**/video', (r) => setTimeout(() => void r.abort().catch(() => {}), 3000));
  await phone.getByRole('link', { name: 'Resume' }).click();
  await phone.getByRole('link', { name: '← Back' }).click();
  await phone.getByText(/0:[23]\d of 0:40/).waitFor();
  await phone.unroute('**/video');
  step('leaving before a video loads keeps the place');

  await laptop.getByRole('link', { name: 'Matinee' }).click();
  await laptop.getByRole('link', { name: /Harbour Lights/ }).click();
  await shot(laptop, 'show');
  await laptop.getByRole('link', { name: 'Play' }).click();
  await until(laptop, () => document.querySelector('.watch h1')?.textContent.includes('episode 2'));
  await until(laptop, () => { const v = document.querySelector('video'); return v?.currentTime > 1 && v.duration > 15 && !v.paused; });
  await laptop.getByRole('link', { name: '← Back' }).click();
  await laptop.getByText('Watched', { exact: true }).waitFor();
  await laptop.getByRole('link', { name: 'Resume' }).waitFor();
  step('the next episode starts by itself');

  await laptop.getByRole('link', { name: 'Matinee' }).click();
  await laptop.getByText('Continue watching').waitFor();
  await shot(laptop, 'home');
  laptop.once('dialog', (d) => void d.accept());
  await laptop.getByRole('button', { name: 'Remove Harbour Lights' }).click();
  await until(laptop, () => document.querySelectorAll('.row .card').length === 1);
  step('a show can be taken off Continue watching');

  for (const hash of ['upload', 'show/Harbour%20Lights']) { await phone.goto(`${server.url}/#/${hash}`); await phone.locator('main h1').waitFor(); await fits(phone, hash); await shot(phone, `phone-${hash.split('/')[0]}`); }
  await laptop.getByRole('link', { name: /Snow/ }).click();
  await laptop.getByRole('button', { name: 'Delete' }).click();
  await laptop.getByRole('button', { name: 'Delete' }).click();
  await laptop.getByRole('link', { name: 'Matinee' }).click();
  await laptop.getByText('Films').waitFor();
  assert.equal(await laptop.getByRole('link', { name: /Snow/ }).count(), 0);
  await laptop.getByRole('button', { name: 'Log out' }).click();
  await laptop.getByRole('button', { name: 'Log in' }).waitFor();
  step('deleting, logging out, and phone-sized pages');
  assert.deepEqual(errors.filter((e) => !/ERR_(FAILED|ABORTED)/.test(e)), []);
} catch (e) {
  console.error('Page errors:', errors);
  throw e;
} finally {
  await browser.close(); await server.stop(); rmSync(dir, { recursive: true, force: true });
}
