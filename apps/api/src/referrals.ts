import { randomBytes } from 'crypto';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { db } from './db/index.js';
import { referralInvites } from './db/schema';
import type { CreateSubmissionInput } from './validation';
import { REFERRAL_INVITE_DAYS } from '@zenv/shared';
import { sendReferralEmail } from './email';
import { assertFeatureLimit } from './featureLimits';

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function generateReferralCode(email: string, name: string): string {
  const emailBase = email.split('@')[0] || '';
  const slug = `${emailBase}-${name}`
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 18) || 'referred';
  return `ZENV-${slug}-${randomBytes(3).toString('hex').toUpperCase()}`;
}

export function signupUrlFor(email: string, code: string): string {
  const webAppUrl = (process.env.WEB_APP_URL || 'http://localhost:5173').replace(/\/$/, '');
  return `${webAppUrl}/signup?email=${encodeURIComponent(email)}&ref=${encodeURIComponent(code)}`;
}

export interface ReferralContext {
  ip: string | null;
  referrerUserId: string | null;
}

export interface CreateReferralInviteResult {
  created: boolean;
  code: string;
  expiresAt: Date;
  emailSent: boolean;
}

/**
 * Creates a referral invite instead of an admin submission.
 * An active invite is reused; if its email was never delivered, we retry sending it.
 */
export async function createReferralInvite(
  data: CreateSubmissionInput,
  context: ReferralContext,
): Promise<CreateReferralInviteResult> {
  const referredTo = normalizeEmail(data.referredEmail!);
  const referredByEmail = normalizeEmail(data.studentEmail);
  const referredByName = data.referredName!.trim();
  const referrerName = data.studentName.trim();

  const activeInvites = await db
    .select()
    .from(referralInvites)
    .where(
      and(
        eq(referralInvites.referredTo, referredTo),
        isNull(referralInvites.usedAt),
        gt(referralInvites.expiresAt, new Date()),
      ),
    )
    .orderBy(referralInvites.createdAt)
    .limit(1);

  if (activeInvites.length > 0) {
    const invite = activeInvites[0];
    let emailSent = !!invite.emailSentAt;

    if (!emailSent) {
      emailSent = await sendReferralEmail({
        to: referredTo,
        referredName: invite.referredName,
        referredByName: invite.referredBy,
        referredByEmail: invite.referredByEmail,
        referralCode: invite.code,
        signupUrl: signupUrlFor(referredTo, invite.code),
        expiresAt: invite.expiresAt,
      });

      if (emailSent) {
        await db
          .update(referralInvites)
          .set({ emailSentAt: new Date() })
          .where(eq(referralInvites.id, invite.id));
      }
    }

    return {
      created: false,
      code: invite.code,
      expiresAt: invite.expiresAt,
      emailSent,
    };
  }

  const now = new Date();
  if (context.referrerUserId) {
    await assertFeatureLimit(context.referrerUserId, 'referral');
  }
  const expiresAt = new Date(now.getTime() + REFERRAL_INVITE_DAYS * 24 * 60 * 60 * 1000);
  const code = generateReferralCode(referredTo, referredByName);

  const [invite] = await db
    .insert(referralInvites)
    .values({
      code,
      referredTo,
      referredBy: referrerName,
      expiresAt,
      referredName: referredByName,
      referredByEmail,
      referredByUserId: context.referrerUserId,
      referrerReferralCode: data.referrerReferralCode?.trim() || null,
      referralNotes: data.referralNotes ?? null,
      consentGiven: true,
      consentTextVersion: data.consentTextVersion,
      consentText:
        'Referred by a ZenV user. The referred person joins only by signing up themselves and consenting during signup.',
      consentTimestamp: new Date(),
      consentIp: context.ip,
      consentImageUrl: null,
      consentFileName: data.consentFileName ?? null,
    })
    .returning();

  let emailSent: boolean;
  try {
    emailSent = await sendReferralEmail({
      to: referredTo,
      referredName: referredByName,
      referredByName: referrerName,
      referredByEmail,
      referralCode: code,
      signupUrl: signupUrlFor(referredTo, code),
      expiresAt,
    });

    if (emailSent) {
      await db
        .update(referralInvites)
        .set({ emailSentAt: new Date() })
        .where(eq(referralInvites.id, invite.id));
    }
  } catch (err) {
    // Do not leave an invite that blocks a retry after a provider failure.
    await db.delete(referralInvites).where(eq(referralInvites.id, invite.id));
    throw err;
  }

  return { created: true, code, expiresAt, emailSent };
}

export async function lookupActiveReferral(email: string) {
  const normalized = normalizeEmail(email);
  const rows = await db
    .select()
    .from(referralInvites)
    .where(
      and(
        eq(referralInvites.referredTo, normalized),
        isNull(referralInvites.usedAt),
        gt(referralInvites.expiresAt, new Date()),
      ),
    )
    .orderBy(referralInvites.createdAt)
    .limit(1);

  return rows[0] || null;
}

/** Server-side verification used during signup. */
export function verifyReferralCode(
  invite: NonNullable<Awaited<ReturnType<typeof lookupActiveReferral>>>,
  code: string | undefined,
): boolean {
  return !!code && code === invite.code;
}
