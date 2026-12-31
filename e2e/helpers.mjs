// End-to-end checks against a running preview (npm run build && npm run preview).
import { createRequire } from 'node:module';
let pw; try { pw = await import('playwright'); } catch { pw = createRequire('/opt/node-tools/')('playwright'); }
import { seed, serveSong } from './seed.mjs';
export const URL_ = process.env.URL ?? 'http://localhost:4173/';
export async function session(name, { width = 1360, height = 860, mobile = false, songs = true, lyrics = () => [] } = {}) {
  const browser = await pw.chromium.launch();
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile, acceptDownloads: true });
  // Lyrics come from a stand-in, so results don't depend on the internet.
  const asked = [];
  await ctx.route(/^https:\/\/(seed\.test|lrclib\.net)\//, (r) => { if (serveSong(r)) return; const q = Object.fromEntries(new URL(r.request().url()).searchParams); asked.push(q); return r.fulfill({ json: lyrics(q), headers: { 'access-control-allow-origin': '*' } }); });
  const page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/ERR_|Failed to load resource/.test(m.text()) && errors.push(m.text()));
  await page.goto(URL_); await page.locator('.app').waitFor();
  if (songs) await seed(page);
  let failed = 0;
  const check = (what, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'} [${name}] ${what}${ok ? '' : ' ' + JSON.stringify(detail)}`); };
  const step = async (what, f) => { try { await f(); } catch (e) { check(what, false, e.message.slice(0, 400)); await page.screenshot({ path: `/tmp/fail-${name}.png` }); } };
  const soon = async (f, ms = 3000) => { const t = Date.now(); for (;;) { if (await f()) return true; if (Date.now() - t > ms) return false; await page.waitForTimeout(80); } };
  const css = (sel, prop) => page.locator(sel).first().evaluate((e, p) => getComputedStyle(e).getPropertyValue(p).trim(), prop);
  const nav = (n) => page.locator('.sidebar .nav', { hasText: n }).click();
  const tab = (n) => page.getByRole('tab', { name: n, exact: true }).first().click();
  const seconds = async () => { const [m, s] = (await page.locator('.dock .time').first().innerText()).split(':'); return +m * 60 + +s; };
  const frames = () => page.evaluate(() => window.gatefoldFrames.frames);
  const end = async () => { check('no script errors', !errors.length, errors); await browser.close(); process.exitCode = failed ? 1 : 0; };
  return { page, ctx, asked, check, soon, step, css, nav, tab, seconds, frames, end };
}
