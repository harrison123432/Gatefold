import { create } from 'zustand';
import { db, saveSoon } from '../library/db';
import { PRESETS, type Profile } from './presets';
import { defaultTheme, getPath, merge, setPath, type Theme } from './schema';
import { parseProfile, serialiseProfile } from './profileFile';

interface Snapshot { activeId: string; theme: Theme }
export interface Applied { name: string; at: number; activeId: string; theme: Theme }
interface ThemeState {
  /** What the app shows right now, including unsaved edits. */
  theme: Theme;
  activeId: string;
  saved: Profile[];
  previous: Applied[];
  undo: Snapshot[];
  redo: Snapshot[];
  /** A profile being tried on; nothing is changed until it is applied. */
  trying: Profile | null;
  set(path: string, value: unknown): void;
  patch(path: string, value: object): void;
  replace(theme: Theme): void;
  undoOnce(): void;
  redoOnce(): void;
  apply(id: string): void;
  reset(section?: string): void;
  save(): void;
  saveAs(name: string, description?: string, creator?: string, theme?: Theme, apply?: boolean): string;
  rename(id: string, name: string, description?: string): void;
  duplicate(id: string): void;
  remove(id: string): () => void;
  restore(a: Applied): void;
  tryOn(p: Profile | null): void;
}
const newId = () => crypto.randomUUID();
export const allProfiles = (s: { saved: Profile[] }): Profile[] => [...PRESETS, ...s.saved];
const find = (s: { saved: Profile[] }, id: string) => allProfiles(s).find((p) => p.id === id) ?? PRESETS[0];

let lastPath = '', lastAt = 0;
let onSaveError: (e: unknown) => void = () => {};
export const reportSaveErrors = (f: typeof onSaveError) => { onSaveError = f; };

export const useTheme = create<ThemeState>((set, get) => {
  const change = (theme: Theme, activeId = get().activeId, path = '') => {
    const s = get(), now = Date.now();
    // Dragging one slider counts as a single step to undo.
    const same = path !== '' && path === lastPath && now - lastAt < 700;
    lastPath = path; lastAt = now;
    set({ theme, activeId, trying: null, redo: [], undo: same ? s.undo : [...s.undo, { activeId: s.activeId, theme: s.theme }].slice(-60) });
  };
  const remember = () => {
    const s = get();
    return [{ name: find(s, s.activeId).name, at: Date.now(), activeId: s.activeId, theme: s.theme }, ...s.previous].slice(0, 8);
  };
  return {
    theme: PRESETS[0].theme, activeId: PRESETS[0].id, saved: [], previous: [], undo: [], redo: [], trying: null,
    set: (path, value) => { if (getPath(get().theme, path) !== value) change(setPath(get().theme, path, value), undefined, path); },
    patch: (path, value) => change(setPath(get().theme, path, { ...(getPath(get().theme, path) as object), ...value })),
    replace: (theme) => change(theme),
    undoOnce: () => set((s) => { const p = s.undo.at(-1); lastPath = ''; return p ? { ...p, undo: s.undo.slice(0, -1), redo: [...s.redo, { activeId: s.activeId, theme: s.theme }] } : s; }),
    redoOnce: () => set((s) => { const p = s.redo.at(-1); lastPath = ''; return p ? { ...p, redo: s.redo.slice(0, -1), undo: [...s.undo, { activeId: s.activeId, theme: s.theme }] } : s; }),
    apply: (id) => { const previous = remember(); change(find(get(), id).theme, id); set({ previous, trying: null }); },
    reset: (section) => {
      const base = find(get(), get().activeId).theme;
      change(section ? setPath(get().theme, section, getPath(base, section)) : base);
    },
    save: () => set((s) => ({ saved: s.saved.map((p) => (p.id === s.activeId ? { ...p, theme: s.theme, updatedAt: Date.now() } : p)) })),
    saveAs: (name, description = '', creator = '', theme = get().theme, apply = true) => {
      const p: Profile = { id: newId(), name, description, creator, theme, updatedAt: Date.now() };
      const previous = apply ? remember() : get().previous;
      set((s) => ({ saved: [...s.saved, p], previous }));
      if (apply) { change(theme, p.id); set({ trying: null }); }
      return p.id;
    },
    rename: (id, name, description) => set((s) => ({ saved: s.saved.map((p) => (p.id === id ? { ...p, name, description: description ?? p.description, updatedAt: Date.now() } : p)) })),
    duplicate: (id) => { const p = find(get(), id); get().saveAs(`${p.name} copy`, p.description, p.creator, id === get().activeId ? get().theme : p.theme, false); },
    remove: (id) => {
      const before = get();
      set((s) => ({ saved: s.saved.filter((p) => p.id !== id), activeId: s.activeId === id ? PRESETS[0].id : s.activeId, theme: s.activeId === id ? PRESETS[0].theme : s.theme }));
      return () => set((s) => ({ saved: [...s.saved, find(before, id)], ...(before.activeId === id ? { activeId: id, theme: before.theme } : {}) }));
    },
    restore: (a) => { const previous = remember(); change(a.theme, allProfiles(get()).some((p) => p.id === a.activeId) ? a.activeId : PRESETS[0].id); set({ previous }); },
    tryOn: (trying) => set({ trying }),
  };
});

export const activeProfile = (s: ThemeState) => find(s, s.activeId);
export const isEdited = (s: ThemeState) => s.theme !== find(s, s.activeId).theme && JSON.stringify(s.theme) !== JSON.stringify(find(s, s.activeId).theme);

const persisted = () => { const { theme, activeId, saved, previous } = useTheme.getState(); return { theme, activeId, saved, previous }; };
export async function loadThemes() {
  const s = await db.get<ReturnType<typeof persisted>>('kv', 'themes').catch(() => undefined);
  if (s) {
    // Fill in settings added since the data was saved.
    const up = (t: Theme) => { const m = merge(defaultTheme(), t), d = defaultTheme().home.sections; for (const [i, s] of d.entries()) if (!m.home.sections.some((x) => x.id === s.id)) m.home = { ...m.home, sections: m.home.sections.toSpliced(i, 0, s) }; return m; };
    useTheme.setState({ activeId: s.activeId, theme: up(s.theme), saved: s.saved.map((p) => ({ ...p, theme: up(p.theme) })), previous: s.previous.map((p) => ({ ...p, theme: up(p.theme) })) });
  }
  useTheme.subscribe((a, b) => { if (a.theme !== b.theme || a.saved !== b.saved || a.activeId !== b.activeId || a.previous !== b.previous) saveSoon('themes', persisted, onSaveError); });
}

export const backupThemes = () => {
  const s = useTheme.getState();
  const pack = (p: { name: string; description: string; creator: string; theme: Theme }) => JSON.parse(serialiseProfile(p).json);
  return { activeId: s.activeId, current: pack({ ...activeProfile(s), theme: s.theme }), saved: s.saved.map((p) => ({ id: p.id, file: pack(p) })) };
};
/** Restores a backup through the same validation as an import. */
export function restoreThemes(raw: unknown) {
  const b = raw as ReturnType<typeof backupThemes>;
  if (!b || !Array.isArray(b.saved)) return;
  const saved = b.saved.slice(0, 200).map((x) => { const p = parseProfile(JSON.stringify(x.file)); return { id: typeof x.id === 'string' ? x.id : newId(), name: p.name, description: p.description, creator: p.creator, theme: p.theme, updatedAt: Date.now() }; });
  const theme = parseProfile(JSON.stringify(b.current)).theme;
  const s = useTheme.getState();
  const merged = [...s.saved.filter((p) => !saved.some((q) => q.id === p.id)), ...saved];
  useTheme.setState({ saved: merged, theme, activeId: allProfiles({ saved: merged }).some((p) => p.id === b.activeId) ? b.activeId : PRESETS[0].id, undo: [], redo: [] });
}
