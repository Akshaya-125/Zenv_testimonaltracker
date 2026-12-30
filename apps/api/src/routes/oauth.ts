import { Hono, type Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { randomBytes } from 'crypto';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { db } from '../db/index.js';
import { referralInvites, users } from '../db/schema';
import { createAuthToken } from '../auth';
import { lookupActiveReferral } from '../referrals';

/**
 * Google + GitHub sign-in (OAuth 2.0 authorization-code flow).
 *
 *   browser -> GET /api/auth/{provider}            (we redirect to the provider's account chooser)
 *   provider -> GET /api/auth/{provider}/callback  (we exchange the code, read the VERIFIED email)
 *   we -> redirect to {WEB_APP_URL}/auth/callback#token=...
 *
 * Rules:
 *  - Only an email the provider has verified is ever trusted, so no extra ZenV
 *    verification email is needed for social accounts.
 *  - New social accounts are always created as "candidate". Admin accounts still
 *    need the ADMIN_SIGNUP_CODE, so they can only be created with email + password.
 *    An existing admin can afterwards use social sign-in with the same email.
 */

type Provider = 'google' | 'github';
type Mode = 'login' | 'signup';
type Role = 'admin' | 'candidate';

interface SocialProfile {
  email: string;
  name: string;
}

interface FlowState {
  mode: Mode;
  role: Role;
  nonce: string;
}

const STATE_COOKIE = 'zenv_oauth_nonce';
const STATE_TTL_SECONDS = 10 * 60;

export const oauthRoute = new Hono();

// ---------- helpers ----------

function webUrl(): string {
  return (process.env.WEB_APP_URL || 'http://localhost:5173').replace(/\/$/, '');
}

function apiUrl(): string {
  const port = process.env.PORT || '3001';
  return (process.env.API_PUBLIC_URL || `http://localhost:${port}`).replace(/\/$/, '');
}

function redirectUriFor(provider: Provider): string {
  const override = process.env[`${provider.toUpperCase()}_REDIRECT_URI`];
  return override || `${apiUrl()}/api/auth/${provider}/callback`;
}

function credentialsFor(provider: Provider): { clientId: string; clientSecret: string } | null {
  const prefix = provider.toUpperCase();
  const clientId = process.env[`${prefix}_CLIENT_ID`];
  const clientSecret = process.env[`${prefix}_CLIENT_SECRET`];
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

function label(provider: Provider): string {
  return provider === 'google' ? 'Google' : 'GitHub';
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function encodeState(state: FlowState): string {
  return Buffer.from(JSON.stringify(state)).toString('base64url');
}

function decodeState(raw: string | undefined): FlowState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    if (
      (parsed.mode === 'login' || parsed.mode === 'signup') &&
      (parsed.role === 'admin' || parsed.role === 'candidate') &&
      typeof parsed.nonce === 'string' &&
      parsed.nonce.length >= 16
    ) {
      return parsed as FlowState;
    }
  } catch {
    // fall through
  }
  return null;
}

/** Sends the browser back to the login/signup page with a readable message. */
function failToWeb(c: Context, message: string, mode: Mode = 'login') {
  const page = mode === 'signup' ? 'signup' : 'login';
  return c.redirect(`${webUrl()}/${page}?error=${encodeURIComponent(message)}`);
}

async function readJson(res: Response): Promise<any> {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

// ---------- provider calls ----------

async function fetchGoogleProfile(code: string, creds: { clientId: string; clientSecret: string }): Promise<SocialProfile> {
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      redirect_uri: redirectUriFor('google'),
      grant_type: 'authorization_code',
    }),
  });
  const token = await readJson(tokenRes);
  if (!tokenRes.ok || !token?.access_token) {
    throw new Error(`Google token exchange failed (${tokenRes.status}): ${JSON.stringify(token)}`);
  }

  const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${token.access_token}` },
  });
  const info = await readJson(infoRes);
  if (!infoRes.ok || !info?.email) {
    throw new Error(`Google userinfo failed (${infoRes.status})`);
  }
  if (info.email_verified !== true) {
    throw new UserFacingError('Your Google account email is not verified. Verify it with Google and try again.');
  }
  return { email: String(info.email), name: String(info.name || '') };
}

async function fetchGithubProfile(code: string, creds: { clientId: string; clientSecret: string }): Promise<SocialProfile> {
  const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      code,
      redirect_uri: redirectUriFor('github'),
    }),
  });
  const token = await readJson(tokenRes);
  if (!tokenRes.ok || !token?.access_token) {
    throw new Error(`GitHub token exchange failed (${tokenRes.status}): ${JSON.stringify(token)}`);
  }

  const headers = {
    Authorization: `Bearer ${token.access_token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'zenv-pilot-tracker',
  };

  const [userRes, emailsRes] = await Promise.all([
    fetch('https://api.github.com/user', { headers }),
    fetch('https://api.github.com/user/emails', { headers }),
  ]);
  const user = await readJson(userRes);
  const emails = await readJson(emailsRes);
  if (!userRes.ok || !emailsRes.ok || !Array.isArray(emails)) {
    throw new Error(`GitHub profile request failed (${userRes.status}/${emailsRes.status})`);
  }

  // The public profile email can be unverified or hidden, so only use /user/emails.
  const verified = emails.filter((e: any) => e?.verified === true && typeof e.email === 'string');
  const chosen = verified.find((e: any) => e.primary) || verified[0];
  if (!chosen) {
    throw new UserFacingError('Your GitHub account has no verified email address. Verify one on GitHub and try again.');
  }
  return { email: String(chosen.email), name: String(user?.name || user?.login || '') };
}

class UserFacingError extends Error {}

// ---------- account resolution ----------

type Resolved = { ok: true; user: typeof users.$inferSelect } | { ok: false; error: string };

async function resolveUser(profile: SocialProfile, mode: Mode, role: Role): Promise<Resolved> {
  const email = normalizeEmail(profile.email);

  const found = await db.select().from(users).where(eq(users.email, email)).limit(1);
  const existing = found[0];

  if (existing) {
    if (existing.deletedAt) {
      return { ok: false, error: 'This account is no longer active.' };
    }
    if (existing.role !== role) {
      return {
        ok: false,
        error: `This account is registered as ${existing.role}, not ${role}. Choose the correct role and try again.`,
      };
    }
    // The provider has proven ownership of this email, so it counts as verified.
    if (!existing.emailVerifiedAt) {
      const now = new Date();
      const [updated] = await db
        .update(users)
        .set({ emailVerifiedAt: now, updatedAt: now })
        .where(eq(users.id, existing.id))
        .returning();
      return { ok: true, user: updated ?? existing };
    }
    return { ok: true, user: existing };
  }

  if (mode === 'login') {
    return { ok: false, error: `No account found for ${email}. Please sign up first.` };
  }
  if (role === 'admin') {
    return {
      ok: false,
      error:
        'Admin accounts cannot be created with Google or GitHub. Sign up with your email, password and admin code first; after that you can use social sign-in.',
    };
  }

  const invite = await lookupActiveReferral(email);
  const now = new Date();
  const displayName = profile.name.trim() || email.split('@')[0];

  const created = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(users)
      .values({
        role: 'candidate',
        name: displayName,
        email,
        // Not a valid scrypt hash, so password login can never succeed for this account
        // until the person sets one through a future reset flow.
        passwordHash: `oauth:${randomBytes(16).toString('hex')}`,
        emailVerifiedAt: now,
      })
      .returning();

    // The invite was emailed to this address and the provider proved ownership, so claim it.
    if (invite) {
      await tx
        .update(referralInvites)
        .set({ usedAt: now, usedByUserId: row.id })
        .where(
          and(
            eq(referralInvites.id, invite.id),
            isNull(referralInvites.usedAt),
            gt(referralInvites.expiresAt, now),
          ),
        );
    }
    return row;
  });

  return { ok: true, user: created };
}

// ---------- routes ----------

function registerProvider(provider: Provider) {
  // Step 1: send the browser to the provider's account chooser.
  oauthRoute.get(`/${provider}`, (c) => {
    const creds = credentialsFor(provider);
    if (!creds) {
      const mode: Mode = c.req.query('mode') === 'signup' ? 'signup' : 'login';
      return failToWeb(
        c,
        `${label(provider)} sign-in is not configured on this server yet. Ask the admin to set ${provider.toUpperCase()}_CLIENT_ID and ${provider.toUpperCase()}_CLIENT_SECRET.`,
        mode,
      );
    }

    const mode: Mode = c.req.query('mode') === 'signup' ? 'signup' : 'login';
    const role: Role = c.req.query('role') === 'admin' ? 'admin' : 'candidate';
    const nonce = randomBytes(24).toString('base64url');

    // The nonce lives in an httpOnly cookie AND inside `state`. The callback only
    // proceeds when both match, which blocks forged / replayed callbacks (login CSRF).
    setCookie(c, STATE_COOKIE, nonce, {
      httpOnly: true,
      sameSite: 'Lax',
      secure: apiUrl().startsWith('https://'),
      path: '/api/auth',
      maxAge: STATE_TTL_SECONDS,
    });

    const state = encodeState({ mode, role, nonce });
    const redirectUri = redirectUriFor(provider);

    const authorizeUrl =
      provider === 'google'
        ? 'https://accounts.google.com/o/oauth2/v2/auth?' +
          new URLSearchParams({
            client_id: creds.clientId,
            redirect_uri: redirectUri,
            response_type: 'code',
            scope: 'openid email profile',
            access_type: 'online',
            // Always show the "Choose an account" screen so the person picks their email.
            prompt: 'select_account',
            state,
          }).toString()
        : 'https://github.com/login/oauth/authorize?' +
          new URLSearchParams({
            client_id: creds.clientId,
            redirect_uri: redirectUri,
            scope: 'read:user user:email',
            // Ask GitHub to show its account picker instead of silently reusing the session.
            prompt: 'select_account',
            state,
          }).toString();

    return c.redirect(authorizeUrl);
  });

  // Step 2: the provider sends the browser back here with ?code=...&state=...
  oauthRoute.get(`/${provider}/callback`, async (c) => {
    const flow = decodeState(c.req.query('state'));
    const cookieNonce = getCookie(c, STATE_COOKIE);
    deleteCookie(c, STATE_COOKIE, { path: '/api/auth' });

    if (!flow || !cookieNonce || flow.nonce !== cookieNonce) {
      return failToWeb(c, 'Sign-in session expired or was invalid. Please try again.');
    }

    if (c.req.query('error')) {
      return failToWeb(c, `${label(provider)} sign-in was cancelled.`, flow.mode);
    }

    const code = c.req.query('code');
    const creds = credentialsFor(provider);
    if (!code || !creds) {
      return failToWeb(c, `${label(provider)} sign-in is not configured correctly.`, flow.mode);
    }

    try {
      const profile =
        provider === 'google'
          ? await fetchGoogleProfile(code, creds)
          : await fetchGithubProfile(code, creds);

      const result = await resolveUser(profile, flow.mode, flow.role);
      if (!result.ok) return failToWeb(c, result.error, flow.mode);

      const token = createAuthToken(result.user);
      // Token goes in the URL fragment so it is never sent to a server or written to access logs.
      return c.redirect(`${webUrl()}/auth/callback#token=${encodeURIComponent(token)}`);
    } catch (err) {
      if (err instanceof UserFacingError) return failToWeb(c, err.message, flow.mode);
      console.error(`[oauth:${provider}]`, err);
      return failToWeb(c, `Could not complete ${label(provider)} sign-in. Please try again.`, flow.mode);
    }
  });
}

registerProvider('google');
registerProvider('github');