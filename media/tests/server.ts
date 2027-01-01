import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const freePort = () => new Promise<number>((ok) => {
  const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => ok(port)); });
});

/** Runs the real Worker, with its own empty database and storage. Needs `dist` to have been built. */
export async function startServer(extra: string[] = []): Promise<{ url: string; stop: () => Promise<void>; log: () => string }> {
  const dir = mkdtempSync(join(tmpdir(), 'matinee-')), bin = 'node_modules/wrangler/bin/wrangler.js';
  const env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' };
  execFileSync(process.execPath, [bin, 'd1', 'migrations', 'apply', 'DB', '--local', '--persist-to', dir], { env, stdio: 'pipe' });
  const port = await freePort(), url = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [bin, 'dev', '--ip', '127.0.0.1', '--port', String(port), '--inspector-port', String(await freePort()), '--persist-to', dir, '--var', 'INVITE_CODE:let-me-in', ...extra], { env, stdio: 'pipe' });
  let log = '';
  child.stdout.on('data', (d) => { log += d; }); child.stderr.on('data', (d) => { log += d; });
  const stop = async () => {
    if (child.exitCode === null) { const gone = new Promise((r) => child.once('exit', r)); child.kill('SIGTERM'); await gone; }
    rmSync(dir, { recursive: true, force: true });
  };
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) break;
    if (await fetch(`${url}/api/auth/me`).then((r) => r.ok, () => false)) return { url, stop, log: () => log };
    await new Promise((r) => setTimeout(r, 250));
  }
  await stop();
  throw new Error(`The server didn't start:\n${log}`);
}
