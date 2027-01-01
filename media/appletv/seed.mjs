// For tests: runs a local library holding a film (left at 12 seconds) and a two-episode show, until stopped.
// `node seed.mjs start <file>` writes its address to <file>. `node seed.mjs check <file>` confirms the TV app saved its places.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [mode, file] = process.argv.slice(2);
let url = mode === 'check' ? readFileSync(file, 'utf8') : '', cookie = '';
async function call(method, path, body) {
  const raw = body instanceof Uint8Array;
  const r = await fetch(`${url}/api/${path}`, { method, headers: { cookie, ...(raw ? {} : { 'content-type': 'application/json' }) }, body: raw ? body : body && JSON.stringify(body) });
  assert(r.ok, `${method} ${path}: ${r.status}`);
  cookie = r.headers.get('set-cookie')?.split(';')[0] ?? cookie;
  return r.json();
}
if (mode === 'check') {
  await call('POST', 'auth/login', { name: 'sam', password: 'long enough' });
  const { items } = await call('GET', 'library'), at = (i) => i?.progress?.position ?? 0;
  const film = items.find((i) => i.kind === 'movie'), ep = (n) => items.find((i) => i.episode === n);
  console.log({ film: at(film), one: at(ep(1)), two: at(ep(2)) });
  assert(at(film) > 13 && at(film) < 45, 'the film carried on from 12 seconds');
  assert(at(ep(1)) > 9.4, 'episode 1 finished');
  assert(at(ep(2)) > 1, 'episode 2 started by itself');
} else {
  process.chdir(join(import.meta.dirname, '..'));
  const { startServer } = await import('../tests/server.ts');
  const server = await startServer(); url = server.url;
  const dir = mkdtempSync(join(tmpdir(), 'matinee-seed-'));
  await call('POST', 'auth/signup', { name: 'Sam', password: 'long enough', invite: 'let-me-in' });
  const add = async (name, seconds, source, details) => {
    const mp4 = join(dir, `${name}.mp4`), jpg = join(dir, `${name}.jpg`);
    execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', `${source}=d=${seconds}:s=640x360:r=24`, '-f', 'lavfi', '-i', `sine=d=${seconds}`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '32', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', mp4]);
    execFileSync('ffmpeg', ['-v', 'error', '-i', mp4, '-frames:v', '1', '-vf', 'scale=640:-1', jpg]);
    const bytes = new Uint8Array(readFileSync(mp4)); assert(bytes.length < 16 * 1024 * 1024);
    const { id } = await call('POST', 'uploads', { ...details, filename: `${name}.mp4`, size: bytes.length });
    await call('PUT', `uploads/${id}/parts/1`, bytes); await call('POST', `uploads/${id}/complete`);
    await call('PUT', `items/${id}/picture`, new Uint8Array(readFileSync(jpg)));
    return id;
  };
  const film = await add('film', 60, 'testsrc2', { kind: 'movie', title: 'The Long Night' });
  await add('one', 10, 'smptehdbars', { kind: 'episode', title: 'Harbour Lights', season: 1, episode: 1 });
  await add('two', 60, 'testsrc', { kind: 'episode', title: 'Harbour Lights', season: 1, episode: 2 });
  await call('PUT', `items/${film}/progress`, { position: 12, duration: 60 });
  writeFileSync(file, url); console.log(`Ready at ${url}`);
  for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => void server.stop().then(() => process.exit()));
  setInterval(() => {}, 1e6);
}
