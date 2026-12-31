import { parseBlob, selectCover } from 'music-metadata';
import { parseLyrics } from '../lyrics/lrc';
import { peaksOf } from '../audio/peaks';
import type { Lyrics, Track } from './types';

const AUDIO = /\.(mp3|flac|wav|m4a|aac|ogg|oga|opus|webm|aiff?)$/i;
export const isAudio = (f: File) => f.type.startsWith('audio/') || AUDIO.test(f.name);
export const isLrc = (f: File) => /\.lrc$/i.test(f.name);
const stem = (n: string) => n.replace(/\.[^.]+$/, '').toLowerCase();

/** Shrinks a picture to a JPEG data URL. */
export async function shrinkImage(blob: Blob, max: number, quality = 0.84): Promise<string> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', quality);
  } finally { URL.revokeObjectURL(url); }
}
const lengthFromBrowser = (f: File) => new Promise<number>((done) => {
  const a = new Audio(), url = URL.createObjectURL(f);
  const end = (n: number) => { clearTimeout(timer); URL.revokeObjectURL(url); done(n); };
  const timer = setTimeout(() => end(0), 5000);
  a.onloadedmetadata = () => end(Number.isFinite(a.duration) ? a.duration : 0.001);
  a.onerror = () => end(0);
  a.src = url;
});

export async function readTrack(file: File, lrcs: Map<string, File>): Promise<Track> {
  const base = file.name.replace(/\.[^.]+$/, '');
  const guess = /^(?:\d+[\s.-]+)?(.+?)\s+-\s+(.+)$/.exec(base);
  let m: Awaited<ReturnType<typeof parseBlob>> | undefined;
  try { m = await parseBlob(file, { duration: true }); } catch { /* No readable tags: fall back to the filename. */ }
  const c = m?.common;
  const duration = m?.format.duration || (await lengthFromBrowser(file));
  if (!duration) throw new Error(`${file.name} isn't audio this browser can read.`);
  const pic = selectCover(c?.picture);
  const art = pic ? await shrinkImage(new Blob([pic.data as BlobPart], { type: pic.format }), 640).catch(() => undefined) : undefined;
  let lyrics: Lyrics | undefined;
  const lrc = lrcs.get(stem(file.name));
  if (lrc) lyrics = parseLyrics(await lrc.text(), duration, 'LRC file');
  else for (const l of c?.lyrics ?? []) {
    if (l.syncText?.length && l.syncText.some((s) => s.timestamp)) {
      const lines = l.syncText.map((s) => ({ t: (s.timestamp ?? 0) / 1000, end: 0, text: s.text.trim() }));
      lines.forEach((x, i) => { x.end = lines[i + 1]?.t ?? x.t + 6; });
      lyrics = { synced: true, source: 'In the file', lines }; break;
    }
    if (l.text) lyrics = parseLyrics(l.text, duration, 'In the file');
  }
  const artist = c?.artist || guess?.[1] || 'Unknown artist';
  return {
    id: `local:${crypto.randomUUID()}`, source: 'local', title: c?.title || guess?.[2] || base, artist, album: c?.album || 'Unknown album', albumArtist: c?.albumArtist || artist,
    genre: c?.genres?.[0] ?? '', trackNo: c?.trackNumber ?? 0, year: c?.year, duration, art, addedAt: Date.now(),
    format: (m?.format.container || file.name.split('.').pop() || '').toUpperCase().slice(0, 12), size: file.size, file: base, lyrics, offline: true,
  };
}

/** Works out the waveform for a file. Very large files are skipped to save memory. */
export async function filePeaks(blob: Blob): Promise<number[] | undefined> {
  if (blob.size > 60e6) return;
  try { return peaksOf((await new OfflineAudioContext(1, 1, 22050).decodeAudioData(await blob.arrayBuffer())).getChannelData(0)); } catch { return; }
}
