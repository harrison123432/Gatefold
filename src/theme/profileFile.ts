import { backgroundFields, defaultTheme, HOME_SECTIONS, sections, SCREENS, WIDGETS, type Field, type HomeId, type HomeSection, type ScreenKey, type Theme, type WidgetId } from './schema';

export const FORMAT = 'gatefold-theme';
export const VERSION = 1;
export const MAX_FILE_BYTES = 24 * 1024 * 1024;
const IMAGE = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+=*$/;

export interface ProfileFile { format: string; version: number; name: string; description: string; creator: string; exportedAt: string; theme: Theme }
export interface ImportResult { name: string; description: string; creator: string; theme: Theme; warnings: string[] }
export class ProfileError extends Error {}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, max) : '');

/** Returns a safe value for a field, or undefined if the given one can't be used. */
export function clean(f: Field, v: unknown): string | number | boolean | undefined {
  switch (f.k) {
    case 'color': {
      if (typeof v !== 'string') return;
      const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v.trim());
      if (!m) return;
      const h = m[1].toLowerCase();
      return '#' + (h.length === 3 ? [...h].map((c) => c + c).join('') : h);
    }
    case 'num': return typeof v === 'number' && Number.isFinite(v) && v >= f.min && v <= f.max ? v : undefined;
    case 'enum': return typeof v === 'string' && f.o.includes(v) ? v : undefined;
    case 'bool': return typeof v === 'boolean' ? v : undefined;
    // Only raster image data is accepted: no links, SVG or anything that could load or run code.
    case 'media': return v === '' || (typeof v === 'string' && IMAGE.test(v)) ? (v as string) : undefined;
  }
}

function readFields(spec: Record<string, Field>, raw: unknown, into: Obj, where: string, warn: string[], extra: string[] = []) {
  if (raw === undefined) return;
  if (!isObj(raw)) { warn.push(`“${where}” isn't a group of settings, so defaults were used.`); return; }
  for (const key of Object.keys(raw)) {
    if (extra.includes(key)) continue;
    const f = Object.hasOwn(spec, key) ? spec[key] : undefined;
    const name = `${where}.${key}`.slice(0, 80);
    if (!f) { warn.push(`“${name}” isn't supported and was ignored.`); continue; }
    if (f.k === 'media' && key === 'video' && raw[key]) { warn.push(`“${name}”: videos can't travel in a profile. Add one after importing.`); continue; }
    const v = clean(f, raw[key]);
    if (v === undefined) warn.push(`“${name}” has a value Gatefold can't use, so the default was kept.`);
    else into[key] = v;
  }
}

/** Turns untrusted JSON text into a complete, safe theme. Nothing from the file is ever run or used as markup. */
export function parseProfile(source: string): ImportResult {
  if (source.length > MAX_FILE_BYTES) throw new ProfileError('That file is too large to be a profile (the limit is 24 MB).');
  let raw: unknown;
  try { raw = JSON.parse(source); } catch { throw new ProfileError("That file isn't valid JSON, so it can't be read as a profile."); }
  if (!isObj(raw) || raw.format !== FORMAT) throw new ProfileError("That JSON file isn't a Gatefold profile. Look for a file ending in .theme.json.");
  if (typeof raw.version !== 'number') throw new ProfileError('That profile has no version number, so it may be damaged.');
  if (!isObj(raw.theme)) throw new ProfileError('That profile has no theme settings in it.');
  const warnings: string[] = [];
  if (raw.version > VERSION) warnings.push('This profile was made with a newer version of Gatefold. Some settings may be missing.');

  const theme = defaultTheme();
  const t = raw.theme;
  for (const key of Object.keys(t)) {
    if (Object.hasOwn(sections, key)) {
      readFields(sections[key as keyof typeof sections] as Record<string, Field>, t[key], (theme as unknown as Obj)[key] as Obj, key, warnings);
    } else if (key === 'backgrounds' && isObj(t.backgrounds)) {
      for (const s of Object.keys(t.backgrounds)) {
        if (!Object.hasOwn(SCREENS, s)) { warnings.push(`“backgrounds.${s.slice(0, 40)}” isn't a screen in Gatefold and was ignored.`); continue; }
        const src = t.backgrounds[s];
        const target = theme.backgrounds[s as ScreenKey] as unknown as Obj;
        readFields(backgroundFields, src, target, `backgrounds.${s}`, warnings, s === 'app' ? [] : ['custom']);
        if (s !== 'app' && isObj(src) && typeof src.custom === 'boolean') target.custom = src.custom;
      }
    } else if (key === 'home' && isObj(t.home)) {
      theme.home = readHome(t.home, theme.home, warnings);
    } else warnings.push(`“${key.slice(0, 40)}” isn't supported and was ignored.`);
  }
  return { name: text(raw.name, 60) || 'Imported profile', description: text(raw.description, 300), creator: text(raw.creator, 60), theme, warnings };
}

function readHome(raw: Obj, fallback: Theme['home'], warn: string[]): Theme['home'] {
  const seen = new Map<HomeId, HomeSection>();
  if (Array.isArray(raw.sections)) {
    for (const s of raw.sections.slice(0, 50)) {
      if (isObj(s) && typeof s.id === 'string' && Object.hasOwn(HOME_SECTIONS, s.id)) {
        const size = s.size === 'half' || s.size === 'full' || s.size === 'large' ? s.size : 'full';
        seen.set(s.id as HomeId, { id: s.id as HomeId, visible: s.visible !== false, size });
      } else warn.push("A home screen section in this profile isn't supported and was ignored.");
    }
  }
  const rest = fallback.sections.filter((s) => !seen.has(s.id));
  const widgets = Array.isArray(raw.widgets)
    ? [...new Set(raw.widgets.filter((w): w is WidgetId => typeof w === 'string' && Object.hasOwn(WIDGETS, w)))]
    : fallback.widgets;
  return { sections: [...seen.values(), ...rest], widgets };
}

export function serialiseProfile(p: { name: string; description: string; creator: string; theme: Theme }): { json: string; droppedVideo: boolean } {
  let droppedVideo = false;
  const theme = structuredClone(p.theme);
  for (const bg of Object.values(theme.backgrounds)) if (bg.video) { bg.video = ''; if (bg.base === 'video') bg.base = 'gradient'; droppedVideo = true; }
  const file: ProfileFile = { format: FORMAT, version: VERSION, name: p.name, description: p.description, creator: p.creator, exportedAt: new Date().toISOString(), theme };
  return { json: JSON.stringify(file, null, 2), droppedVideo };
}

export const profileFilename = (name: string) =>
  `${name.trim().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'Profile'}.theme.json`;
