/** A small IndexedDB wrapper. If the browser blocks storage, it keeps everything in memory for the visit instead. */
const STORES = ['kv', 'tracks', 'files', 'media'] as const;
export type Store = (typeof STORES)[number];
const memory = Object.fromEntries(STORES.map((s) => [s, new Map<string, unknown>()])) as Record<Store, Map<string, unknown>>;
export let persistent = true;

const open: Promise<IDBDatabase | null> = new Promise((resolve) => {
  const fail = () => { persistent = false; resolve(null); };
  try {
    const r = indexedDB.open('gatefold', 1);
    r.onupgradeneeded = () => STORES.forEach((s) => r.result.createObjectStore(s));
    r.onsuccess = () => resolve(r.result);
    r.onerror = r.onblocked = fail;
    setTimeout(fail, 4000);
  } catch { fail(); }
});

async function run<T>(store: Store, mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = (await open)!;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = op(tx.objectStore(store));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('Storage failed'));
  });
}
export const db = {
  async get<T>(store: Store, key: string): Promise<T | undefined> {
    return (await open) ? run(store, 'readonly', (s) => s.get(key)) as Promise<T | undefined> : (memory[store].get(key) as T | undefined);
  },
  async all<T>(store: Store): Promise<T[]> {
    return (await open) ? run(store, 'readonly', (s) => s.getAll()) as Promise<T[]> : ([...memory[store].values()] as T[]);
  },
  async keys(store: Store): Promise<string[]> {
    return (await open) ? ((await run(store, 'readonly', (s) => s.getAllKeys())) as string[]) : [...memory[store].keys()];
  },
  async set(store: Store, key: string, value: unknown): Promise<void> {
    if (await open) await run(store, 'readwrite', (s) => s.put(value, key)); else memory[store].set(key, value);
  },
  async del(store: Store, key: string): Promise<void> {
    if (await open) await run(store, 'readwrite', (s) => s.delete(key)); else memory[store].delete(key);
  },
};

const timers = new Map<string, { t: ReturnType<typeof setTimeout>; go: () => void }>();
/** Saves a value soon, merging rapid changes such as slider drags into one write. */
export function saveSoon(key: string, get: () => unknown, onError?: (e: unknown) => void) {
  clearTimeout(timers.get(key)?.t);
  const go = () => { timers.delete(key); db.set('kv', key, get()).catch((e) => onError?.(e)); };
  timers.set(key, { t: setTimeout(go, 250), go });
}
if (typeof addEventListener !== 'undefined') addEventListener('pagehide', () => timers.forEach((x) => { clearTimeout(x.t); x.go(); }));
