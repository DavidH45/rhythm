// In memory: there is one web process, and a restart resetting counts is harmless.
const windows = new Map<string, { start: number; count: number }>();
const WINDOW_MS = 60_000;

/** True while `key` has made at most `limit` calls in the current minute. */
export function allow(key: string, limit: number, now = Date.now()): boolean {
  const window = windows.get(key);
  if (!window || now - window.start >= WINDOW_MS) {
    windows.set(key, { start: now, count: 1 });
    return true;
  }
  return ++window.count <= limit;
}

export const resetRateLimits = () => windows.clear();
