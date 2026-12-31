import type { LyricLine, Track } from '../library/types';
import { syllables } from '../lyrics/lrc';
import { covers } from './covers';

/** Original songs, composed as data and performed by synth.ts, so the app has music without shipping recordings. */
export interface Song {
  id: string; title: string; artist: string; album: string; genre: string; year: number; no: number; cover: keyof typeof covers;
  bpm: number; root: number; minor: boolean; chords: number[]; kit: 'soft' | 'drive' | 'dust' | 'none'; tone: 'glass' | 'warm' | 'pluck' | 'wide'; seed: number;
  verses: string[][];
}
export const SONGS: Song[] = [
  { id: 'condensation', title: 'Condensation', artist: 'Ottoline Frost', album: 'Glasshouse Weather', genre: 'Dream pop', year: 2025, no: 1, cover: 'glasshouse', bpm: 88, root: 57, minor: true, chords: [0, 5, 2, 6], kit: 'soft', tone: 'glass', seed: 11, verses: [
    ['I drew your name in the window steam', 'By noon it ran to the sill', 'You said that nothing would stay in a dream', 'I kept the kettle on still'],
    ['Oh, condensation', 'Everything warm leaves a mark on the pane', 'Oh, condensation', 'Clear for a second then cloudy again'],
    ['The ferns have learned how to lean on the light', 'I am learning it too', 'All of the glass turning silver tonight', 'All of it looking for you']] },
  { id: 'greenhouse-heart', title: 'Greenhouse Heart', artist: 'Ottoline Frost', album: 'Glasshouse Weather', genre: 'Dream pop', year: 2025, no: 2, cover: 'glasshouse', bpm: 96, root: 60, minor: false, chords: [0, 4, 5, 3], kit: 'soft', tone: 'wide', seed: 23, verses: [
    ['Leave the door on the latch for me', 'I grow in the strangest weather', 'Half of a season, half of a sea', 'Trying to keep it together'],
    ['I have got a greenhouse heart', 'Let the winter knock', 'Every little leaf a start', 'Every start a clock'],
    ['Come and stand where the warm air is', 'Put your coat on the lemon tree', 'I was never made for frost like this', 'I was made for you and me']] },
  { id: 'harbour-lights', title: 'Harbour Lights Go Low', artist: 'Night Ferry Club', album: 'Last Boat Out', genre: 'Synthwave', year: 2024, no: 1, cover: 'ferry', bpm: 104, root: 53, minor: true, chords: [0, 5, 6, 4], kit: 'drive', tone: 'warm', seed: 31, verses: [
    ['Last boat out and the deck is wet', 'Radio losing the town', 'I have not said what I meant to yet', 'The engine is drowning it out'],
    ['Harbour lights go low, go low', 'Count them till they are gone', 'Tell me something I do not know', 'Tell me and carry on'],
    ['Salt on the glass and a borrowed coat', 'Your hand in the pocket with mine', 'Nobody sleeps on the midnight boat', 'We are doing just fine']] },
  { id: 'eleven-knots', title: 'Eleven Knots', artist: 'Night Ferry Club', album: 'Last Boat Out', genre: 'Synthwave', year: 2024, no: 2, cover: 'ferry', bpm: 116, root: 50, minor: true, chords: [0, 2, 5, 6], kit: 'drive', tone: 'pluck', seed: 47, verses: [
    ['Eleven knots and the moon behind', 'Pulling a road on the sea', 'Leave every clock on the shore to unwind', 'None of them ticking for me'],
    ['Faster than sorry, slower than light', 'We go, we go, we go', 'Drawing a line through the middle of night', 'Only the water will know']] },
  { id: 'quiet-static', title: 'Quiet Static', artist: 'Sable & Wren', album: 'Small Hours Radio', genre: 'Lo-fi', year: 2026, no: 1, cover: 'radio', bpm: 78, root: 58, minor: false, chords: [0, 5, 1, 4], kit: 'dust', tone: 'warm', seed: 59, verses: [
    ['Between the stations there is a room', 'Nobody pays any rent', 'I leave the lamp on, I hum the tune', 'I wonder where all of it went'],
    ['Quiet static, stay with me', 'Snow on a summer night', 'Quiet static, frequency', 'Almost a voice, not quite'],
    ['Somebody somewhere is turning the dial', 'Somebody hears it too', 'If you are up, then stay up for a while', 'I will play one more for you']] },
  { id: 'paper-moon-motel', title: 'Paper Moon Motel', artist: 'Sable & Wren', album: 'Small Hours Radio', genre: 'Lo-fi', year: 2026, no: 2, cover: 'radio', bpm: 84, root: 55, minor: false, chords: [0, 3, 5, 4], kit: 'dust', tone: 'pluck', seed: 61, verses: [
    ['Vacancy sign with a letter gone', 'Pool with a leaf for a guest', 'We left the engine and headlights on', 'We did what we did for the rest'],
    ['Check me in at the Paper Moon', 'One key, two in the rain', 'Tell the morning it came too soon', 'Tell it to come back again']] },
  { id: 'rooftop-orchard', title: 'Rooftop Orchard', artist: 'Kilo Harbour', album: 'Concrete Orchard', genre: 'Electronic', year: 2025, no: 1, cover: 'orchard', bpm: 112, root: 52, minor: true, chords: [0, 6, 5, 6], kit: 'drive', tone: 'pluck', seed: 73, verses: [
    ['Forty floors and a handful of dirt', 'Somebody planted a tree', 'Oranges tied in the hem of a shirt', 'Dropping the small ones to me'],
    ['Up on the roof there is fruit in the wind', 'Up on the roof we are tall', 'City below with the volume all thinned', 'We do not hear it at all']] },
  { id: 'elevator', title: 'Elevator to the Trees', artist: 'Kilo Harbour', album: 'Concrete Orchard', genre: 'Electronic', year: 2025, no: 2, cover: 'orchard', bpm: 100, root: 57, minor: false, chords: [0, 5, 3, 4], kit: 'soft', tone: 'wide', seed: 83, verses: [
    ['Press for the top and the doors close slow', 'Numbers all climbing in gold', 'Everything heavy is staying below', 'Everything heavy and old'],
    ['Take me up to the trees, to the trees', 'Where the stairwell turns into sky', 'Pocket of seeds and a pair of loose keys', 'Nothing to do but fly']] },
  { id: 'copper-rain', title: 'Copper Rain', artist: 'Kilo Harbour', album: 'Copper Rain', genre: 'Ambient', year: 2026, no: 1, cover: 'copper', bpm: 72, root: 48, minor: true, chords: [0, 5, 3, 6], kit: 'none', tone: 'glass', seed: 97, verses: [] },
  { id: 'slow-comet', title: 'Slow Comet', artist: 'Ottoline Frost', album: 'Slow Comet', genre: 'Dream pop', year: 2026, no: 1, cover: 'comet', bpm: 80, root: 56, minor: true, chords: [0, 2, 6, 5], kit: 'soft', tone: 'wide', seed: 101, verses: [
    ['You come around like a slow comet', 'Once in a hundred years', 'I set an alarm and I sat up on it', 'Blanket up over my ears'],
    ['Burn, burn, a little at a time', 'Leave me a tail to follow', 'If you were ever half of mine', 'Half would be here tomorrow'],
    ['Telescope down and the grass gone grey', 'Birds with their first few words', 'I saw you, I saw you the whole of the way', 'Quieter now than the birds']] },
];

const beat = (s: Song) => 60 / s.bpm;
export const barLength = (s: Song) => beat(s) * 4;
export const INTRO = 2;
/** Bars: a two-bar intro, two bars per line, two bars between verses and a three-bar ending. */
export const songBars = (s: Song) => (s.verses.length ? INTRO + s.verses.length * 8 + (s.verses.length - 1) * 2 + 3 : 24);
export const songLength = (s: Song) => songBars(s) * barLength(s);

/** Each syllable lands on an eighth note. The lead instrument plays the same rhythm, so the highlight matches what you hear. */
export function songLines(s: Song): LyricLine[] {
  const bar = barLength(s), eighth = beat(s) / 2, out: LyricLine[] = [];
  s.verses.forEach((v, vi) => {
    v.forEach((text, li) => {
      const t = (INTRO + vi * 10 + li * 2) * bar;
      const parts = text.split(' ').flatMap((w) => { const s = syllables(w); return s.map((x, i) => ({ text: x, join: i < s.length - 1 })); }), n = parts.length;
      const slots = parts.map((_, i) => Math.floor((i * 13) / n));
      const words = parts.map((w, i) => ({ ...(w.join ? w : { text: w.text }), t: t + slots[i] * eighth, d: (i + 1 < n ? slots[i + 1] - slots[i] : 2.5) * eighth }));
      out.push({ t, end: t + 2 * bar, text, words });
    });
    // An empty line marks the break between verses.
    if (vi < s.verses.length - 1) { const t = (INTRO + vi * 10 + 8) * bar; out.push({ t, end: t + 2 * bar, text: '' }); }
  });
  return out;
}

const DAY = 864e5;
export const demoTracks = (now: number): Track[] => SONGS.map((s, i) => ({
  id: `demo:${s.id}`, source: 'demo', title: s.title, artist: s.artist, album: s.album, albumArtist: s.artist, genre: s.genre, trackNo: s.no, year: s.year,
  duration: songLength(s), art: covers[s.cover], addedAt: now - (SONGS.length - i) * DAY, format: 'Built in',
  lyrics: s.verses.length ? { synced: true, source: 'Written for Gatefold', lines: songLines(s) } : undefined,
}));
