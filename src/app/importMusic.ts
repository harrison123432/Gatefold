import { useLibrary } from '../library/store';
import { autoFind } from '../lyrics/finder';
import { pickFiles } from '../ui/kit';
import { toast } from './ui';

const songs = (n: number) => `${n} ${n === 1 ? 'song' : 'songs'}`;
export async function importMusic(files: File[]) {
  if (!files.length) return;
  const { added, failed, lyrics, strays } = await useLibrary.getState().importFiles(files);
  if (added.length) toast(`${songs(added.length)} added.`);
  else if (lyrics) toast(`Lyrics added to ${songs(lyrics)}.`);
  else if (!failed.length && !strays.length) toast('Those songs are already in your library.');
  if (failed.length) toast(`Couldn't read ${failed.slice(0, 2).join(', ')}${failed.length > 2 ? ` and ${failed.length - 2} more` : ''}.`, { bad: true });
  if (strays.length) toast(`No song matches ${strays.slice(0, 2).join(', ')}${strays.length > 2 ? ` and ${strays.length - 2} more` : ''}. Name the file like the song, or open it from the song's lyrics editor.`, { bad: true });
  const found = await autoFind(added.map((t) => t.id));
  if (found) toast(`Found lyrics for ${songs(found)}.`);
}
export const chooseMusic = () => pickFiles('audio/*,.mp3,.flac,.wav,.m4a,.ogg,.opus,.aac,.lrc', true, (f) => void importMusic(f));
export const chooseLyrics = () => pickFiles('.lrc', true, (f) => void importMusic(f));
