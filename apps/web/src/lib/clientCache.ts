export const CLIENT_CACHE_TTL_MS = {
  short: 30_000,
  medium: 60_000,
  long: 300_000,
} as const;

type CacheEntry = {
  value?: unknown;
  expiresAt: number;
  promise?: Promise<unknown>;
};

const store = new Map<string, CacheEntry>();
let generation = 0;

function hashString(value: string): string {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/** Cache key includes the auth token so one user's data is never served to another. */
export function apiCacheKey(path: string, token?: string | null): string {
  return `api:${token ? `u:${hashString(token)}` : 'anon'}:${path}`;
}

function isFresh(entry: CacheEntry | undefined): boolean {
  return !!entry && !entry.promise && entry.expiresAt > Date.now();
}

/** Read a fresh cached value without fetching. */
export function peekClientCache<T>(key: string): T | undefined {
  const entry = store.get(key);
  return isFresh(entry) ? (entry!.value as T) : undefined;
}

/**
 * Return cached data when fresh, otherwise load and cache it.
 * Dedupes concurrent requests for the same key.
 */
export async function cachedGet<T>(
  key: string,
  loader: () => Promise<T>,
  ttlMs: number = CLIENT_CACHE_TTL_MS.medium,
): Promise<T> {
  const existing = store.get(key);
  if (isFresh(existing)) return existing!.value as T;
  if (existing?.promise) return existing.promise as Promise<T>;

  const startedAtGeneration = generation;
  const entry: CacheEntry = { expiresAt: 0 };
  const promise = loader()
    .then((value) => {
      entry.value = value;
      entry.expiresAt = Date.now() + ttlMs;
      delete entry.promise;
      // Do not repopulate if a mutation/logout invalidated while loading.
      if (generation === startedAtGeneration) store.set(key, entry);
      return value;
    })
    .catch((err) => {
      if (store.get(key) === entry) store.delete(key);
      throw err;
    });

  entry.promise = promise;
  store.set(key, entry);
  return promise;
}

/** Store a value directly (useful after a successful mutation). */
export function setClientCache<T>(key: string, value: T, ttlMs = CLIENT_CACHE_TTL_MS.medium): void {
  store.set(key, { value, expiresAt: Date.now() + ttlMs });
}

/** Invalidate one key, a key prefix, or the whole cache. */
export function invalidateClientCache(prefix?: string): void {
  generation++;
  if (!prefix) {
    store.clear();
    return;
  }
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) store.delete(key);
  }
}
