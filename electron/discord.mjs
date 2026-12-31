import net from 'node:net';
import { join } from 'node:path';

/**
 * Discord Rich Presence over Discord's local socket. Frames are: opcode (int32), length (int32), JSON.
 * Nothing leaves the computer except through the person's own Discord app.
 */
const paths = () => {
  if (process.platform === 'win32') return Array.from({ length: 10 }, (_, i) => `\\\\?\\pipe\\discord-ipc-${i}`);
  const { XDG_RUNTIME_DIR, TMPDIR } = process.env, base = XDG_RUNTIME_DIR || TMPDIR || '/tmp';
  return ['', 'app/com.discordapp.Discord', 'snap.discord'].flatMap((d) => Array.from({ length: 10 }, (_, i) => join(base, d, `discord-ipc-${i}`)));
};
const frame = (op, body) => { const data = Buffer.from(JSON.stringify(body)), head = Buffer.alloc(8); head.writeInt32LE(op, 0); head.writeInt32LE(data.length, 4); return Buffer.concat([head, data]); };
const open = (path) => new Promise((ok, no) => { const s = net.createConnection(path); s.once('connect', () => ok(s)); s.once('error', no); });

export class Discord {
  #socket = null; #id = ''; #n = 0; #connecting = null;
  async #connect(id) {
    if (this.#socket && this.#id === id) return;
    this.close();
    for (const p of paths()) {
      let s; try { s = await open(p); } catch { continue; }
      try {
        await new Promise((ok, no) => {
          let buf = Buffer.alloc(0);
          const t = setTimeout(() => no(new Error("Discord didn't answer.")), 5000);
          s.on('data', (d) => {
            buf = Buffer.concat([buf, d]);
            while (buf.length >= 8 && buf.length >= 8 + buf.readInt32LE(4)) {
              const op = buf.readInt32LE(0), len = buf.readInt32LE(4), body = JSON.parse(buf.subarray(8, 8 + len).toString());
              buf = buf.subarray(8 + len);
              if (op === 3) s.write(frame(4, body));
              else if (op === 2) { clearTimeout(t); no(new Error('Discord refused that application ID.')); s.destroy(); }
              else if (body.evt === 'READY') { clearTimeout(t); ok(); }
            }
          });
          s.on('error', () => {}); s.on('close', () => { if (this.#socket === s) this.#socket = null; clearTimeout(t); no(new Error('Discord closed the connection.')); });
          s.write(frame(0, { v: 1, client_id: id }));
        });
        this.#socket = s; this.#id = id; return;
      } catch (e) { s.destroy(); throw e; }
    }
    throw new Error("Discord isn't running on this computer.");
  }
  async set(id, activity) {
    this.#connecting = (this.#connecting ?? Promise.resolve()).catch(() => {}).then(() => this.#connect(id));
    await this.#connecting;
    this.#socket?.write(frame(1, { cmd: 'SET_ACTIVITY', nonce: String(++this.#n), args: { pid: process.pid, activity } }));
  }
  close() { this.#socket?.destroy(); this.#socket = null; }
}

const text = (v) => { const s = String(v ?? '').slice(0, 120); return s.length < 2 ? s.padEnd(2, '\u2800') : s; };
/** Builds the activity from checked values, so the page can't send Discord anything else. */
export function activityFrom(p) {
  const start = Number(p.start), end = Number(p.end);
  return {
    type: 2, details: text(p.title), state: text(p.artist),
    ...(Number.isFinite(start) && Number.isFinite(end) && end > start ? { timestamps: { start: Math.round(start), end: Math.round(end) } } : {}),
    assets: { ...(typeof p.art === 'string' && /^https:\/\/\S{1,240}$/.test(p.art) ? { large_image: p.art } : {}), large_text: text(p.album || p.title) },
  };
}
