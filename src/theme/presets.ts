import { defaultTheme, merge, type Background, type DeepPartial, type Theme } from './schema';

export interface Profile { id: string; name: string; description: string; creator: string; builtin?: boolean; updatedAt: number; theme: Theme }

const preset = (id: string, name: string, description: string, patch: DeepPartial<Theme>): Profile => ({
  id, name, description, creator: 'Gatefold', builtin: true, updatedAt: 0, theme: merge(defaultTheme(), patch),
});

/** Presets are recreated from code and never written to storage, so edits can't change the originals. */
export const PRESETS: readonly Profile[] = [
  preset('midnight', 'Midnight', 'Almost black, white type and a quiet purple accent.', {
    backgrounds: {
      player: { custom: true, base: 'artwork', blur: 70, overlay: '#0b0b0e', overlayOpacity: 74 },
      lyrics: { custom: true, base: 'gradient', c1: '#0b0b0e', c2: '#221a38', c3: '#0b0b0e', angle: 160, syncArt: true, overlay: '#0b0b0e', overlayOpacity: 45 },
    },
  }),
  preset('arctic', 'Arctic', 'Deep navy, ice blue and a slow glow.', {
    colors: {
      primary: '#a9e4ff', secondary: '#4d7ea8', accent: '#6fd3ff', background: '#071525', surface: '#0f2338', sidebar: '#0a1b2e', player: '#0e2136',
      text: '#eef8ff', textMuted: '#94b3cb', highlight: '#17344f', button: '#bfeaff', buttonText: '#06182a', border: '#1d3c58',
    },
    type: { ui: 'Figtree', display: 'Sora', headingWeight: 500 },
    layout: { radius: 20, cards: 'glass', buttons: 'solid' },
    sidebar: { style: 'floating', opacity: 60, blur: 22 },
    player: { position: 'floating', opacity: 72, blur: 26, artwork: 'glow' },
    lyrics: { style: 'glow', font: 'Sora', weight: 500, highlight: '#d4f3ff', color: '#a5cbe4', intensity: 70 },
    backgrounds: {
      app: { base: 'gradient', c1: '#071525', c2: '#0d3350', c3: '#0a1d33', angle: 200, animate: true, effect: 'aurora', intensity: 45, speed: 30, effectOpacity: 45 },
      player: { custom: true, base: 'gradient', c1: '#061321', c2: '#11476b', c3: '#0a2036', angle: 190, animate: true, effect: 'aurora', intensity: 60, speed: 35, effectOpacity: 60 },
      lyrics: { custom: true, base: 'gradient', c1: '#061321', c2: '#0f3f61', c3: '#071a2d', angle: 170, animate: true, effect: 'particles', intensity: 40, speed: 30, effectOpacity: 55 },
    },
  }),
  preset('minimal', 'Minimal', 'Neutral greys, no movement, easy to read.', {
    colors: {
      primary: '#ffffff', secondary: '#8c8c8c', accent: '#e6e6e6', background: '#1c1c1c', surface: '#262626', sidebar: '#1c1c1c', player: '#222222',
      text: '#fafafa', textMuted: '#b4b4b4', highlight: '#333333', button: '#fafafa', buttonText: '#1c1c1c', border: '#363636',
    },
    type: { ui: 'Geist', display: 'Geist', headingWeight: 500, headingScale: 85 },
    layout: { radius: 6, cards: 'plain', buttons: 'outline', buttonShape: 'match' },
    player: { progress: 'line', expandedLayout: 'centred' },
    motion: { enabled: false, ui: false },
    lyrics: { style: 'minimal', font: 'Geist', size: 28, weight: 500, highlight: '#ffffff', color: '#c8c8c8', opacity: 45, scale: 100, intensity: 100 },
    home: { widgets: ['lyric', 'stats'] },
  }),
  preset('sunset', 'Sunset', 'Burgundy and orange with warm, low light.', {
    colors: {
      primary: '#ffb27a', secondary: '#a4505a', accent: '#ff8a4c', background: '#250b16', surface: '#3a1422', sidebar: '#2d0e1a', player: '#36121f',
      text: '#fff1e6', textMuted: '#d3a59c', highlight: '#53202d', button: '#ff9a5c', buttonText: '#2b0b12', border: '#57242f',
    },
    type: { ui: 'Figtree', display: 'Fraunces', headingWeight: 500, headingScale: 110 },
    layout: { radius: 18, cards: 'filled', buttons: 'gradient', artShape: 'rounded' },
    sidebar: { opacity: 55, blur: 24 },
    player: { opacity: 80, blur: 24, artwork: 'vinyl' },
    motion: { uiSpeed: 340 },
    lyrics: { style: 'slide', font: 'Fraunces', weight: 500, size: 38, highlight: '#ffd9b0', color: '#e9b5a0', speed: 700 },
    backgrounds: {
      app: { base: 'gradient', c1: '#250b16', c2: '#5a1c2a', c3: '#2a0c18', angle: 25, animate: true, effect: 'flow', speed: 25, intensity: 45, transition: 1600 },
      player: { custom: true, base: 'gradient', c1: '#2a0b17', c2: '#8a3325', c3: '#4a1424', angle: 10, animate: true, effect: 'aurora', speed: 25, intensity: 50, effectOpacity: 45, transition: 1600 },
      lyrics: { custom: true, base: 'gradient', c1: '#2a0b17', c2: '#7a2a28', c3: '#35101d', angle: 170, animate: true, effect: 'flow', speed: 25, transition: 1600 },
    },
  }),
];

export const BACKGROUND_PRESETS: { name: string; bg: Partial<Background> }[] = [
  { name: 'Ink', bg: { base: 'solid', c1: '#0d0f14' } },
  { name: 'Reef', bg: { base: 'gradient', c1: '#04222b', c2: '#0b5a5e', c3: '#0a2c3d', angle: 150 } },
  { name: 'Ember', bg: { base: 'gradient', c1: '#1d0b0a', c2: '#7c2a17', c3: '#2a0f0d', angle: 20 } },
  { name: 'Orchid', bg: { base: 'gradient', c1: '#1a0f24', c2: '#5b2a5c', c3: '#221331', angle: 210 } },
  { name: 'Moss', bg: { base: 'gradient', c1: '#0e1a12', c2: '#2f4d2c', c3: '#121f18', angle: 170 } },
  { name: 'Dusk', bg: { base: 'gradient', c1: '#141a33', c2: '#6a4258', c3: '#1d1f3d', angle: 185 } },
  { name: 'Paper', bg: { base: 'gradient', c1: '#f3f1ec', c2: '#e2ded4', c3: '#f7f6f2', angle: 160 } },
  { name: 'Artwork', bg: { base: 'artwork', blur: 60, overlay: '#000000', overlayOpacity: 55 } },
];
