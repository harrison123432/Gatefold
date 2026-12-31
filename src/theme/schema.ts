/**
 * The single source of truth for everything a profile can change.
 * Defaults, TypeScript types, import validation and the Studio's controls are all derived from here,
 * so adding a setting means adding one line.
 */
export type Field =
  | { k: 'color'; d: string; label: string }
  | { k: 'num'; d: number; min: number; max: number; step: number; unit: string; label: string }
  | { k: 'enum'; d: string; o: readonly string[]; names: readonly string[]; label: string }
  | { k: 'bool'; d: boolean; label: string }
  | { k: 'media'; d: string; label: string };

const color = (label: string, d: string) => ({ k: 'color', d, label }) as const;
const num = (label: string, d: number, min: number, max: number, unit = '', step = 1) =>
  ({ k: 'num', d, min, max, step, unit, label }) as const;
const bool = (label: string, d: boolean) => ({ k: 'bool', d, label }) as const;
const media = (label: string) => ({ k: 'media', d: '', label }) as const;
/** Options are written as { storedValue: 'Shown name' }. */
const pick = <const O extends Record<string, string>>(label: string, d: keyof O & string, o: O) =>
  ({ k: 'enum', d: d as keyof O & string, o: Object.keys(o) as (keyof O & string)[], names: Object.values(o) as string[], label }) as const;

export const FONTS = {
  Onest: 'Onest', Geist: 'Geist', Figtree: 'Figtree', Sora: 'Sora', Manrope: 'Manrope', Outfit: 'Outfit',
  'Space Grotesk': 'Space Grotesk', Syne: 'Syne', Unbounded: 'Unbounded', 'Atkinson Hyperlegible': 'Atkinson Hyperlegible',
  Fraunces: 'Fraunces', Newsreader: 'Newsreader', 'DM Serif Display': 'DM Serif Display', 'Bebas Neue': 'Bebas Neue',
  'JetBrains Mono': 'JetBrains Mono', System: 'System default',
} as const;

export const sections = {
  colors: {
    primary: color('Primary', '#c4b2f5'),
    secondary: color('Secondary', '#6f6885'),
    accent: color('Accent', '#a78bfa'),
    background: color('Background', '#0b0b0e'),
    surface: color('Cards and panels', '#16161b'),
    sidebar: color('Sidebar', '#111115'),
    player: color('Player', '#17171d'),
    text: color('Text', '#f5f4f8'),
    textMuted: color('Secondary text', '#a09dac'),
    highlight: color('Highlight', '#2a2636'),
    button: color('Buttons', '#f5f4f8'),
    buttonText: color('Button text', '#121216'),
    border: color('Borders', '#27262e'),
  },
  type: {
    ui: pick('Interface font', 'Onest', FONTS),
    display: pick('Heading font', 'Onest', FONTS),
    scale: num('Text size', 100, 85, 125, '%'),
    headingWeight: num('Heading weight', 600, 300, 900, '', 100),
    headingScale: num('Heading size', 100, 70, 150, '%', 5),
  },
  layout: {
    radius: num('Corner radius', 14, 0, 32, 'px'),
    spacing: num('Spacing', 100, 60, 150, '%', 5),
    density: pick('List density', 'comfortable', { compact: 'Compact', comfortable: 'Comfortable', spacious: 'Spacious' }),
    cards: pick('Card design', 'plain', { plain: 'Plain', filled: 'Filled', outlined: 'Outlined', glass: 'Glass', raised: 'Raised' }),
    buttons: pick('Button style', 'solid', { solid: 'Solid', soft: 'Soft', outline: 'Outline', gradient: 'Gradient' }),
    buttonShape: pick('Button shape', 'pill', { pill: 'Pill', match: 'Match corners', square: 'Square' }),
    artSize: num('Artwork size', 172, 110, 280, 'px', 2),
    artShape: pick('Artwork shape', 'rounded', { rounded: 'Rounded', square: 'Square', circle: 'Circle', arch: 'Arch' }),
    collection: pick('Album layout', 'grid', { grid: 'Grid', list: 'List', wall: 'Artwork wall' }),
    maxWidth: num('Content width', 1400, 900, 2200, 'px', 20),
  },
  sidebar: {
    position: pick('Position', 'left', { left: 'Left', right: 'Right' }),
    style: pick('Style', 'flush', { flush: 'Flush', floating: 'Floating' }),
    width: num('Width', 232, 190, 340, 'px', 2),
    collapsed: bool('Collapse to icons', false),
    opacity: num('Opacity', 100, 0, 100, '%'),
    blur: num('Backdrop blur', 0, 0, 40, 'px'),
    showPlaylists: bool('List playlists', true),
  },
  player: {
    position: pick('Position', 'bottom', { bottom: 'Bottom bar', floating: 'Floating', top: 'Top bar' }),
    opacity: num('Opacity', 100, 0, 100, '%'),
    blur: num('Backdrop blur', 0, 0, 40, 'px'),
    progress: pick('Progress style', 'wave', { wave: 'Waveform', bar: 'Bar', line: 'Thin line' }),
    artwork: pick('Artwork presentation', 'sleeve', { sleeve: 'Sleeve', vinyl: 'Vinyl', disc: 'Spinning disc', tilt: '3D tilt', glow: 'Glow' }),
    expandedLayout: pick('Expanded layout', 'split', { split: 'Side by side', centred: 'Centred', reversed: 'Lyrics first' }),
    accentFromArt: bool('Take accent colour from artwork', false),
  },
  motion: {
    enabled: bool('Background animations', true),
    ui: bool('Interface transitions', true),
    uiSpeed: num('Transition length', 220, 80, 700, 'ms', 10),
  },
  lyrics: {
    style: pick('Animation style', 'fade', {
      fade: 'Fade', karaoke: 'Karaoke', glow: 'Glow', slide: 'Slide', typewriter: 'Typewriter', minimal: 'Minimal', custom: 'Custom',
    }),
    fxFade: bool('Fade', true),
    fxKaraoke: bool('Karaoke', true),
    fxGlow: bool('Glow', false),
    fxSlide: bool('Slide', false),
    fxType: bool('Typewriter', false),
    speed: num('Animation length', 450, 100, 1500, 'ms', 50),
    font: pick('Font', 'Onest', FONTS),
    size: num('Font size', 34, 16, 72, 'px'),
    weight: num('Font weight', 600, 300, 900, '', 100),
    align: pick('Alignment', 'left', { left: 'Left', center: 'Centre', right: 'Right' }),
    lineSpacing: num('Line spacing', 135, 100, 240, '%', 5),
    highlight: color('Highlight colour', '#ffffff'),
    color: color('Text colour', '#cfccd9'),
    intensity: num('Highlight intensity', 60, 0, 100, '%'),
    opacity: num('Other lines opacity', 34, 5, 100, '%'),
    shadow: num('Text shadow', 0, 0, 100, '%'),
    scale: num('Current line scale', 104, 100, 150, '%'),
  },
} as const;

export const backgroundFields = {
  base: pick('Type', 'theme', {
    theme: 'Theme background colour', solid: 'Solid colour', gradient: 'Gradient', artwork: 'Album artwork', artist: 'Artist photo', image: 'Your image', video: 'Your video',
  }),
  c1: color('Colour 1', '#171226'),
  c2: color('Colour 2', '#5b3fa0'),
  c3: color('Colour 3', '#2b4a8a'),
  angle: num('Gradient direction', 160, 0, 360, '°', 5),
  image: media('Image'),
  video: media('Video'),
  opacity: num('Opacity', 100, 0, 100, '%'),
  blur: num('Blur', 0, 0, 100, 'px'),
  overlay: color('Overlay colour', '#000000'),
  overlayOpacity: num('Overlay strength', 0, 0, 100, '%'),
  syncArt: bool('Match colours to album artwork', false),
  animate: bool('Animate this background', false),
  effect: pick('Animation', 'none', {
    none: 'None', drift: 'Slow drift', flow: 'Moving gradient', aurora: 'Blurred colours', particles: 'Particles', ribbons: 'Ribbons', visualiser: 'Audio visualiser',
  }),
  intensity: num('Intensity', 50, 0, 100, '%'),
  speed: num('Speed', 40, 5, 200, '%', 5),
  effectOpacity: num('Animation opacity', 60, 0, 100, '%'),
  effectBlur: num('Animation blur', 0, 0, 60, 'px'),
  direction: num('Movement direction', 45, 0, 360, '°', 5),
  reactive: bool('React to the music', false),
  transition: num('Song change transition', 900, 0, 4000, 'ms', 100),
} as const;

export const SCREENS = { app: 'Whole app', home: 'Home', library: 'Library', search: 'Search', studio: 'Studio', player: 'Expanded player', lyrics: 'Lyrics' } as const;
export type ScreenKey = keyof typeof SCREENS;

export const HOME_SECTIONS = {
  now: 'On now', station: 'Endless station', widgets: 'Widgets', recent: 'Recently played', artists: 'Favourite artists',
  mixes: 'Recommended playlists', added: 'Recently added', albums: 'Featured albums',
} as const;
export type HomeId = keyof typeof HOME_SECTIONS;
export const WIDGETS = { lyric: 'Lyric line', visual: 'Visualiser', profile: 'Quick profiles', stats: 'Listening stats', clock: 'Clock' } as const;
export type WidgetId = keyof typeof WIDGETS;
export type HomeSize = 'half' | 'full' | 'large';
export interface HomeSection { id: HomeId; visible: boolean; size: HomeSize }

type Value<F> = F extends { k: 'num' } ? number : F extends { k: 'bool' } ? boolean : F extends { k: 'enum'; o: readonly (infer O)[] } ? O : string;
type Values<S> = { -readonly [K in keyof S]: Value<S[K]> };
export type SectionKey = keyof typeof sections;
export type Background = Values<typeof backgroundFields>;
export type Theme = { [S in SectionKey]: Values<(typeof sections)[S]> } & {
  backgrounds: { app: Background } & { [K in Exclude<ScreenKey, 'app'>]: Background & { custom: boolean } };
  home: { sections: HomeSection[]; widgets: WidgetId[] };
};

const defaultsOf = <S extends Record<string, Field>>(s: S) =>
  Object.fromEntries(Object.entries(s).map(([k, f]) => [k, f.d])) as Values<S>;

export function defaultTheme(): Theme {
  const bg = () => defaultsOf(backgroundFields);
  const out = Object.fromEntries(Object.entries(sections).map(([k, s]) => [k, defaultsOf(s as Record<string, Field>)]));
  return {
    ...(out as unknown as Omit<Theme, 'backgrounds' | 'home'>),
    backgrounds: {
      app: bg(),
      ...(Object.fromEntries(
        (Object.keys(SCREENS) as ScreenKey[]).filter((k) => k !== 'app').map((k) => [k, { custom: false, ...bg() }]),
      ) as Omit<Theme['backgrounds'], 'app'>),
    },
    home: {
      sections: (Object.keys(HOME_SECTIONS) as HomeId[]).map((id) => ({
        id, visible: true, size: id === 'recent' || id === 'artists' ? 'half' : 'full',
      })),
      widgets: ['lyric', 'visual', 'profile', 'stats'],
    },
  };
}

export type DeepPartial<T> = { [K in keyof T]?: T[K] extends (infer _)[] ? T[K] : T[K] extends object ? DeepPartial<T[K]> : T[K] };
export function merge<T>(base: T, patch: DeepPartial<T>): T {
  const out = { ...base } as Record<string, unknown>;
  for (const [k, v] of Object.entries(patch as object)) {
    const cur = out[k];
    out[k] = v && typeof v === 'object' && !Array.isArray(v) && cur && typeof cur === 'object' ? merge(cur, v) : v;
  }
  return out as T;
}
export function setPath<T>(obj: T, path: string, value: unknown): T {
  const [head, ...rest] = path.split('.');
  const o = obj as Record<string, unknown>;
  return { ...o, [head]: rest.length ? setPath(o[head], rest.join('.'), value) : value } as T;
}
export const getPath = (obj: unknown, path: string): unknown =>
  path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], obj);

/** The background a screen should use: its own if switched on, otherwise the app's. */
export const backgroundFor = (t: Theme, s: ScreenKey): Background =>
  s !== 'app' && t.backgrounds[s].custom ? t.backgrounds[s] : t.backgrounds.app;
