import type { Details } from './types.ts';

const tidy = (s: string) => s.replace(/[._]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s\-–([]+|[\s\-–([]+$/g, '');
const QUALITY = /[\s._\-([]+(?:\d{3,4}p|4k|uhd|hdr|blu-?ray|b[dr]rip|web-?(?:dl|rip)?|hdtv|dvd(?:rip)?|x26[45]|h\.?26[45])(?=$|[\s._\-)\]]).*$/i;

/** Guess what a video is from its file name. The uploader can correct it. */
export function parseName(file: string): Details {
  const base = file.replace(/\.[a-z0-9]{2,4}$/i, '');
  const ep = /^(.*?)[\s._\-([]*\b(?:s(\d{1,2})[\s._-]*e(\d{1,3})|(\d{1,2})x(\d{2,3})|season[\s._-]*(\d{1,2})[\s._,-]*episode[\s._-]*(\d{1,3}))(?!\d)/i.exec(base.replace(/_/g, ' '));
  if (ep) {
    return { kind: 'episode', title: tidy(ep[1]!) || 'Untitled show', season: Number(ep[2] ?? ep[4] ?? ep[6]), episode: Number(ep[3] ?? ep[5] ?? ep[7]) };
  }
  const year = /^(.+?)[\s._\-([]+((?:19|20)\d{2})(?=$|[\s._\-)\]])/.exec(base);
  const title = year ? `${tidy(year[1]!)} (${year[2]})` : tidy(base.replace(QUALITY, ''));
  return { kind: 'movie', title: title || 'Untitled', season: null, episode: null };
}
