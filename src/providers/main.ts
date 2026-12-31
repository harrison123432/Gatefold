import { useSettings, type MainSource } from '../app/settings';
import { usePlayer } from '../audio/player';
import { useLibrary } from '../library/store';
import { restSpotify, resumeSpotify, useSpotify } from './spotify';
import { useYouTubeOn } from './youtube';

/** The one service that Search and Home use. Spotify and YouTube are never on together, because Spotify's rules forbid mixing. */
export function useMain(): MainSource | null {
  const main = useSettings((s) => s.main), spotify = useSpotify((s) => s.on), youtube = useYouTubeOn();
  return main === 'spotify' ? (spotify ? 'spotify' : null) : youtube ? 'youtube' : null;
}
export function setMain(main: MainSource) {
  if (useSettings.getState().main === main) return;
  if (main === 'youtube') { restSpotify(); useSettings.getState().update({ main }); return; }
  const p = usePlayer.getState(), tracks = useLibrary.getState().tracks;
  if (tracks[p.queue[p.index]]?.source === 'youtube') p.empty();
  useSettings.getState().update({ main });
  void resumeSpotify();
}
