import type { Context } from 'hono';

/**
 * Small process-local TTL cache with single-flight deduplication.
 *
 * Writes anywhere in the API invalidate the whole cache (see the mutation
 * middleware in index.ts), so cached reads are never stale after a mutation.
 * For changes made directly in the database, entries expire within `CACHE_TTL_MS`.
 */
export const CACHE_TTL_MS = {
  short: 30_000,
  medium: 60_000,
  long: 300_000,
} as const;

const MAX_ENTRIES = 500;

type CacheEntry = { value: unknown; expiresAt: number };

const store = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<unknown>>();
let generation = 0;
let hits = 0;
let misses = 0;
let invalidations = 0;

export async function cached<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
): Promise<T> {
  const now = Date.now();
  const hit = store.get(key);
  if (hit) {
    if (hit.expiresAt > now) {
      hits++;
      return hit.value as T;
    }
    store.delete(key);
  }

  misses++;
  const startedAtGeneration = generation;
  const pending = inFlight.get(key);
  if (pending) return pending as Promise<T>;

  const promise = (async () => {
    const value = await loader();
    // Do not repopulate the cache if an invalidation happened while loading.
    if (generation === startedAtGeneration) {
      if (store.size >= MAX_ENTRIES) {
        const oldest = store.keys().next().value;
        if (oldest !== undefined) store.delete(oldest);
      }
      store.set(key, { value, expiresAt: Date.now() + ttlMs });
    }
    return value;
  })().finally(() => {
    if (inFlight.get(key) === promise) inFlight.delete(key);
  });

  inFlight.set(key, promise);
  return promise;
}

/** Serve a cached JSON response and prevent browsers from caching user-specific data. */
export async function cachedJson<T>(
  c: Context,
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
) {
  c.header('Cache-Control', 'private, no-store');
  return c.json(await cached(key, ttlMs, loader));
}

export function invalidateCache(): void {
  generation++;
  store.clear();
  invalidations++;
}

export function cacheStats() {
  return {
    entries: store.size,
    inFlight: inFlight.size,
    hits,
    misses,
    invalidations,
    hitRate: hits + misses === 0 ? 0 : Math.round((hits / (hits + misses)) * 1000) / 1000,
    ttlMs: CACHE_TTL_MS,
  };
}
