// Plays one real video in the desktop app, to check that YouTube's player accepts Gatefold. Needs no API key. Run it on a home connection:
// YouTube asks cloud machines to prove they aren't a bot, so it can't pass in GitHub Actions.
import { createRequire } from 'node:module';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
let pw; try { pw = await import('playwright'); } catch { pw = createRequire('/opt/node-tools/')('playwright'); }
const built = process.env.APP, app = await pw._electron.launch({ ...(built ? { executablePath: built, args: [] } : { args: ['.', '--no-sandbox'] }), env: { ...process.env, GATEFOLD_DATA: mkdtempSync(join(tmpdir(), 'gatefold-yt-')) } });
const page = await app.firstWindow(), notes = []; page.on('console', (m) => notes.push(m.text().slice(0, 200)));
// Only the search is a stand-in. The video is YouTube's own player demonstration.
await page.route('https://www.googleapis.com/**', (r) => { const u = new URL(r.request().url()); return r.fulfill({ headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, json: { items: r.request().method() === 'OPTIONS' ? [] : u.pathname.endsWith('search') ? [{ id: { videoId: 'M7lc1UVf-VE' } }] : [{ id: 'M7lc1UVf-VE', snippet: { title: 'YouTube Developers Live', channelTitle: 'Google' }, contentDetails: { duration: 'PT22M24S' } }] } }); });
await page.locator('.dock').waitFor();
await page.locator('.sidebar .nav', { hasText: 'Settings' }).click(); await page.locator('label', { has: page.getByRole('radio', { name: 'YouTube', exact: true }) }).last().click();
await page.getByLabel('API key').fill('AIza' + 'x'.repeat(35)); await page.getByRole('button', { name: 'Save key' }).click();
await page.getByRole('combobox').fill('live'); await page.keyboard.press('Enter'); await page.locator('[aria-label="YouTube results"] .tr-play').first().click();
const toasts = new Set(), states = []; const inside = () => page.frames().find((f) => f.url().includes('youtube.com/embed'));
const look = async () => { for (const x of await page.locator('.toast').allInnerTexts()) toasts.add(x); const s = await inside()?.evaluate(() => { const p = document.querySelector('#movie_player'), v = document.querySelector('video'); return [p?.getPlayerState?.(), p?.getVideoData?.()?.video_id, v?.currentTime, v?.error?.message, v?.paused, document.querySelector('.ytp-error, .ytp-error-content')?.textContent?.slice(0, 200), document.referrer, JSON.stringify([p?.getPlayerResponse?.()?.playabilityStatus?.status, p?.getPlayerResponse?.()?.playabilityStatus?.reason])].join('|'); }).catch((e) => e.message.slice(0, 80)); if (s && s !== states.at(-1)) states.push(s); };
let time = '0:00'; for (let i = 0; i < 60 && !(time > '0:02'); i++) { await page.waitForTimeout(500); await look(); time = await page.locator('.dock .time').first().innerText(); }
const frame = page.frames().find((f) => f.url().includes('youtube.com/embed')), text = await frame?.locator('.ytp-error-content-wrap, .ytp-error').first().innerText({ timeout: 1500 }).catch(() => '');
console.log(JSON.stringify({ time, playing: await page.locator('.dock .play').getAttribute('aria-label'), frame: frame?.url().slice(0, 160), error: text, toasts: [...toasts], states: states.slice(0, 14), notes: notes.slice(-6) }, null, 1));
if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/youtube.png` });
await app.close(); console.log(time > '0:02' ? 'PASS YouTube plays in the app' : 'FAIL YouTube did not play'); process.exit(time > '0:02' ? 0 : 1);
