import { useLibrary } from '../library/store';
import { pickFiles } from '../ui/kit';
import { toast } from './ui';

export async function importMusic(files: File[]) {
  if (!files.length) return;
  const { added, failed } = await useLibrary.getState().importFiles(files);
  if (added.length) toast(`${added.length} ${added.length === 1 ? 'song' : 'songs'} added.`);
  else if (!failed.length) toast('Those songs are already in your library.');
  if (failed.length) toast(`Couldn't read ${failed.slice(0, 2).join(', ')}${failed.length > 2 ? ` and ${failed.length - 2} more` : ''}.`, { bad: true });
}
export const chooseMusic = () => pickFiles('audio/*,.mp3,.flac,.wav,.m4a,.ogg,.opus,.aac,.lrc', true, (f) => void importMusic(f));
