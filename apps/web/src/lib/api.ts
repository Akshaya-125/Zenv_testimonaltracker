import type { AuthUser } from '@zenv/shared';
import {
  CLIENT_CACHE_TTL_MS,
  apiCacheKey,
  cachedGet,
  invalidateClientCache,
} from './clientCache';

// Empty VITE_API_URL = same-origin (/api via the Vite proxy), which works from phones and tunnels.
export const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:3001').replace(/\/$/, '');

const TOKEN_KEY = 'zenv_auth_token';
const USER_KEY = 'zenv_auth_user';

export type ApiFetchOptions = RequestInit & {
  /** Bypass the client-side GET cache and force a fresh network request. */
  force?: boolean;
  /** Override the client-side cache TTL for this GET request. */
  clientCacheTtlMs?: number;
};

export function getAdminToken(): string | null {
  return getToken();
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

function notifyAuthChanged() {
  window.dispatchEvent(new Event('zenv-auth-changed'));
}

export function setAuth(token: string, user: AuthUser) {
  const tokenChanged = getToken() !== token;
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  // A different account/session must never see previously cached user data.
  if (tokenChanged) invalidateClientCache();
  notifyAuthChanged();
}

export function setAdminToken(token: string) {
  if (getToken() !== token) invalidateClientCache();
  localStorage.setItem(TOKEN_KEY, token);
  notifyAuthChanged();
}

export function getAuthUser(): AuthUser | null {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export function clearAdminToken() {
  clearAuth();
}

export function clearAuth() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  invalidateClientCache();
  notifyAuthChanged();
}

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const { force, clientCacheTtlMs, ...fetchOptions } = options;
  const headers = new Headers(fetchOptions.headers);
  if (!headers.has('Content-Type') && fetchOptions.body && !(fetchOptions.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  const token = getToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const method = (fetchOptions.method || 'GET').toUpperCase();
  // Skip caching when an AbortSignal is used (caller controls lifetime).
  const cacheable = method === 'GET' && !fetchOptions.signal;
  const cacheKey = apiCacheKey(path, token);

  const perform = async (): Promise<T> => {
    const res = await fetch(`${API_URL}${path}`, { ...fetchOptions, headers });
    const text = await res.text();
    let data: any = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    if (!res.ok) {
      const message =
        (data && (data.error || data.message)) ||
        `Request failed (${res.status})`;
      const err = new Error(message) as Error & { status?: number; details?: any; data?: any };
      err.status = res.status;
      err.details = data?.details;
      // Preserve the full response body so callers can read top-level flags
      // (e.g. requiresEmailVerification, verifyUrl, oauthAccount).
      err.data = data;
      throw err;
    }
    // Any successful write invalidates cached reads across the app.
    if (method !== 'GET') invalidateClientCache();
    return data as T;
  };

  if (cacheable) {
    if (force) invalidateClientCache(cacheKey);
    return cachedGet<T>(
      cacheKey,
      perform,
      clientCacheTtlMs ?? CLIENT_CACHE_TTL_MS.medium,
    );
  }
  return perform();
}

export async function adminFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  return apiFetch<T>(path, options);
}

export async function downloadAdminCsv(path: string, filename: string) {
  const token = getToken();
  const res = await fetch(`${API_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const body = await res.json().catch(() => null);
      if (body?.error) throw new Error(body.error);
    }
    const text = await res.text();
    throw new Error(text || `Export failed (${res.status})`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
