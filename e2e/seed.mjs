// Ten test songs with word-timed lyrics, made by tests/songs and put straight into the app's storage.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SONGS, songLength, songLines } from '../tests/songs/songs.ts';
import { renderSong, toWav } from '../tests/songs/synth.ts';

const HOST = 'https://seed.test/', dir = join(tmpdir(), 'gatefold-songs'), cors = { 'access-control-allow-origin': '*' };
const art = (s) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="hsl(${(s.seed * 47) % 360} 60% 40%)"/><circle cx="150" cy="150" r="90" fill="hsl(${(s.seed * 47 + 60) % 360} 80% 65%)"/></svg>`);
export const tracks = SONGS.map((s, i) => ({ id: `local:${s.id}`, source: 'local', title: s.title, artist: s.artist, album: s.album, albumArtist: s.artist, genre: s.genre, trackNo: s.no, year: s.year, duration: songLength(s), art: art(s), addedAt: Date.now() - (SONGS.length - i) * 864e5, format: 'WAV', offline: true, lyrics: s.verses.length ? { synced: true, source: 'Test', lines: songLines(s) } : undefined }));
async function make() {
  mkdirSync(dir, { recursive: true });
  for (const s of SONGS) { const f = join(dir, `${s.id}.wav`); if (existsSync(f)) continue; const wav = Buffer.from(await toWav(await renderSong(s, 11025, async () => {})).arrayBuffer()), part = `${f}.${process.pid}`; writeFileSync(part, wav); renameSync(part, f); }
}
/** Answers a request for a test song. Returns false for any other address. */
export function serveSong(route) {
  const u = route.request().url(); if (!u.startsWith(HOST)) return false;
  void route.fulfill({ body: readFileSync(join(dir, u.slice(HOST.length))), headers: { ...cors, 'content-type': 'audio/wav' } }); return true;
}
/** The page must already be open once, so its storage exists. */
export async function seed(page) {
  await make();
  await page.evaluate(async ({ tracks, host }) => {
    const files = await Promise.all(tracks.map(async (t) => (await fetch(`${host}${t.id.slice(6)}.wav`)).blob()));
    const db = await new Promise((ok, no) => { const r = indexedDB.open('gatefold'); r.onsuccess = () => ok(r.result); r.onerror = no; });
    await new Promise((ok, no) => { const x = db.transaction(['tracks', 'files'], 'readwrite'); tracks.forEach((t, i) => { x.objectStore('tracks').put(t, t.id); x.objectStore('files').put(files[i], t.id); }); x.oncomplete = ok; x.onerror = no; });
    db.close();
  }, { tracks, host: HOST });
  await page.reload(); await page.locator('.app').waitFor();
}
