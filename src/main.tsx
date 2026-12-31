import { Component, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { loadSettings, useSettings } from './app/settings';
import { screenFromHash, toast, useUi } from './app/ui';
import { loadPlayer } from './audio/player';
import { startDesktop } from './desktop/bridge';
import { startFinder } from './lyrics/finder';
import { db } from './library/db';
import { loadLibrary } from './library/store';
import { finishSignIn, resumeSpotify } from './providers/spotify';
import { refreshVideos, youTubeOn } from './providers/youtube';
import { warm } from './youtube/tube';
import { startWeb } from './web/host';
import { startSpotifyPlayer } from './web/spotifyPlayer';
import { loadThemes, reportSaveErrors, useTheme } from './theme/store';
import './styles.css';

class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed ? <div className="crash"><h1>Gatefold hit a problem</h1><p>Your music and profiles are safe. Reload to carry on.</p><button onClick={() => location.reload()}>Reload</button></div> : this.props.children;
  }
}
/** Deletes background videos that no profile uses any more. */
async function tidyMedia() {
  const used = JSON.stringify([useTheme.getState().theme, useTheme.getState().saved, useTheme.getState().previous]);
  for (const id of await db.keys('media')) if (!used.includes(id)) await db.del('media', id);
}
const full = () => toast("Your last change couldn't be saved. This device may be out of storage space.", { bad: true });
reportSaveErrors(full);
await Promise.all([loadSettings(full), loadThemes(), loadLibrary(full)]);
await loadPlayer();
startDesktop();
startFinder();
startWeb();
startSpotifyPlayer();
void finishSignIn().then((done) => { if (!done) return resumeSpotify(); });
void refreshVideos().catch(() => {});
if (youTubeOn()) void warm().catch(() => {});
void tidyMedia().catch(() => {});
useUi.setState({ route: { screen: screenFromHash() ?? useSettings.getState().startScreen } });
createRoot(document.getElementById('root')!).render(<Guard><App /></Guard>);
