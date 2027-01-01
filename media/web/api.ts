export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

/** Sends JSON, or a Blob as it is. Throws ApiError with a message fit to show. */
export async function api<T = unknown>(method: string, path: string, body?: unknown, init: RequestInit = {}): Promise<T> {
  const raw = body instanceof Blob;
  let r: Response;
  try {
    r = await fetch(`/api${path}`, {
      ...init, method, headers: body === undefined || raw ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
    });
  } catch { throw new ApiError('Can’t reach the library. Check your connection.', 0); }
  const data = await r.json().catch(() => ({})) as T & { error?: string };
  if (!r.ok) {
    if (r.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('logged-out'));
    throw new ApiError(data.error ?? 'Something went wrong. Try again.', r.status);
  }
  return data;
}

export const message = (e: unknown) => e instanceof Error ? e.message : 'Something went wrong. Try again.';
