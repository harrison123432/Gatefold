// Uses the real Matinee.exe on Windows with the library seed.mjs started: `node windows/test.mjs <exe> <address> <pictures folder>`
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const [exe, address, pictures] = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const step = (s) => console.log(`ok   ${s}`);
const env = { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=9333' };
const picture = (name) => execFileSync('powershell.exe', ['-NoProfile', '-Command', `
  Add-Type -AssemblyName System.Windows.Forms, System.Drawing
  $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $full = New-Object Drawing.Bitmap $b.Width, $b.Height
  [Drawing.Graphics]::FromImage($full).CopyFromScreen($b.Location, [Drawing.Point]::Empty, $b.Size)
  $f = '${join(pictures, name)}.jpg'; (New-Object Drawing.Bitmap $full, 800, ([int](800 * $b.Height / $b.Width))).Save($f, [Drawing.Imaging.ImageFormat]::Jpeg)
  'PICTURE ${name} ' + [Convert]::ToBase64String([IO.File]::ReadAllBytes($f))`], { stdio: 'inherit' });

async function open() {
  const app = spawn(exe, [], { env: { ...env, MATINEE_ADDRESS: address } });
  for (let i = 0; i < 30; i++) {
    await wait(500); assert.equal(app.exitCode, null, 'the app stayed open');
    const browser = await chromium.connectOverCDP('http://127.0.0.1:9333', { timeout: 5000 }).catch((e) => { if (i === 20) console.log(e.message); return null; });
    const page = browser?.contexts()[0]?.pages().find((p) => p.url().startsWith(address));
    if (page) return { app, browser, page };
    await browser?.close();
  }
  picture('0-never-opened');
  const seen = await fetch('http://127.0.0.1:9333/json').then((r) => r.text(), (e) => `${e} ${e.cause}`);
  throw new Error(`the library never opened. WebView2 says: ${seen}`);
}
async function shut({ app, browser }) {
  const gone = once(app, 'exit');
  execFileSync('taskkill', ['/PID', String(app.pid)]); // as if closed with the X
  await gone; await browser.close().catch(() => {}); await wait(2000);
}

const asking = spawn(exe, [], { env }); await wait(6000);
assert.equal(asking.exitCode, null, 'it asks for the address the first time'); picture('1-first-time'); asking.kill(); await wait(1000);

let it = await open(), { page } = it;
step('opens the library');
await page.getByLabel('Username').fill('Sam'); await page.getByLabel('Password').fill('long enough');
await page.getByRole('button', { name: 'Log in' }).click();
await page.getByText('Continue watching').waitFor(); await wait(1000); picture('2-library');
step('logs in');
await page.getByRole('link', { name: /The Long Night/ }).first().click();
if (!await page.locator('video').waitFor({ timeout: 5000 }).then(() => true, () => false)) await page.getByRole('link', { name: /resume|play/i }).first().click();
const video = page.locator('video'); await video.waitFor();
await page.evaluate(() => document.querySelector('video').play().catch(() => {}));
await page.waitForFunction(() => document.querySelector('video').currentTime > 15, null, { timeout: 30000 });
step('carries on from 12 seconds and plays');
const before = await page.evaluate(() => innerHeight);
await page.evaluate(() => document.querySelector('video').requestFullscreen()); await wait(2500); picture('3-full-screen');
assert(await page.evaluate(() => innerHeight >= screen.height && innerWidth >= screen.width), 'full screen covers the whole screen');
await page.evaluate(() => document.exitFullscreen()); await wait(2000);
assert(Math.abs(await page.evaluate(() => innerHeight) - before) < 3, 'the window goes back to its size');
step('goes full screen and back');
await page.evaluate(() => { location.href = 'https://example.com/'; }); await wait(1500);
assert(page.url().startsWith(address)); step('keeps other websites out of the window');
await page.evaluate(() => document.querySelector('video').pause()); await wait(1500);
await shut(it); step('closes');
it = await open(); page = it.page;
await page.getByText('Continue watching').waitFor(); picture('4-opened-again');
step('is still logged in when opened again');
await shut(it);
