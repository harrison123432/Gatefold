import type { CSSProperties } from 'react';
import { alpha } from './color';
import type { Theme } from './schema';

export const fontStack = (f: string) => (f === 'System' ? 'system-ui, sans-serif' : `"${f}", ${/Fraunces|Newsreader|Serif/.test(f) ? 'Georgia, serif' : /Mono/.test(f) ? 'monospace' : 'system-ui, sans-serif'}`);

/** Converts a theme to CSS custom properties. The app sets them on its root; previews set them on a small box. */
export function cssVars(t: Theme, accent = t.colors.accent): CSSProperties {
  const c = t.colors, l = t.layout;
  const card = {
    plain: ['transparent', 'transparent', 'none'],
    filled: [c.surface, 'transparent', 'none'],
    outlined: ['transparent', c.border, 'none'],
    glass: [alpha(c.surface, 0.45), alpha(c.text, 0.09), 'none'],
    raised: [c.surface, 'transparent', '0 10px 30px rgba(0,0,0,.28)'],
  }[l.cards];
  const btn = {
    solid: [c.button, c.buttonText, 'transparent'],
    soft: [alpha(c.button, 0.18), c.text, 'transparent'],
    outline: ['transparent', c.text, alpha(c.button, 0.6)],
    gradient: [`linear-gradient(120deg, ${c.button}, ${accent})`, c.buttonText, 'transparent'],
  }[l.buttons];
  const gap = (n: number) => `${(n * l.spacing) / 100}px`;
  return {
    '--bg': c.background, '--surface': c.surface, '--text': c.text, '--muted': c.textMuted, '--primary': c.primary, '--secondary': c.secondary,
    '--accent': accent, '--highlight': c.highlight, '--line': c.border, '--button': c.button, '--button-text': c.buttonText,
    '--side-bg': alpha(c.sidebar, t.sidebar.opacity / 100), '--side-blur': `${t.sidebar.blur}px`, '--side-w': `${t.sidebar.width}px`,
    '--player-bg': alpha(c.player, t.player.opacity / 100), '--player-blur': `${t.player.blur}px`,
    '--card-bg': card[0], '--card-line': card[1], '--card-shadow': card[2], '--card-pad': l.cards === 'plain' ? '0px' : gap(12),
    '--btn-bg': btn[0], '--btn-text': btn[1], '--btn-line': btn[2],
    '--btn-radius': { pill: '99px', match: `${l.radius}px`, square: '0px' }[l.buttonShape],
    '--radius': `${l.radius}px`, '--radius-s': `${l.radius * 0.55}px`,
    '--art-radius': { rounded: `${l.radius * 0.7}px`, square: '0px', circle: '50%', arch: '999px 999px 6px 6px' }[l.artShape],
    '--art': `${l.artSize}px`, '--max': `${l.maxWidth}px`, '--gap': gap(20), '--gap-s': gap(10), '--gap-l': gap(38),
    '--row': { compact: '46px', comfortable: '58px', spacious: '72px' }[l.density],
    '--font': fontStack(t.type.ui), '--display': fontStack(t.type.display), '--fs': `${(16 * t.type.scale) / 100}px`,
    '--hw': t.type.headingWeight, '--hs': t.type.headingScale / 100, '--ms': `${t.motion.uiSpeed}ms`,
  } as CSSProperties;
}

const loaded = new Set<string>();
/** Fetches a font family only when a theme uses it. */
export function loadFont(name: string) {
  if (name === 'System' || loaded.has(name)) return;
  loaded.add(name);
  const single = name === 'DM Serif Display' || name === 'Bebas Neue';
  const range = { Onest: '100..900', Geist: '100..900', Figtree: '300..900', Sora: '100..800', Manrope: '200..800', Outfit: '100..900', 'Space Grotesk': '300..700', Syne: '400..800', Unbounded: '200..900', 'Atkinson Hyperlegible': '400;700', Fraunces: '100..900', Newsreader: '200..800', 'JetBrains Mono': '100..800' }[name];
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${name.replace(/ /g, '+')}${single ? '' : `:wght@${range}`}&display=swap`;
  document.head.append(link);
}
export const loadThemeFonts = (t: Theme) => [t.type.ui, t.type.display, t.lyrics.font].forEach(loadFont);
