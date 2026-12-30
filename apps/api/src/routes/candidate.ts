import { Hono } from 'hono';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { db } from '../db/index.js';
import {
  submissions,
  consentRecords,
  referralInvites,
  profileLikes,
  profileReviews,
  users,
} from '../db/schema';
import { requireAuth } from '../middleware';
import { sendReferralEmail } from '../email';
import { signupUrlFor } from '../referrals';
import { getCandidateFeatureLimits } from '../featureLimits';

export const candidateRoute = new Hono();

candidateRoute.use('*', requireAuth);

candidateRoute.get('/limits', async (c) => {
  const user = c.get('user');
  return c.json({ items: await getCandidateFeatureLimits(user.userId) });
});

// Candidate can list only their own submissions.
candidateRoute.get('/submissions', async (c) => {
  const user = c.get('user');
  const rows = await db
    .select()
    .from(submissions)
    .leftJoin(consentRecords, eq(consentRecords.submissionId, submissions.id))
    .where(and(eq(submissions.userId, user.userId), isNull(submissions.deletedAt)))
    .orderBy(desc(submissions.createdAt));

  return c.json({
    items: rows.map((r) => ({ ...r.submissions, consent: r.consent_records })),
    total: rows.length,
  });
});

// Candidate can view only their own submission detail.
candidateRoute.get('/submissions/:id', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');

  const rows = await db
    .select()
    .from(submissions)
    .leftJoin(consentRecords, eq(consentRecords.submissionId, submissions.id))
    .where(and(eq(submissions.id, id), eq(submissions.userId, user.userId), isNull(submissions.deletedAt)))
    .limit(1);

  if (rows.length === 0) return c.json({ error: 'Not found' }, 404);

  const row = rows[0];
  return c.json({ ...row.submissions, consent: row.consent_records });
});

// Candidate stats
candidateRoute.get('/stats', async (c) => {
  const user = c.get('user');
  const [submissionStats, referralStats] = await Promise.all([
    db
      .select({
        total: sql<number>`count(*)::int`,
        pending: sql<number>`count(*) filter (where ${submissions.approvalStatus} = 'pending')::int`,
        approved: sql<number>`count(*) filter (where ${submissions.approvalStatus} = 'approved')::int`,
        rejected: sql<number>`count(*) filter (where ${submissions.approvalStatus} = 'rejected')::int`,
      })
      .from(submissions)
      .where(and(eq(submissions.userId, user.userId), isNull(submissions.deletedAt))),
    db
      .select({
        referrals: sql<number>`count(*)::int`,
        convertedReferrals: sql<number>`count(*) filter (where ${referralInvites.usedAt} is not null)::int`,
      })
      .from(referralInvites)
      .where(eq(referralInvites.referredByUserId, user.userId)),
  ]);

  return c.json({ ...submissionStats[0], ...referralStats[0] });
});

candidateRoute.get('/notifications', async (c) => {
  const user = c.get('user');
  const [submissionRows, referralRows, reviewRows, likeRows] = await Promise.all([
    db
      .select({
        id: submissions.id,
        type: submissions.type,
        approvalStatus: submissions.approvalStatus,
        updatedAt: submissions.updatedAt,
      })
      .from(submissions)
      .where(and(eq(submissions.userId, user.userId), isNull(submissions.deletedAt)))
      .orderBy(desc(submissions.updatedAt))
      .limit(30),
    db
      .select({
        id: referralInvites.id,
        referredName: referralInvites.referredName,
        usedAt: referralInvites.usedAt,
      })
      .from(referralInvites)
      .where(eq(referralInvites.referredByUserId, user.userId))
      .orderBy(desc(referralInvites.createdAt))
      .limit(30),
    db
      .select({
        id: profileReviews.id,
        comment: profileReviews.comment,
        createdAt: profileReviews.createdAt,
        reviewerName: users.name,
      })
      .from(profileReviews)
      .innerJoin(users, eq(profileReviews.reviewerUserId, users.id))
      .where(and(eq(profileReviews.profileUserId, user.userId), isNull(profileReviews.deletedAt)))
      .orderBy(desc(profileReviews.createdAt))
      .limit(30),
    db
      .select({
        id: profileLikes.id,
        reaction: profileLikes.reaction,
        createdAt: profileLikes.createdAt,
        reviewerName: users.name,
      })
      .from(profileLikes)
      .innerJoin(users, eq(profileLikes.reviewerUserId, users.id))
      .where(eq(profileLikes.profileUserId, user.userId))
      .orderBy(desc(profileLikes.createdAt))
      .limit(30),
  ]);

  const items = [
    ...submissionRows
      .filter((row) => row.approvalStatus === 'approved' || row.approvalStatus === 'rejected')
      .map((row) => ({
        id: `submission-${row.id}`,
        kind: row.approvalStatus,
        title: row.approvalStatus === 'approved' ? 'Submission approved' : 'Submission needs attention',
        message: `Your ${row.type.replaceAll('_', ' ')} submission was ${row.approvalStatus}.`,
        createdAt: row.updatedAt,
        href: '/candidate',
      })),
    ...referralRows
      .filter((row) => row.usedAt)
      .map((row) => ({
        id: `referral-${row.id}`,
        kind: 'referral',
        title: 'Referral signup completed',
        message: `${row.referredName} signed up using your referral.`,
        createdAt: row.usedAt!,
        href: '/candidate',
      })),
    ...reviewRows.map((row) => ({
      id: `review-${row.id}`,
      kind: 'review',
      title: 'New profile review',
      message: `${row.reviewerName} reviewed your profile: "${row.comment}"`,
      createdAt: row.createdAt,
      href: '/reviews',
    })),
    ...likeRows.map((row) => ({
      id: `reaction-${row.id}`,
      kind: row.reaction,
      title: row.reaction === 'like' ? 'Your profile was liked' : 'Your profile was disliked',
      message: `${row.reviewerName} ${row.reaction === 'like' ? 'liked' : 'disliked'} your profile.`,
      createdAt: row.createdAt,
      href: '/reviews',
    })),
  ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return c.json({ items });
});

candidateRoute.get('/referrals', async (c) => {
  const user = c.get('user');
  const rows = await db
    .select({
      id: referralInvites.id,
      code: referralInvites.code,
      referredName: referralInvites.referredName,
      referredTo: referralInvites.referredTo,
      expiresAt: referralInvites.expiresAt,
      emailSentAt: referralInvites.emailSentAt,
      usedAt: referralInvites.usedAt,
      createdAt: referralInvites.createdAt,
    })
    .from(referralInvites)
    .where(eq(referralInvites.referredByUserId, user.userId))
    .orderBy(desc(referralInvites.createdAt));

  const now = Date.now();
  return c.json({
    items: rows.map((row) => ({
      ...row,
      status: row.usedAt
        ? 'signed_up'
        : new Date(row.expiresAt).getTime() <= now
          ? 'expired'
          : row.emailSentAt
            ? 'email_sent'
            : 'pending',
    })),
  });
});

candidateRoute.post('/referrals/:id/resend', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const [invite] = await db
    .select()
    .from(referralInvites)
    .where(and(eq(referralInvites.id, id), eq(referralInvites.referredByUserId, user.userId)))
    .limit(1);

  if (!invite) return c.json({ error: 'Referral not found' }, 404);
  if (invite.usedAt) return c.json({ error: 'This referral has already signed up.' }, 409);
  if (invite.expiresAt.getTime() <= Date.now()) {
    return c.json({ error: 'This referral has expired.' }, 409);
  }

  let emailSent: boolean;
  try {
    emailSent = await sendReferralEmail({
      to: invite.referredTo,
      referredName: invite.referredName,
      referredByName: invite.referredBy,
      referredByEmail: invite.referredByEmail,
      referralCode: invite.code,
      signupUrl: signupUrlFor(invite.referredTo, invite.code),
      expiresAt: invite.expiresAt,
    });
  } catch {
    return c.json({ error: 'Referral email could not be sent. Please try again.' }, 502);
  }

  if (!emailSent) {
    return c.json({ error: 'Referral email could not be sent. Please try again.' }, 502);
  }

  await db
    .update(referralInvites)
    .set({ emailSentAt: new Date() })
    .where(eq(referralInvites.id, invite.id));

  return c.json({ ok: true, emailSentAt: new Date().toISOString() });
});
