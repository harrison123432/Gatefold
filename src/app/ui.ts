import { create } from 'zustand';
import type { ReactNode } from 'react';

export type Screen = 'home' | 'search' | 'library' | 'playlists' | 'liked' | 'recent' | 'offline' | 'preferences' | 'studio' | 'album' | 'artist' | 'playlist' | 'mix' | 'spotify' | 'youtube' | 'lyrics';
export interface Route { screen: Screen; arg?: string }
interface Toast { id: number; text: string; bad?: boolean; action?: { label: string; run(): void } }
interface UiState {
  route: Route; back: Route[];
  overlay: null | 'player' | 'lyrics';
  queueOpen: boolean;
  dialog: ReactNode;
  toasts: Toast[];
  go(screen: Screen, arg?: string): void;
  goBack(): void;
}
// claude.ai reserves some names after the #, so two screens use different words there.
const SCREENS: Screen[] = ['home', 'search', 'library', 'playlists', 'liked', 'recent', 'offline', 'preferences', 'studio', 'spotify', 'lyrics'];
export const screenFromHash = (): Screen | undefined => SCREENS.find((s) => s === location.hash.slice(1));

export const useUi = create<UiState>((set, get) => ({
  route: { screen: 'home' }, back: [], overlay: null, queueOpen: false, dialog: null, toasts: [],
  go: (screen, arg) => {
    const r = get().route;
    if (r.screen === screen && r.arg === arg) { set({ overlay: null }); return; }
    set({ route: { screen, arg }, back: [...get().back, r].slice(-40), overlay: null });
    if (SCREENS.includes(screen)) try { history.replaceState(null, '', '#' + screen); } catch { /* Not allowed in some frames. */ }
  },
  goBack: () => { const b = get().back; if (b.length) set({ route: b.at(-1)!, back: b.slice(0, -1) }); },
}));
let n = 0;
/** A new message with an Undo replaces the last one, since that Undo would no longer be right. */
export function toast(text: string, o: { bad?: boolean; action?: Toast['action'] } = {}) {
  const id = ++n;
  useUi.setState((s) => ({ toasts: [...s.toasts.filter((t) => t.text !== text && !(o.action && t.action)), { id, text, ...o }].slice(-3) }));
  setTimeout(() => dismiss(id), o.action || o.bad ? 7000 : 3500);
}
export const dismiss = (id: number) => useUi.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
export const openDialog = (dialog: ReactNode) => useUi.setState({ dialog });
export const closeDialog = () => useUi.setState({ dialog: null });
