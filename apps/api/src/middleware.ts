import { Context, Next } from 'hono';
import { eq } from 'drizzle-orm';
import { getBearerToken, verifyAuthToken, type AuthPayload } from './auth';
import { db } from './db/index.js';
import { users } from './db/schema';

declare module 'hono' {
  interface ContextVariableMap {
    user: AuthPayload;
  }
}

/**
 * Populates c.get('user') when a valid token is present.
 * Invalid or missing tokens do not block the request.
 */
export async function optionalAuth(c: Context, next: Next) {
  const token = getBearerToken(c.req.header('authorization'));
  if (token) {
    const payload = verifyAuthToken(token);
    if (payload) c.set('user', payload);
  }
  await next();
}

export async function requireAuth(c: Context, next: Next) {
  const token = getBearerToken(c.req.header('authorization'));
  if (!token) {
    return c.json({ error: 'Unauthorized' }, 401);
  }
  const payload = verifyAuthToken(token);
  if (!payload) {
    return c.json({ error: 'Invalid or expired token' }, 401);
  }
  if (!payload.legacy) {
    const [account] = await db
      .select({ deletedAt: users.deletedAt })
      .from(users)
      .where(eq(users.id, payload.userId))
      .limit(1);
    if (!account || account.deletedAt) {
      return c.json({ error: 'Account is no longer active' }, 401);
    }
  }
  c.set('user', payload);
  await next();
}

export async function requireAdmin(c: Context, next: Next) {
  const user = c.get('user');
  if (!user || user.role !== 'admin') {
    return c.json({ error: 'Admin access required' }, 403);
  }
  await next();
}

/** Legacy admin tokens (no adminRole claim) are treated as Super Admin. */
export function getAdminRole(user: { role: string; adminRole?: string | null } | undefined) {
  if (!user || user.role !== 'admin') return null;
  return user.adminRole ?? 'super_admin';
}

/** Restricts a route to one or more admin sub-roles. */
export function requireAdminRole(...allowed: Array<'super_admin' | 'reviewer' | 'viewer'>) {
  return async (c: Context, next: Next) => {
    const role = getAdminRole(c.get('user'));
    if (!role || !allowed.includes(role as 'super_admin' | 'reviewer' | 'viewer')) {
      return c.json({ error: 'You do not have permission for this action' }, 403);
    }
    await next();
  };
}
