import { createHash, createHmac, randomInt, randomBytes, scryptSync, timingSafeEqual } from 'crypto';
import { and, eq, isNull } from 'drizzle-orm';
import { db } from './db/index.js';
import { emailVerificationTokens } from './db/schema';
import { sendVerificationEmail } from './email';
import type { AdminFeature } from '@zenv/shared';

const SECRET = process.env.AUTH_SECRET || process.env.ADMIN_PASSWORD || 'dev-only-secret-change-me';
const TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const EMAIL_VERIFICATION_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours

export type UserRole = 'admin' | 'candidate';
export type AdminRole = 'super_admin' | 'reviewer' | 'viewer';

export interface AuthPayload {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  /** Missing on legacy admin tokens means super_admin. */
  adminRole?: AdminRole;
  adminFeatures?: AdminFeature[];
  iat: number;
  exp: number;
  /** Legacy password-based admin token marker */
  legacy?: boolean;
}

function b64url(input: string | Buffer): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64url');
}

function sign(data: string): string {
  return createHmac('sha256', SECRET).update(data).digest('base64url');
}

export function createEmailVerificationToken(): { token: string; tokenHash: string; expiresAt: Date } {
  const token = randomBytes(32).toString('base64url');
  const tokenHash = createHash('sha256').update(token).digest('hex');
  return { token, tokenHash, expiresAt: new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS) };
}

export function hashEmailVerificationToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

// --- Password hashing (scrypt + random salt) ---
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  try {
    const [scheme, salt, expectedHex] = stored.split(':');
    if (scheme !== 'scrypt' || !salt || !expectedHex) return false;
    const derived = scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (expected.length !== derived.length) return false;
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

// --- Tokens ---
export function createAuthToken(user: {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  adminRole?: AdminRole | null;
  adminFeatures?: AdminFeature[];
}): string {
  const now = Date.now();
  const payload: AuthPayload = {
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    ...(user.role === 'admin' ? { adminRole: user.adminRole ?? 'super_admin' } : {}),
    ...(user.role === 'admin' ? { adminFeatures: user.adminFeatures ?? [] } : {}),
    iat: now,
    exp: now + TOKEN_TTL_MS,
  };
  const body = b64url(JSON.stringify(payload));
  const sig = sign(body);
  return `${body}.${sig}`;
}

/** Legacy admin-password token used by the old /api/admin/login endpoint */
export function createLegacyAdminToken(): string {
  const now = Date.now();
  const payload: AuthPayload = {
    userId: 'legacy-admin',
    email: 'admin@zenv.local',
    name: 'Admin',
    role: 'admin',
    iat: now,
    exp: now + TOKEN_TTL_MS,
    legacy: true,
  };
  const body = b64url(JSON.stringify(payload));
  const sig = sign(body);
  return `${body}.${sig}`;
}

export function verifyAuthToken(token: string): AuthPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = sign(body);

  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as AuthPayload;
    if (payload.role !== 'admin' && payload.role !== 'candidate') return null;
    if (
      payload.adminRole !== undefined &&
      payload.adminRole !== 'super_admin' &&
      payload.adminRole !== 'reviewer' &&
      payload.adminRole !== 'viewer'
    ) return null;
    if (
      payload.adminFeatures !== undefined &&
      (!Array.isArray(payload.adminFeatures) ||
        payload.adminFeatures.some((feature) =>
          !['testimonial_video', 'linkedin_post', 'referral', 'campus_ambassador'].includes(feature),
        ))
    ) return null;
    if (!payload.userId || !payload.email || !payload.name) return null;
    if (typeof payload.exp !== 'number' || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export function getBearerToken(authHeader: string | undefined | null): string | null {
  if (!authHeader) return null;
  const m = authHeader.match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : null;
}

export function verifyUrlFor(token: string): string {
  const webAppUrl = (process.env.WEB_APP_URL || 'http://localhost:5173').replace(/\/$/, '');
  return `${webAppUrl}/verify-email?token=${encodeURIComponent(token)}`;
}

/**
 * Creates the newest verification link/code for a user and emails it.
 * Used by both public signup and admin-created accounts.
 */
export async function issueVerificationEmail(user: {
  id: string;
  name: string;
  email: string;
}): Promise<{ emailSent: boolean; expiresAt: Date; verifyUrl: string; code: string }> {
  const { token, tokenHash, expiresAt } = createEmailVerificationToken();
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const now = new Date();

  await db.transaction(async (tx) => {
    await tx
      .update(emailVerificationTokens)
      .set({ usedAt: now })
      .where(and(eq(emailVerificationTokens.userId, user.id), isNull(emailVerificationTokens.usedAt)));
    await tx.insert(emailVerificationTokens).values([
      { userId: user.id, tokenHash, expiresAt },
      {
        userId: user.id,
        tokenHash: createHash('sha256').update(`code:${user.id}:${code}`).digest('hex'),
        expiresAt,
      },
    ]);
  });

  const verifyUrl = verifyUrlFor(token);
  const emailSent = await sendVerificationEmail({
    to: user.email,
    name: user.name,
    verifyUrl,
    code,
    expiresAt,
  });
  return { emailSent, expiresAt, verifyUrl, code };
}