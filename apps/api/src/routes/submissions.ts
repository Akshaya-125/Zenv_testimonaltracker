import { Hono } from 'hono';
import { and, eq } from 'drizzle-orm';
import { zValidator } from '@hono/zod-validator';
import { db } from '../db/index.js';
import { submissions, consentRecords, referralInvites } from '../db/schema';
import { createSubmissionSchema } from '../validation';
import { optionalAuth } from '../middleware';
import { CONSENT_TEXT } from '@zenv/shared';
import { createReferralInvite } from '../referrals';
import { assertFeatureLimit, FeatureLimitError } from '../featureLimits';

export const submissionsRoute = new Hono();

submissionsRoute.use('*', optionalAuth);

submissionsRoute.post(
  '/',
  zValidator('json', createSubmissionSchema, (result, c) => {
    if (!result.success) {
      return c.json(
        {
          error: 'Validation failed',
          details: result.error.flatten(),
        },
        400,
      );
    }
  }),
  async (c) => {
    const data = c.req.valid('json');

    // Capture a best-effort client IP for the consent record.
    const ip =
      c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ||
      c.req.header('x-real-ip') ||
      null;

    const authUser = c.get('user');
    const signedInCandidateUserId =
      authUser && !authUser.legacy && authUser.role === 'candidate'
        ? authUser.userId
        : null;

    if (signedInCandidateUserId && data.type !== 'referral') {
      try {
        await assertFeatureLimit(signedInCandidateUserId, data.type);
      } catch (err) {
        if (err instanceof FeatureLimitError) {
          return c.json(
            {
              error: err.message,
              code: 'FEATURE_LIMIT_REACHED',
              feature: err.feature,
              usage: err.usage,
              limitCount: err.limitCount,
              period: err.period,
              periodCount: err.periodCount,
            },
            409,
          );
        }
        throw err;
      }
    }

    // Referrals do NOT go to the admin submission pipeline.
    // We create an invite and email the referred person instead.
    if (data.type === 'referral') {
      if (data.referralDirection === 'referred') {
        if (!signedInCandidateUserId || !authUser) {
          return c.json({ error: 'Sign in to save your referral details.' }, 401);
        }

        const code = data.referrerReferralCode!.trim().toUpperCase();
        const normalizedEmail = authUser.email.trim().toLowerCase();
        const [matchingInvite] = await db
          .select({ id: referralInvites.id })
          .from(referralInvites)
          .where(
            and(
              eq(referralInvites.code, code),
              eq(referralInvites.referredTo, normalizedEmail),
            ),
          )
          .limit(1);

        if (!matchingInvite) {
          return c.json(
            { error: 'The Referral ID is invalid or does not belong to this account.' },
            400,
          );
        }

        return c.json(
          {
            referral: true,
            created: false,
            emailSent: false,
            referralId: code,
            direction: 'referred',
            message: 'Your Referral ID has been verified.',
          },
          201,
        );
      }

      try {
        const invite = await createReferralInvite(data, {
          ip,
          referrerUserId: signedInCandidateUserId,
        });

        return c.json(
          {
            referral: true,
            created: invite.created,
            emailSent: invite.emailSent,
            referralId: invite.code,
            direction: 'refer',
            message: invite.created
              ? invite.emailSent
                ? `Referral invite sent. Your friend's auto-generated Referral ID is ${invite.code}.`
                : `Referral saved. Your friend's auto-generated Referral ID is ${invite.code}; email delivery is not configured.`
              : invite.emailSent
                ? `An active referral invite already exists. Their Referral ID is ${invite.code}; we resent the signup link.`
                : `An active referral invite already exists for this email. Their Referral ID is ${invite.code}.`,
          },
          201,
        );
      } catch (err: any) {
        if (err instanceof FeatureLimitError) {
          return c.json(
            {
              error: err.message,
              code: 'FEATURE_LIMIT_REACHED',
              feature: err.feature,
              usage: err.usage,
              limitCount: err.limitCount,
              period: err.period,
              periodCount: err.periodCount,
            },
            409,
          );
        }
        console.error(err);
        return c.json(
          {
            error:
              err?.message ||
              'Referral saved, but the email could not be sent. Please try again.',
          },
          502,
        );
      }
    }

    // Non-referral submissions have no referral status.
    const referralStatus = null;

    // If the submitter is signed in, link the submission to their account.
    const userId = signedInCandidateUserId;

    const result = await db.transaction(async (tx) => {
      const [submission] = await tx
        .insert(submissions)
        .values({
          userId,
          studentName: data.studentName,
          studentEmail: data.studentEmail,
          studentPhone: data.studentPhone ?? null,
          university: data.university ?? null,
          program: data.program ?? null,
          type: data.type,
          videoMethod: data.videoMethod || 'link',
          videoUrl: data.videoUrl ?? null,
          uploadedVideoUrl: data.uploadedVideoUrl ?? null,
          videoFileName: data.videoFileName ?? null,
          companyName: data.companyName ?? null,
          internshipExperience: data.internshipExperience ?? null,
          learnedFromInternship: data.learnedFromInternship ?? null,
          testimonialText: data.testimonialText ?? null,
          linkedInPostUrl: data.linkedInPostUrl ?? null,
          referredName: data.referredName ?? null,
          referredEmail: data.referredEmail ?? null,
          referredPhone: data.referredPhone ?? null,
          referredUniversity: data.referredUniversity ?? null,
          referralNotes: data.referralNotes ?? null,
          ambassadorPassingYear: data.ambassadorPassingYear ?? null,
          ambassadorExpertise: data.ambassadorExpertise ?? null,
          ambassadorMotivation: data.ambassadorMotivation ?? null,
          ambassadorHelpZenv: data.ambassadorHelpZenv ?? null,
          ambassadorSocialHandle: data.ambassadorSocialHandle ?? null,
          approvalStatus: 'pending',
          referralStatus,
        })
        .returning();

      const [consent] = await tx
        .insert(consentRecords)
        .values({
          submissionId: submission.id,
          consentGiven: true,
          consentTextVersion: data.consentTextVersion,
          consentText: CONSENT_TEXT,
          consentIp: ip,
          consentImageUrl:
            data.type === 'referral' || data.type === 'linkedin_post'
              ? null
              : (data.consentImageUrl ?? null),
          consentFileName: data.consentFileName ?? null,
          consentTakedownAgreed: data.consentTakedownAgreed,
          studentName: data.studentName,
          studentEmail: data.studentEmail,
        })
        .returning();

      return { submission, consent };
    });

    return c.json(
      {
        id: result.submission.id,
        status: result.submission.approvalStatus,
        consentTimestamp: result.consent.consentTimestamp,
        message: 'Submission received. Thank you!',
      },
      201,
    );
  },
);
