/** What electron/preload.cjs offers. Undefined in an ordinary browser. */
export interface Desktop {
  platform: string; version: string;
  setTitleBar(symbol: string): void;
  setPresence(p: { id: string; title?: string; artist?: string; album?: string; art?: string; start?: number; end?: number }): Promise<{ ok: boolean; error?: string }>;
  checkForUpdates(): Promise<void>; installUpdate(): void; onUpdate(f: (s: Update) => void): void;
  spotifySignIn(p: { clientId: string; challenge: string; state: string; scope: string }): Promise<{ code?: string; redirect?: string; error?: string }>;
  openSpotify(): Promise<boolean>;
  /** Kept encrypted by the operating system. */
  secretGet(): Promise<string>; secretSet(v: string): Promise<void>;
}
export type Update = { state: 'idle' | 'checking' | 'latest' | 'downloading' | 'ready' | 'error' | 'unavailable'; version?: string; percent?: number };
export const desktop = (globalThis as unknown as { gatefoldDesktop?: Desktop }).gatefoldDesktop;
