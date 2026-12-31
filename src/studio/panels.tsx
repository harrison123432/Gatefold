import { useState, type ReactNode } from 'react';
import { ImagePlus, Trash2, Video } from 'lucide-react';
import { db } from '../library/db';
import { shrinkImage } from '../library/importer';
import { toast } from '../app/ui';
import { contrast, readable } from '../theme/color';
import { BACKGROUND_PRESETS } from '../theme/presets';
import { backgroundFields, SCREENS, type ScreenKey } from '../theme/schema';
import { useTheme } from '../theme/store';
import { Button, Choice, pickFiles, Toggle } from '../ui/kit';
import { BgControls, Control, Controls } from './controls';

export const Group = ({ title, children, open = true }: { title: string; children: ReactNode; open?: boolean }) => <details className="group" open={open}><summary>{title}</summary><div>{children}</div></details>;

function ContrastNote({ fg, bg, name, path }: { fg: string; bg: string; name: string; path: string }) {
  const r = contrast(fg, bg);
  if (r >= 4.5) return null;
  return <p className="note">{name} is hard to read on this background ({r.toFixed(1)} to 1, aim for 4.5). <button className="link" onClick={() => useTheme.getState().set(path, readable(fg, bg))}>Fix it</button></p>;
}
export function ColoursPanel() {
  const c = useTheme((s) => s.theme.colors);
  return <><Group title="Main colours"><Controls section="colors" only={['primary', 'secondary', 'accent', 'highlight']} /></Group>
    <Group title="Surfaces"><Controls section="colors" only={['background', 'surface', 'sidebar', 'player', 'border']} /></Group>
    <Group title="Text and buttons"><Controls section="colors" only={['text', 'textMuted', 'button', 'buttonText']} />
      <ContrastNote name="Text" fg={c.text} bg={c.background} path="colors.text" /><ContrastNote name="Secondary text" fg={c.textMuted} bg={c.background} path="colors.textMuted" /><ContrastNote name="Button text" fg={c.buttonText} bg={c.button} path="colors.buttonText" /></Group></>;
}
export function InterfacePanel() {
  return <><Group title="Shape and spacing"><Controls section="layout" only={['radius', 'spacing', 'density', 'maxWidth']} /></Group>
    <Group title="Cards and buttons"><Controls section="layout" only={['cards', 'buttons', 'buttonShape']} /></Group>
    <Group title="Artwork"><Controls section="layout" only={['artSize', 'artShape', 'collection']} /></Group>
    <Group title="Text"><Controls section="type" /></Group></>;
}
export function LayoutPanel() {
  return <><Group title="Sidebar"><Controls section="sidebar" /></Group><Group title="Player"><Controls section="player" /></Group></>;
}
export function LyricsPanel() {
  const style = useTheme((s) => s.theme.lyrics.style);
  return <><Group title="Animation"><Controls section="lyrics" only={['style', ...(style === 'custom' ? ['fxFade', 'fxKaraoke', 'fxGlow', 'fxSlide', 'fxType'] : []), 'speed']} /></Group>
    <Group title="Highlight"><Controls section="lyrics" only={['highlight', 'intensity', 'scale']} /></Group>
    <Group title="Text"><Controls section="lyrics" only={['font', 'size', 'weight', 'align', 'lineSpacing', 'color', 'opacity', 'shadow']} /></Group>
    <Group title="Background" open={false}><BackgroundEditor screen="lyrics" /></Group></>;
}

async function chooseImage(screen: ScreenKey) {
  pickFiles('image/png,image/jpeg,image/webp,image/gif,image/avif', false, async ([f]) => {
    if (!f) return;
    try { useTheme.getState().patch(`backgrounds.${screen}`, { base: 'image', image: await shrinkImage(f, 2200, 0.82), ...(screen === 'app' ? {} : { custom: true }) }); } catch { toast(`${f.name} couldn't be read as a picture.`, { bad: true }); }
  });
}
async function chooseVideo(screen: ScreenKey) {
  pickFiles('video/mp4,video/webm', false, async ([f]) => {
    if (!f) return;
    if (!document.createElement('video').canPlayType(f.type)) { toast("This browser can't play that video type. MP4 and WebM work best.", { bad: true }); return; }
    if (f.size > 250e6) { toast('That video is over 250 MB. Try a shorter clip.', { bad: true }); return; }
    const id = crypto.randomUUID();
    try { await db.set('media', id, f); useTheme.getState().patch(`backgrounds.${screen}`, { base: 'video', video: id, animate: true }); } catch { toast("There isn't enough storage space for that video.", { bad: true }); }
  });
}

function BackgroundEditor({ screen }: { screen: ScreenKey }) {
  const bg = useTheme((s) => s.theme.backgrounds[screen]), patch = useTheme((s) => s.patch), path = `backgrounds.${screen}`;
  const own = screen === 'app' || (bg as { custom?: boolean }).custom;
  const picture = bg.base === 'artwork' || bg.base === 'artist' || bg.base === 'image' || bg.base === 'video';
  const canvas = ['aurora', 'particles', 'ribbons', 'visualiser'].includes(bg.effect), fx = bg.effect !== 'none';
  return <>
    {screen !== 'app' && <Toggle label={`Give ${SCREENS[screen].toLowerCase()} its own background`} value={!!own} onChange={(v) => patch(path, { custom: v })} />}
    {own && <>
      <div className="bg-presets">{BACKGROUND_PRESETS.map((p) => <button key={p.name} onClick={() => patch(path, { image: '', blur: 0, overlayOpacity: 0, ...p.bg })}><i style={{ background: p.bg.base === 'artwork' ? 'conic-gradient(from 40deg, #d9775b, #5a6ea8, #2f6b4a, #e9b96a, #d9775b)' : p.bg.base === 'solid' ? p.bg.c1 : `linear-gradient(${p.bg.angle}deg, ${p.bg.c1}, ${p.bg.c2}, ${p.bg.c3})` }} />{p.name}</button>)}</div>
      <BgControls screen={screen} only={['base']} />
      <div className="toolbar"><Button kind="quiet" icon={ImagePlus} onClick={() => chooseImage(screen)}>Upload image</Button><Button kind="quiet" icon={Video} onClick={() => chooseVideo(screen)}>Upload video</Button>
        {bg.image && bg.base === 'image' && <Button kind="quiet" icon={Trash2} onClick={() => patch(path, { image: '', base: 'gradient' })}>Remove image</Button>}</div>
      {bg.base === 'image' && !bg.image && <p className="note">Upload an image to see it here.</p>}{bg.base === 'video' && !bg.video && <p className="note">Upload an MP4 or WebM clip to see it here.</p>}
      {bg.base === 'theme' && <p className="note">Uses the Background colour from the Colours tab.</p>}
      {bg.base === 'artist' && <p className="note">Add artist photos on each artist's page. Until then, the album artwork is used.</p>}
      <BgControls screen={screen} only={[...(bg.base === 'theme' && !fx ? [] : bg.base === 'solid' && !fx ? (['c1'] as const) : (['c1', 'c2', 'c3'] as const)), ...(bg.base === 'gradient' || bg.effect === 'flow' ? (['angle'] as const) : []), 'syncArt', 'opacity', ...(picture ? (['blur'] as const) : []), 'overlay', 'overlayOpacity', 'transition']} />
      <h3>Movement</h3>
      <BgControls screen={screen} only={['effect']} />
      {(fx || bg.base === 'video') && <BgControls screen={screen} only={['animate']} />}
      {fx && <><BgControls screen={screen} only={['intensity', 'speed', ...(bg.effect === 'visualiser' ? [] : (['direction'] as const)), ...(canvas ? (['effectOpacity', 'effectBlur'] as const) : []), ...(canvas && bg.effect !== 'visualiser' ? (['reactive'] as const) : [])]} />
        {bg.effect === 'drift' && !picture && <p className="note">Slow drift moves pictures and gradients. Choose a gradient, artwork or image to see it.</p>}</>}
    </>}
  </>;
}
export function BackgroundPanel({ screen, setScreen }: { screen: ScreenKey; setScreen(s: ScreenKey): void }) {
  return <><Choice label="Editing" value={screen} options={(Object.keys(SCREENS) as ScreenKey[]).map((k) => ({ value: k, name: SCREENS[k] }))} onChange={setScreen} /><BackgroundEditor key={screen} screen={screen} /></>;
}
export function MotionPanel() {
  const b = useTheme((s) => s.theme.backgrounds), set = useTheme((s) => s.set);
  const keys = (Object.keys(SCREENS) as ScreenKey[]).filter((k) => k === 'app' || (b[k] as { custom?: boolean }).custom);
  return <><Group title="Everything"><Controls section="motion" /><p className="note">Your device's reduced-motion choice always wins. You can also set it in Settings.</p></Group>
    <Group title="Each background">{keys.map((k) => <div key={k}><Control path={`backgrounds.${k}.effect`} field={{ ...backgroundFields.effect, label: SCREENS[k] } as typeof backgroundFields.effect} />{b[k].effect !== 'none' && <Toggle label={`Animate ${SCREENS[k].toLowerCase()}`} value={b[k].animate} onChange={(v) => set(`backgrounds.${k}.animate`, v)} />}</div>)}</Group></>;
}
export const useScreen = () => useState<ScreenKey>('app');
