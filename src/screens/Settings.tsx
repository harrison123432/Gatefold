import { useEffect, useState, type ReactNode } from 'react';
import { Archive, ArchiveRestore, Download, FileUp, Paintbrush } from 'lucide-react';
import { usePlayer } from '../audio/player';
import { restoreSettings, settingsData, useSettings, type Settings as S } from '../app/settings';
import { saveFile } from '../app/save';
import { t } from '../app/i18n';
import { openDialog, toast, useUi } from '../app/ui';
import { desktop, useDesktop } from '../desktop/bridge';
import { useSpotify } from '../providers/spotify';
import { setMain } from '../providers/main';
import { canYouTube, validKey } from '../providers/youtube';
import { canSpotify } from '../web/host';
import { persistent } from '../library/db';
import { restoreUserData, userData } from '../library/store';
import { activeProfile, allProfiles, backupThemes, restoreThemes, useTheme } from '../theme/store';
import { sections } from '../theme/schema';
import { Control } from '../studio/controls';
import { ExportDialog, importProfile } from '../studio/profiles';
import { bytes, Button, Choice, Confirm, pickFiles, Slider, Toggle } from '../ui/kit';

const Part = ({ title, children }: { title: string; children: ReactNode }) => <section className="set"><h2>{title}</h2><div>{children}</div></section>;
const opts = <T extends string>(o: Record<T, string>) => (Object.entries(o) as [T, string][]).map(([value, name]) => ({ value, name }));
const Range = ({ label, value, min, max, step, unit, hint, onChange }: { label: string; value: number; min: number; max: number; step?: number; unit: string; hint?: string; onChange(v: number): void }) => <div className="field num"><span>{label}{hint && <small>{hint}</small>}</span><output>{value}{unit}</output><Slider label={label} value={value} min={min} max={max} step={step} text={`${value}${unit}`} onChange={onChange} /></div>;

async function backup() {
  const { artistPhotos: _, ...library } = userData();
  const ok = await saveFile(`Gatefold-backup-${new Date().toLocaleDateString('sv')}.json`, JSON.stringify({ format: 'gatefold-backup', version: 1, settings: { ...settingsData(), youtubeKey: '' }, themes: backupThemes(), library }));
  if (ok) toast('Backup saved.');
}
function restore() {
  pickFiles('.json,application/json', false, async ([f]) => {
    if (!f) return;
    let b: { format?: string; settings?: unknown; themes?: unknown; library?: unknown };
    try { b = JSON.parse(await f.text()); if (b?.format !== 'gatefold-backup') throw 0; } catch { toast("That file isn't a Gatefold backup.", { bad: true }); return; }
    openDialog(<Confirm title="Restore this backup?" action="Restore" onDone={() => { try { restoreThemes(b.themes); { const { youtubeKey } = useSettings.getState(); restoreSettings(b.settings); useSettings.setState({ youtubeKey }); } restoreUserData(b.library); toast('Backup restored.'); } catch { toast('Part of that backup was damaged, so not everything was restored.', { bad: true }); } }}>Your settings, playlists and likes will be replaced by the ones in the backup. Your current profiles are kept, and your music files are not touched.</Confirm>);
  });
}

const UPDATE = { idle: 'Checks by itself every few hours.', checking: 'Checking…', latest: 'You have the latest version.', downloading: 'Downloading the new version…', ready: 'A new version is ready.', error: "The update check didn't work. It will try again later.", unavailable: 'Updates only work in the installed app.' };
function DesktopPart() {
  const s = useSettings(), { update, discord } = useDesktop(), bad = s.discordId !== '' && !/^\d{17,20}$/.test(s.discordId);
  return <Part title="Desktop app">
    <div className="field row"><span>Gatefold {desktop!.version}<small role="status">{UPDATE[update.state]}{update.state === 'downloading' && update.percent ? ` ${update.percent}%` : ''}</small></span>{update.state === 'ready' ? <Button onClick={() => desktop!.installUpdate()}>Restart and update</Button> : <Button kind="quiet" disabled={update.state === 'checking' || update.state === 'downloading'} onClick={() => void desktop!.checkForUpdates()}>Check for updates</Button>}</div>
    <Toggle label="Show what I'm playing on Discord" hint="People who can see your Discord profile will see the song" value={s.discordOn} onChange={(discordOn) => s.update({ discordOn })} />
    {s.discordOn && <><label className="field"><span>Discord application ID</span><input inputMode="numeric" placeholder="17 to 20 digits" value={s.discordId} onChange={(e) => s.update({ discordId: e.target.value.trim() })} /></label>
      <p className="muted" role="status">{bad ? 'That should be 17 to 20 digits.' : !s.discordId ? 'Make a free application called Gatefold at discord.com/developers, then copy its Application ID here.' : discord || 'Play a song to connect.'}</p></>}
  </Part>;
}

function MusicPart() {
  const s = useSettings(), spotify = useSpotify((x) => x.on), youtube = s.main === 'youtube', go = useUi.getState().go;
  return <Part title="Music">
    <Choice label="Main source" hint="Search and Home use this one. Your own files always work" value={s.main} options={opts({ spotify: 'Spotify', youtube: 'YouTube' })} onChange={(m) => { setMain(m); if (m === 'youtube' && !validKey(s.youtubeKey)) go('youtube'); }} />
    <div className="field row"><span>{youtube ? 'YouTube' : 'Spotify'}<small>{youtube ? (validKey(s.youtubeKey) ? 'Ready. The video stays on screen, with lyrics beside it' : 'Needs a free key first') : spotify ? 'Connected. Spotify shows lyrics in its own app only' : 'Not connected'}</small></span><Button kind="quiet" onClick={() => go(youtube ? 'youtube' : 'spotify')}>{youtube ? (validKey(s.youtubeKey) ? 'Change key' : 'Set up') : spotify ? 'Open' : 'Set up'}</Button></div>
  </Part>;
}

export function SettingsScreen() {
  const s = useSettings(), up = (p: Partial<S>) => s.update(p), th = useTheme(), active = activeProfile(th), rate = usePlayer((x) => x.rate), [used, setUsed] = useState<number>();
  useEffect(() => { navigator.storage?.estimate?.().then((e) => setUsed(e.usage)).catch(() => {}); }, []);
  return <div className="page settings"><h1>{t('preferences')}</h1>
    <Part title="General">
      <Choice label="Language" hint="Menus, headings and the player" value={s.language} options={opts({ en: 'English', es: 'Español', fr: 'Français', de: 'Deutsch', it: 'Italiano', nl: 'Nederlands', pl: 'Polski', pt: 'Português', tr: 'Türkçe', uk: 'Українська', ja: '日本語' })} onChange={(language) => up({ language })} />
      <Choice label="Default screen" value={s.startScreen} options={opts({ home: 'Home', search: 'Search', library: 'Library', liked: 'Liked songs', studio: 'Studio' })} onChange={(startScreen) => up({ startScreen })} />
      <Choice label="When Gatefold opens" value={s.startup} options={opts({ remember: 'Resume last song', fresh: 'Start fresh' })} onChange={(startup) => up({ startup })} />
      <Range label="Default volume" hint="Used when starting fresh" value={s.startVolume} min={0} max={100} unit="%" onChange={(startVolume) => up({ startVolume })} />
    </Part>
    {(canSpotify || canYouTube) && <MusicPart />}
    <Part title="Appearance">
      <Choice label="Active profile" value={active.id} options={allProfiles(th).map((p) => ({ value: p.id, name: p.name }))} onChange={(id) => th.apply(id)} />
      <Control path="motion.enabled" field={sections.motion.enabled} /><Control path="lyrics.style" field={sections.lyrics.style} />
      <div className="toolbar"><Button icon={Paintbrush} onClick={() => useUi.getState().go('studio')}>Open Appearance Studio</Button></div>
    </Part>
    <Part title="Playback">
      <Range label="Crossfade" hint="Overlaps the end of one song with the next" value={s.crossfade} min={0} max={12} unit=" s" onChange={(crossfade) => up({ crossfade })} />
      <Choice label="Playback speed" value={String(rate)} options={['0.5', '0.75', '1', '1.25', '1.5', '2'].map((v) => ({ value: v, name: `${v}×` }))} onChange={(v) => usePlayer.getState().setRate(+v)} />
      <Toggle label="Shuffle" value={s.shuffle} onChange={(v) => usePlayer.getState().setShuffle(v)} /><Toggle label="Spread out artists when shuffling" value={s.spreadArtists} onChange={(spreadArtists) => up({ spreadArtists })} />
      <Choice label="Repeat" value={s.repeat} options={opts({ off: 'Off', all: 'All', one: 'One song' })} onChange={(repeat) => up({ repeat })} />
    </Part>
    <Part title="Online">
      <Toggle label="Online services" hint="Audius for streaming, which rests while Spotify is connected, and LRCLIB for lyrics" value={s.online} onChange={(online) => up({ online })} />
      {s.online && <Toggle label="Find lyrics automatically" hint="Sends each song's title and artist to LRCLIB, a free lyrics library. Not used for Spotify songs" value={s.findLyrics} onChange={(findLyrics) => up({ findLyrics })} />}
    </Part>
    <Part title="Performance">
      <Choice label="Reduced motion" hint="Stops moving backgrounds and transitions everywhere" value={s.reducedMotion} options={opts({ system: 'Follow device', on: 'On', off: 'Off' })} onChange={(reducedMotion) => up({ reducedMotion })} />
      <Choice label="Animation performance" value={s.performance} options={opts({ smooth: 'Smoothest', balanced: 'Balanced', saver: 'Battery saver' })} onChange={(performance) => up({ performance })} />
      <Range label="Background detail" value={s.renderScale} min={40} max={100} step={10} unit="%" onChange={(renderScale) => up({ renderScale })} />
      <Toggle label="Hardware acceleration" hint="Asks the graphics chip to draw backgrounds" value={s.hardware} onChange={(hardware) => up({ hardware })} />
      <Toggle label="Pause backgrounds when the window isn't in use" value={s.pauseUnfocused} onChange={(pauseUnfocused) => up({ pauseUnfocused })} />
    </Part>
    {desktop && <DesktopPart />}
    <Part title="Data">
      <div className="toolbar"><Button kind="quiet" icon={FileUp} onClick={importProfile}>Import Profile</Button><Button kind="quiet" icon={Download} onClick={() => openDialog(<ExportDialog profile={{ ...active, theme: th.theme }} />)}>Export Profile</Button><Button kind="quiet" icon={Archive} onClick={() => void backup()}>Back up settings</Button><Button kind="quiet" icon={ArchiveRestore} onClick={restore}>Restore settings</Button></div>
      <p className="muted">A backup holds settings, profiles, playlists, likes and lyrics. Music files, artist photos and video backgrounds are not included.{used !== undefined && ` Gatefold is using ${bytes(used)} on this device.`}{!persistent && ' This browser is blocking storage, so changes will be lost when you close the page.'}</p>
    </Part>
  </div>;
}
