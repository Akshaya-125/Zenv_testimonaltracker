import { Hono } from 'hono';
import { createHash, randomInt } from 'crypto';
import { zValidator } from '@hono/zod-validator';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { CACHE_TTL_MS, cached } from '../cache';
import { db } from '../db/index.js';
import {
  emailVerificationTokens,
  profileLikes,
  profileReviews,
  referralInvites,
  submissions,
  users,
} from '../db/schema';
import {
  signupSchema,
  loginSchema,
  verifyEmailSchema,
  resendVerificationSchema,
  requestPasswordResetSchema,
  resetPasswordSchema,
  updateProfileSchema,
} from '../validation';
import {
  createAuthToken,
  hashEmailVerificationToken,
  hashPassword,
  issueVerificationEmail,
  verifyPassword,
  verifyUrlFor,
} from '../auth';
import { requireAuth } from '../middleware';
import { lookupActiveReferral, verifyReferralCode } from '../referrals';
import { oauthRoute } from './oauth';
import { sendPasswordResetEmail } from '../email';

export const authRoute = new Hono();

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

async function isCampusAmbassadorUser(userId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: submissions.id })
    .from(submissions)
    .where(
      and(
        eq(submissions.userId, userId),
        eq(submissions.type, 'campus_ambassador'),
        eq(submissions.approvalStatus, 'approved'),
      ),
    )
    .limit(1);
  return !!row;
}

async function publicUser(user: typeof users.$inferSelect) {
  return {
    id: user.id,
    role: user.role,
    adminRole: user.adminRole,
    name: user.name,
    email: user.email,
    phone: user.phone,
    university: user.university,
    program: user.program,
    branch: user.branch,
    location: user.location,
    linkedinUrl: user.linkedinUrl,
    githubUrl: user.githubUrl,
    profilePhotoUrl: user.profilePhotoUrl,
    emailVerifiedAt: user.emailVerifiedAt,
    adminApprovedAt: user.adminApprovedAt,
    accountScore: user.accountScore,
    isCampusAmbassador: user.role === 'candidate' ? await isCampusAmbassadorUser(user.id) : false,
    createdAt: user.createdAt,
  };
}

authRoute.get('/public/candidates/:id', async (c) => {
  const id = c.req.param('id');
  if (!UUID_RE.test(id)) return c.json({ error: 'Invalid candidate id' }, 400);

  const result = await cached(`public:candidate:${id}`, CACHE_TTL_MS.medium, async () => {
    const [candidate] = await db
      .select({
        id: users.id,
        name: users.name,
        role: users.role,
        profilePhotoUrl: users.profilePhotoUrl,
        university: users.university,
        program: users.program,
        branch: users.branch,
        location: users.location,
        linkedinUrl: users.linkedinUrl,
        githubUrl: users.githubUrl,
        accountScore: users.accountScore,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(and(eq(users.id, id), eq(users.role, 'candidate'), isNull(users.deletedAt)))
      .limit(1);

    if (!candidate) return { notFound: true as const };

    const [likeRows, reviewRows, isCampusAmbassador] = await Promise.all([
      db
        .select({
          reviewerUserId: profileLikes.reviewerUserId,
          reaction: profileLikes.reaction,
        })
        .from(profileLikes)
        .where(eq(profileLikes.profileUserId, id)),
      db
        .select({
          id: profileReviews.id,
          reviewerUserId: profileReviews.reviewerUserId,
          comment: profileReviews.comment,
          createdAt: profileReviews.createdAt,
          reviewerName: users.name,
          reviewerPhotoUrl: users.profilePhotoUrl,
        })
        .from(profileReviews)
        .innerJoin(users, eq(profileReviews.reviewerUserId, users.id))
        .where(and(eq(profileReviews.profileUserId, id), isNull(profileReviews.deletedAt)))
        .orderBy(profileReviews.createdAt),
      isCampusAmbassadorUser(id),
    ]);

    const likeCount = likeRows.filter(
      (row) => row.reviewerUserId !== id && row.reaction !== 'dislike',
    ).length;
    const dislikeCount = likeRows.filter(
      (row) => row.reviewerUserId !== id && row.reaction === 'dislike',
    ).length;
    const reviews = reviewRows
      .filter((row) => row.reviewerUserId !== id)
      .map((row) => ({
        id: row.id,
        reviewerUserId: row.reviewerUserId,
        reviewerName: row.reviewerName,
        reviewerPhotoUrl: row.reviewerPhotoUrl,
        comment: row.comment,
        createdAt: row.createdAt.toISOString(),
      }));

    return {
      ...candidate,
      accountScore: candidate.accountScore,
      createdAt: candidate.createdAt.toISOString(),
      isCampusAmbassador,
      likeCount,
      dislikeCount,
      reactionScore: likeCount - dislikeCount,
      reviewCount: reviews.length,
      reviews,
    };
  });

  if ('notFound' in result) return c.json({ error: 'Candidate not found' }, 404);
  return c.json(result);
});

/**
 * The verification link must only reach the person who owns the inbox.
 * In normal cases we rely on email delivery. When delivery fails (or is not configured),
 * we return the link so the user is not blocked; this is also enabled explicitly with
 * EXPOSE_VERIFY_LINK=true for local development.
 */
function exposeVerifyLink(): boolean {
  return process.env.EXPOSE_VERIFY_LINK === 'true';
}

function shouldExposeVerifyLink(emailSent: boolean): boolean {
  return !emailSent || exposeVerifyLink();
}

// --- 6-digit verification code (typed on the page the person signed up on) ---
// Stored as a hashed row in email_verification_tokens, so no schema change is needed.
const CODE_MAX_ATTEMPTS = 5;
const CODE_ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const codeAttempts = new Map<string, { count: number; resetAt: number }>();

function hashVerificationCode(userId: string, code: string): string {
  return createHash('sha256').update(`code:${userId}:${code}`).digest('hex');
}

function hashPasswordResetCode(userId: string, code: string): string {
  return createHash('sha256').update(`reset:${userId}:${code}`).digest('hex');
}

function recordFailedCodeAttempt(email: string): void {
  const now = Date.now();
  if (codeAttempts.size > 2000) {
    for (const [key, value] of codeAttempts) if (value.resetAt <= now) codeAttempts.delete(key);
  }
  const entry = codeAttempts.get(email);
  if (!entry || entry.resetAt <= now) {
    codeAttempts.set(email, { count: 1, resetAt: now + CODE_ATTEMPT_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function isCodeLocked(email: string): boolean {
  const entry = codeAttempts.get(email);
  return !!entry && entry.resetAt > Date.now() && entry.count >= CODE_MAX_ATTEMPTS;
}

// --- Signup: asks for role (admin or candidate) ---
authRoute.post(
  '/signup',
  zValidator('json', signupSchema, (result, c) => {
    if (!result.success) {
      return c.json(
        { error: 'Validation failed', details: result.error.flatten() },
        400,
      );
    }
  }),
  async (c) => {
    const data = c.req.valid('json');
    const email = normalizeEmail(data.email);

    // Server-side referral verification. Client-side read-only fields are not trusted.
    const invite = await lookupActiveReferral(email);
    if (invite) {
      if (data.role !== 'candidate') {
        return c.json(
          { error: 'Referred signups must register as a candidate.' },
          403,
        );
      }
      if (!verifyReferralCode(invite, data.referralCode)) {
        return c.json(
          { error: 'Invalid, expired, or mismatched referral code.' },
          400,
        );
      }
    } else if (data.referralCode) {
      return c.json(
        { error: 'Invalid or expired referral code.' },
        400,
      );
    }

    if (data.role === 'admin') {
      const requiredCode = process.env.ADMIN_SIGNUP_CODE;
      if (!requiredCode) {
        return c.json(
          {
            error:
              'Admin signup is not configured. Set ADMIN_SIGNUP_CODE on the server.',
          },
          500,
        );
      }
      if (!data.adminCode || data.adminCode !== requiredCode) {
        return c.json({ error: 'Invalid admin signup code' }, 403);
      }
    }

    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existing.length > 0) {
      return c.json({ error: 'An account with this email already exists' }, 409);
    }

    // The first admin (using ADMIN_SIGNUP_CODE) bootstraps as Super Admin.
    // Later code-based admin signups are Reviewers; roles can be changed in the admin dashboard.
    const [{ count: adminCount }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(eq(users.role, 'admin'));
    const assignedAdminRole = data.role === 'admin'
      ? (adminCount === 0 ? 'super_admin' : 'reviewer')
      : null;

    let user: typeof users.$inferSelect;
    try {
      user = await db.transaction(async (tx) => {
        const [created] = await tx
          .insert(users)
          .values({
            role: data.role,
            adminRole: assignedAdminRole,
            name: data.name.trim(),
            email,
            passwordHash: hashPassword(data.password),
            phone: data.phone ?? null,
            university: data.university ?? null,
            program: data.program ?? null,
          })
          .returning();

        if (invite) {
          const [claimed] = await tx
            .update(referralInvites)
            .set({ usedAt: new Date(), usedByUserId: created.id })
            .where(
              and(
                eq(referralInvites.id, invite.id),
                isNull(referralInvites.usedAt),
                gt(referralInvites.expiresAt, new Date()),
              ),
            )
            .returning();

          if (!claimed) {
            throw new Error('REFERRAL_CODE_ALREADY_USED');
          }
        }

        return created;
      });
    } catch (err: any) {
      if (err?.message === 'REFERRAL_CODE_ALREADY_USED') {
        return c.json({ error: 'This referral code has already been used.' }, 400);
      }
      throw err;
    }

    const verification = await issueVerificationEmail({
      id: user.id,
      name: user.name,
      email: user.email,
    });
    codeAttempts.delete(email);

    const verificationLinkAvailable = shouldExposeVerifyLink(verification.emailSent);
    return c.json(
      {
        requiresEmailVerification: true,
        emailSent: verification.emailSent,
        message: verification.emailSent
          ? 'Account created. Please verify your email before signing in.'
          : 'Account created, but we could not send the verification email automatically. You can verify now using the link below (or use "Resend verification email" later).',
        // Expose the link when email delivery failed so the user is not blocked.
        verifyUrl: verificationLinkAvailable ? verification.verifyUrl : undefined,
        user: await publicUser(user),
      },
      201,
    );
  },
);

authRoute.post(
  '/request-password-reset',
  zValidator('json', requestPasswordResetSchema, (result, c) => {
    if (!result.success) {
      return c.json({ error: 'Enter a valid email address.' }, 400);
    }
  }),
  async (c) => {
    const email = normalizeEmail(c.req.valid('json').email);
    const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
    const user = rows[0];

    if (user) {
      const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
      await db.insert(emailVerificationTokens).values({
        userId: user.id,
        tokenHash: hashPasswordResetCode(user.id, code),
        expiresAt,
      });
      await sendPasswordResetEmail({
        to: user.email,
        name: user.name,
        code,
        expiresAt,
      });
    }

    return c.json({
      ok: true,
      message: 'If an account exists for this email, a password reset code has been sent.',
    });
  },
);

authRoute.post(
  '/reset-password',
  zValidator('json', resetPasswordSchema, (result, c) => {
    if (!result.success) {
      return c.json({ error: 'Enter a valid email, 6-digit code, and a new password.' }, 400);
    }
  }),
  async (c) => {
    const data = c.req.valid('json');
    const email = normalizeEmail(data.email);
    const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
    const user = rows[0];
    const now = new Date();

    const matches = user
      ? await db
          .select({ id: emailVerificationTokens.id })
          .from(emailVerificationTokens)
          .where(
            and(
              eq(emailVerificationTokens.userId, user.id),
              eq(emailVerificationTokens.tokenHash, hashPasswordResetCode(user.id, data.code)),
              isNull(emailVerificationTokens.usedAt),
              gt(emailVerificationTokens.expiresAt, now),
            ),
          )
          .limit(1)
      : [];

    if (!user || matches.length === 0) {
      return c.json({ error: 'Incorrect or expired reset code.' }, 400);
    }

    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({ passwordHash: hashPassword(data.password), updatedAt: now })
        .where(eq(users.id, user.id));
      await tx
        .update(emailVerificationTokens)
        .set({ usedAt: now })
        .where(eq(emailVerificationTokens.id, matches[0].id));
    });

    return c.json({ ok: true, message: 'Password updated. You can now sign in.' });
  },
);

// --- Login: asks for role (admin or candidate) ---
authRoute.post(
  '/login',
  zValidator('json', loginSchema, (result, c) => {
    if (!result.success) {
      return c.json(
        { error: 'Validation failed', details: result.error.flatten() },
        400,
      );
    }
  }),
  async (c) => {
    const data = c.req.valid('json');
    const email = normalizeEmail(data.email);

    const rows = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    const user = rows[0];
    if (!user || user.deletedAt) {
      return c.json({ error: 'Invalid email or password' }, 401);
    }

    // Accounts created via Google/GitHub have no local password; guide them to social sign-in.
    const isOauthOnlyAccount = user.passwordHash.startsWith('oauth:');
    if (isOauthOnlyAccount) {
      return c.json(
        {
          error:
            'This account uses Google/GitHub sign-in (no password was set). Use "Continue with Google/GitHub" below, or sign up with an email and password.',
          oauthAccount: true,
        },
        400,
      );
    }

    if (!verifyPassword(data.password, user.passwordHash)) {
      return c.json({ error: 'Invalid email or password' }, 401);
    }
    if (user.role !== data.role) {
      return c.json(
        {
          error: `This account is registered as ${user.role}, not ${data.role}.`,
        },
        403,
      );
    }
    if (!user.emailVerifiedAt) {
      // The user has the right password but hasn't verified. Issue a fresh code/link
      // so they can complete verification without hunting for the old email.
      const verification = await issueVerificationEmail({
        id: user.id,
        name: user.name,
        email: user.email,
      });
      codeAttempts.delete(email);
      return c.json(
        {
          error: 'Please verify your email address before signing in.',
          requiresEmailVerification: true,
          email: user.email,
          emailSent: verification.emailSent,
          verifyUrl: shouldExposeVerifyLink(verification.emailSent) ? verification.verifyUrl : undefined,
          message: verification.emailSent
            ? 'We sent a new verification code to your email.'
            : 'Email delivery is not configured. Use the verification link below to verify now.',
        },
        403,
      );
    }

    const token = createAuthToken(user);
    return c.json({ token, user: await publicUser(user) });
  },
);

// --- Verify email (token from link) ---
authRoute.post(
  '/verify-email',
  zValidator('json', verifyEmailSchema, (result, c) => {
    if (!result.success) {
      return c.json({ error: 'Invalid verification token' }, 400);
    }
  }),
  async (c) => {
    const { token } = c.req.valid('json');
    const tokenHash = hashEmailVerificationToken(token);
    const now = new Date();

    const rows = await db
      .select({
        tokenId: emailVerificationTokens.id,
        userId: emailVerificationTokens.userId,
        expiresAt: emailVerificationTokens.expiresAt,
        usedAt: emailVerificationTokens.usedAt,
        emailVerifiedAt: users.emailVerifiedAt,
      })
      .from(emailVerificationTokens)
      .innerJoin(users, eq(users.id, emailVerificationTokens.userId))
      .where(eq(emailVerificationTokens.tokenHash, tokenHash))
      .limit(1);

    const record = rows[0];
    if (!record) {
      return c.json({ error: 'Invalid or expired verification link.' }, 400);
    }
    if (record.emailVerifiedAt) {
      return c.json({ ok: true, alreadyVerified: true, message: 'Email is already verified. You can sign in.' });
    }
    if (record.usedAt || record.expiresAt <= now) {
      return c.json({ error: 'This verification link is invalid or has expired.' }, 400);
    }

    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({ emailVerifiedAt: now, updatedAt: now })
        .where(and(eq(users.id, record.userId), isNull(users.emailVerifiedAt)));
      await tx
        .update(emailVerificationTokens)
        .set({ usedAt: now })
        .where(eq(emailVerificationTokens.userId, record.userId));
    });

    return c.json({ ok: true, message: 'Email verified. You can now sign in.' });
  },
);

// --- Verify email (6-digit code from the email) ---
authRoute.post('/verify-code', async (c) => {
  const body = (await c.req.json().catch(() => null)) as { email?: unknown; code?: unknown } | null;
  const email = typeof body?.email === 'string' ? normalizeEmail(body.email) : '';
  const code = typeof body?.code === 'string' ? body.code.replace(/\s+/g, '') : '';

  if (!email || !/^\d{6}$/.test(code)) {
    return c.json({ error: 'Enter the 6-digit code from your email.' }, 400);
  }
  if (isCodeLocked(email)) {
    return c.json(
      { error: 'Too many incorrect attempts. Tap "Resend verification email" to get a new code.' },
      429,
    );
  }

  const found = await db.select().from(users).where(eq(users.email, email)).limit(1);
  const user = found[0];
  if (user?.emailVerifiedAt) {
    return c.json({ ok: true, alreadyVerified: true, message: 'Email is already verified. You can sign in.' });
  }

  const now = new Date();
  const matches = user
    ? await db
        .select({ id: emailVerificationTokens.id })
        .from(emailVerificationTokens)
        .where(
          and(
            eq(emailVerificationTokens.userId, user.id),
            eq(emailVerificationTokens.tokenHash, hashVerificationCode(user.id, code)),
            isNull(emailVerificationTokens.usedAt),
            gt(emailVerificationTokens.expiresAt, now),
          ),
        )
        .limit(1)
    : [];

  if (!user || matches.length === 0) {
    recordFailedCodeAttempt(email);
    return c.json({ error: 'Incorrect or expired code. Check the latest email or resend a new one.' }, 400);
  }

  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({ emailVerifiedAt: now, updatedAt: now })
      .where(and(eq(users.id, user.id), isNull(users.emailVerifiedAt)));
    await tx
      .update(emailVerificationTokens)
      .set({ usedAt: now })
      .where(eq(emailVerificationTokens.userId, user.id));
  });
  codeAttempts.delete(email);

  return c.json({ ok: true, message: 'Email verified. You can now sign in.' });
});

// --- Resend verification email ---
authRoute.post(
  '/resend-verification',
  zValidator('json', resendVerificationSchema, (result, c) => {
    if (!result.success) {
      return c.json({ error: 'Invalid email address' }, 400);
    }
  }),
  async (c) => {
    const email = normalizeEmail(c.req.valid('json').email);
    const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
    const user = rows[0];

    // Generic response to avoid account enumeration.
    if (!user || user.emailVerifiedAt) {
      return c.json({ ok: true, message: 'If an unverified account exists for this email, a verification link has been sent.' });
    }

    const verification = await issueVerificationEmail({
      id: user.id,
      name: user.name,
      email: user.email,
    });
    codeAttempts.delete(email);

    const verificationLinkAvailable = shouldExposeVerifyLink(verification.emailSent);
    return c.json({
      ok: true,
      emailSent: verification.emailSent,
      message: verification.emailSent
        ? 'Verification email sent. Please check your inbox for the new code.'
        : 'We could not send the verification email automatically. You can verify now using the link below.',
      verifyUrl: verificationLinkAvailable ? verification.verifyUrl : undefined,
    });
  },
);

// --- Current user ---
authRoute.get('/me', requireAuth, async (c) => {
  const auth = c.get('user');
  const rows = await db.select().from(users).where(eq(users.id, auth.userId)).limit(1);
  const user = rows[0];
  if (!user) return c.json({ error: 'User not found' }, 404);
  return c.json(await publicUser(user));
});

// --- Update own profile ---
authRoute.patch(
  '/me',
  requireAuth,
  zValidator('json', updateProfileSchema, (result, c) => {
    if (!result.success) {
      return c.json(
        { error: 'Validation failed', details: result.error.flatten() },
        400,
      );
    }
  }),
  async (c) => {
    const auth = c.get('user');
    const data = c.req.valid('json');

    const [updated] = await db
      .update(users)
      .set({
        name: data.name.trim(),
        phone: data.phone ?? null,
        university: data.university ?? null,
        program: data.program ?? null,
        branch: data.branch ?? null,
        location: data.location ?? null,
        linkedinUrl: data.linkedinUrl ?? null,
        githubUrl: data.githubUrl ?? null,
        profilePhotoUrl: data.profilePhotoUrl ?? null,
        profilePhotoFileName: data.profilePhotoFileName ?? null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, auth.userId))
      .returning();

    if (!updated) return c.json({ error: 'User not found' }, 404);
    return c.json(await publicUser(updated));
  },
);

// --- Google / GitHub sign-in (see ./oauth.ts) ---
authRoute.route('/', oauthRoute);