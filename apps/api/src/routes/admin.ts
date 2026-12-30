import { Hono, type Context } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { and, desc, eq, gte, inArray, isNotNull, isNull, lt, sql, type SQL } from 'drizzle-orm';
import { db } from '../db/index.js';
import {
  submissions,
  consentRecords,
  referralInvites,
  users,
  candidateFeatureLimits,
} from '../db/schema';
import { requireAdmin, requireAdminRole, requireAuth } from '../middleware';
import {
  createAdminUserSchema,
  resendDecisionEmailSchema,
  updateSubmissionSchema,
  updateUserRoleSchema,
  updateFeatureLimitsSchema,
} from '../validation';
import { hashPassword, issueVerificationEmail, verifyUrlFor } from '../auth';
import { sendSubmissionDecisionEmail } from '../email';
import {
  isSubmissionType,
  isApprovalStatus,
  isReferralStatus,
  type AdminStats,
  type SubmissionReportPeriod,
  type SubmissionReportResponse,
  type SubmissionType,
  type ApprovalStatus,
  type AdminRole,
  type AdminFeature,
} from '@zenv/shared';

export const adminRoute = new Hono();

// Login/signup now live in /api/auth. All admin routes require auth + admin role.
adminRoute.use('*', requireAuth);
adminRoute.use('*', requireAdmin);

adminRoute.get(
  '/feature-limits',
  requireAdminRole('super_admin'),
  async (c) => {
    const rows = await db.select().from(candidateFeatureLimits);
    const configured = new Map(rows.map((row) => [row.feature, row]));
    return c.json({
      items: ([
        'testimonial_video',
        'linkedin_post',
        'referral',
        'campus_ambassador',
      ] as SubmissionType[]).map((feature) => {
        const row = configured.get(feature);
        return {
          feature,
          limitCount: row?.limitCount ?? null,
          period: row?.period ?? 'month',
          periodCount: row?.periodCount ?? 1,
        };
      }),
    });
  },
);

adminRoute.patch(
  '/feature-limits',
  requireAdminRole('super_admin'),
  zValidator('json', updateFeatureLimitsSchema, (result, c) => {
    if (!result.success) {
      return c.json({ error: 'Validation failed', details: result.error.flatten() }, 400);
    }
  }),
  async (c) => {
    const data = c.req.valid('json');
    await db.transaction(async (tx) => {
      for (const item of data.items) {
        await tx
          .insert(candidateFeatureLimits)
          .values({
            feature: item.feature,
            limitCount: item.limitCount,
            period: item.period,
            periodCount: item.periodCount,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: candidateFeatureLimits.feature,
            set: {
              limitCount: item.limitCount,
              period: item.period,
              periodCount: item.periodCount,
              updatedAt: new Date(),
            },
          });
      }
    });
    return c.json({ ok: true });
  },
);

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function publicAdminUser(user: typeof users.$inferSelect) {
  return {
    id: user.id,
    role: user.role,
    adminRole: user.adminRole,
    adminFeatures: user.adminFeatures,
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
    createdAt: user.createdAt,
  };
}

function exposeVerifyLink(): boolean {
  return process.env.EXPOSE_VERIFY_LINK === 'true';
}

function webAppUrl(): string {
  return (process.env.WEB_APP_URL || 'http://localhost:5173').replace(/\/$/, '');
}

function allowedAdminFeatures(c: Context): AdminFeature[] | null {
  const user = c.get('user');
  if (user.legacy || user.adminRole === 'super_admin') return null;
  return user.adminFeatures ?? [];
}

function featureAllowed(c: Context, feature: AdminFeature): boolean {
  const allowed = allowedAdminFeatures(c);
  return allowed === null || allowed.includes(feature);
}

// --- Users / role management ---
adminRoute.get('/users', async (c) => {
  const role = c.req.query('role');
  const q = c.req.query('q')?.trim();
  const conditions: SQL[] = [];
  if (role === 'admin' || role === 'candidate') conditions.push(eq(users.role, role));
  if (q) {
    const like = `%${q.toLowerCase()}%`;
    conditions.push(
      sql`(lower(${users.name}) like ${like} or lower(${users.email}) like ${like})`,
    );
  }
  conditions.push(isNull(users.deletedAt));
  const where = and(...conditions);
  const rows = await db
    .select()
    .from(users)
    .where(where)
    .orderBy(desc(users.createdAt))
    .limit(500);

  return c.json({ items: rows.map(publicAdminUser), total: rows.length });
});

adminRoute.post(
  '/users',
  requireAdminRole('super_admin'),
  zValidator('json', createAdminUserSchema, (result, c) => {
    if (!result.success) {
      return c.json({ error: 'Validation failed', details: result.error.flatten() }, 400);
    }
  }),
  async (c) => {
    const data = c.req.valid('json');
    const email = normalizeEmail(data.email);
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    if (existing.length > 0) {
      return c.json({ error: 'An account with this email already exists' }, 409);
    }

    const [user] = await db
      .insert(users)
      .values({
        role: data.role,
        adminRole: data.role === 'admin' ? (data.adminRole ?? 'reviewer') : null,
        adminFeatures:
          data.role === 'admin'
            ? data.adminRole === 'super_admin'
              ? ['testimonial_video', 'linkedin_post', 'referral', 'campus_ambassador']
              : data.adminFeatures
            : [],
        name: data.name.trim(),
        email,
        passwordHash: hashPassword(data.password),
        phone: data.phone ?? null,
        university: data.university ?? null,
        program: data.program ?? null,
      })
      .returning();

    let emailSent = false;
    let verifyUrl: string | undefined;
    if (data.sendVerificationEmail) {
      const verification = await issueVerificationEmail({
        id: user.id,
        name: user.name,
        email: user.email,
      });
      emailSent = verification.emailSent;
      if (!emailSent && exposeVerifyLink()) verifyUrl = verification.verifyUrl;
    }

    return c.json(
      {
        user: publicAdminUser(user),
        emailSent,
        verifyUrl,
        message: emailSent
          ? 'Account created. A verification email has been sent.'
          : data.sendVerificationEmail
            ? 'Account created, but email delivery is not configured. Use "Resend verification email" on the sign-in page, or share the verification link below in local development.'
            : 'Account created without sending a verification email.',
      },
      201,
    );
  },
);

adminRoute.patch(
  '/users/:id',
  requireAdminRole('super_admin'),
  zValidator('json', updateUserRoleSchema, (result, c) => {
    if (!result.success) {
      return c.json({ error: 'Validation failed', details: result.error.flatten() }, 400);
    }
  }),
  async (c) => {
    const id = c.req.param('id');
    const data = c.req.valid('json');
    const currentUser = c.get('user');

    const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
    const target = rows[0];
    if (!target) return c.json({ error: 'Not found' }, 404);

    const nextRole = data.role ?? target.role;
    if (target.role === 'candidate' && nextRole === 'admin') {
      return c.json({ error: 'Candidates cannot be promoted to admin' }, 400);
    }
    const nextAdminRole: AdminRole | null =
      nextRole === 'admin'
        ? (data.adminRole ?? target.adminRole ?? 'reviewer')
        : null;
    const nextAdminFeatures: AdminFeature[] =
      nextRole === 'admin'
        ? nextAdminRole === 'super_admin'
          ? ['testimonial_video', 'linkedin_post', 'referral', 'campus_ambassador']
          : data.adminFeatures ?? target.adminFeatures
        : [];
    if (nextRole === 'admin' && !nextAdminRole) {
      return c.json({ error: 'Choose an admin role' }, 400);
    }

    // A super admin cannot remove their own ability to manage roles.
    if (
      !currentUser.legacy &&
      currentUser.userId === id &&
      (nextRole !== 'admin' || nextAdminRole !== 'super_admin')
    ) {
      return c.json({ error: 'You cannot change your own Super Admin role' }, 403);
    }

    // Keep at least one Super Admin in the system.
    if (
      target.role === 'admin' &&
      target.adminRole === 'super_admin' &&
      (nextRole !== 'admin' || nextAdminRole !== 'super_admin')
    ) {
      const [{ count }] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(users)
        .where(and(eq(users.role, 'admin'), eq(users.adminRole, 'super_admin')));
      if (count <= 1) {
        return c.json({ error: 'At least one Super Admin must remain' }, 400);
      }
    }

    const [updated] = await db
      .update(users)
      .set({
        role: nextRole,
        adminRole: nextAdminRole,
        adminFeatures: nextAdminFeatures,
        updatedAt: new Date(),
      })
      .where(eq(users.id, id))
      .returning();

    return c.json(publicAdminUser(updated));
  },
);

// --- Referral verification ---
adminRoute.get('/referrals', async (c) => {
  if (!featureAllowed(c, 'referral')) {
    return c.json({ error: 'You do not have access to referrals' }, 403);
  }
  const rows = await db
    .select({
      id: referralInvites.id,
      code: referralInvites.code,
      referredTo: referralInvites.referredTo,
      referredBy: referralInvites.referredBy,
      referredByEmail: referralInvites.referredByEmail,
      referredName: referralInvites.referredName,
      expiresAt: referralInvites.expiresAt,
      usedAt: referralInvites.usedAt,
      usedByUserId: referralInvites.usedByUserId,
      adminVerifiedAt: referralInvites.adminVerifiedAt,
      adminVerifiedByUserId: referralInvites.adminVerifiedByUserId,
      createdAt: referralInvites.createdAt,
      candidateId: users.id,
      candidateName: users.name,
      candidateEmail: users.email,
      candidateRole: users.role,
      candidateApprovedAt: users.adminApprovedAt,
    })
    .from(referralInvites)
    .leftJoin(users, eq(referralInvites.usedByUserId, users.id))
    .orderBy(desc(referralInvites.createdAt))
    .limit(500);

  return c.json({
    items: rows.map((row) => ({
      id: row.id,
      code: row.code,
      referredTo: row.referredTo,
      referredBy: row.referredBy,
      referredByEmail: row.referredByEmail,
      referredName: row.referredName,
      expiresAt: row.expiresAt,
      usedAt: row.usedAt,
      usedByUserId: row.usedByUserId,
      adminVerifiedAt: row.adminVerifiedAt,
      adminVerifiedByUserId: row.adminVerifiedByUserId,
      createdAt: row.createdAt,
      candidate: row.candidateId
        ? {
            id: row.candidateId,
            name: row.candidateName,
            email: row.candidateEmail,
            role: row.candidateRole,
            adminApprovedAt: row.candidateApprovedAt,
          }
        : null,
    })),
    total: rows.length,
  });
});

adminRoute.patch(
  '/referrals/:id/verify',
  requireAdminRole('super_admin', 'reviewer'),
  async (c) => {
    const id = c.req.param('id');
    const currentUser = c.get('user');
    if (!id) return c.json({ error: 'Referral ID is required' }, 400);

    const [invite] = await db
      .select()
      .from(referralInvites)
      .where(eq(referralInvites.id, id))
      .limit(1);
    if (!invite) return c.json({ error: 'Referral not found' }, 404);
    if (!invite.usedByUserId) {
      return c.json({ error: 'The referred candidate has not signed up yet.' }, 400);
    }

    const [candidate] = await db
      .select()
      .from(users)
      .where(eq(users.id, invite.usedByUserId))
      .limit(1);
    if (!candidate || candidate.role !== 'candidate') {
      return c.json({ error: 'The referred account is not a candidate.' }, 400);
    }

    const now = new Date();
    const adminId = currentUser.legacy ? null : currentUser.userId;
    await db.transaction(async (tx) => {
      await tx
        .update(referralInvites)
        .set({
          adminVerifiedAt: invite.adminVerifiedAt ?? now,
          adminVerifiedByUserId: adminId,
        })
        .where(eq(referralInvites.id, invite.id));

      await tx
        .update(users)
        .set({
          adminApprovedAt: candidate.adminApprovedAt ?? now,
          adminApprovedByUserId: adminId,
          updatedAt: now,
        })
        .where(eq(users.id, candidate.id));
    });

    return c.json({
      ok: true,
      message: 'Referral verified and candidate account approved.',
      adminVerifiedAt: invite.adminVerifiedAt ?? now,
      candidateAdminApprovedAt: candidate.adminApprovedAt ?? now,
    });
  },
);

// --- Stats ---
adminRoute.get('/stats', async (c) => {
  const allowedFeatures = allowedAdminFeatures(c);
  const rows = await db
    .select()
    .from(submissions)
    .where(
      allowedFeatures
        ? and(inArray(submissions.type, allowedFeatures), isNull(submissions.deletedAt))
        : isNull(submissions.deletedAt),
    );
  const now = Date.now();
  const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;

  const byType: Record<SubmissionType, number> = {
    testimonial_video: 0,
    linkedin_post: 0,
    referral: 0,
    campus_ambassador: 0,
  };
  const referrals = { total: 0, new: 0, contacted: 0, qualified: 0, converted: 0, declined: 0 };
  let pending = 0;
  let approved = 0;
  let rejected = 0;
  let recent7Days = 0;

  for (const r of rows) {
    byType[r.type as SubmissionType] = (byType[r.type as SubmissionType] || 0) + 1;
    if (r.approvalStatus === 'pending') pending++;
    else if (r.approvalStatus === 'approved') approved++;
    else if (r.approvalStatus === 'rejected') rejected++;

    if (r.type === 'referral') {
      referrals.total++;
      const rs = r.referralStatus || 'new';
      if (rs in referrals) (referrals as any)[rs]++;
    }

    if (new Date(r.createdAt).getTime() >= sevenDaysAgo) recent7Days++;
  }

  const stats: AdminStats = {
    total: rows.length,
    pending,
    approved,
    rejected,
    byType,
    referrals,
    recent7Days,
  };

  return c.json(stats);
});

function reportRange(period: SubmissionReportPeriod, value?: string) {
  const now = new Date();
  let year = now.getUTCFullYear();
  let month = now.getUTCMonth() + 1;
  let day = now.getUTCDate();

  if (value) {
    const match =
      period === 'day'
        ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
        : period === 'month'
          ? /^(\d{4})-(\d{2})$/.exec(value)
          : /^(\d{4})$/.exec(value);
    if (!match) return null;

    year = Number(match[1]);
    month = period === 'year' ? 1 : Number(match[2] || 1);
    day = period === 'day' ? Number(match[3]) : 1;
  }

  const start = new Date(Date.UTC(year, month - 1, day));
  if (
    start.getUTCFullYear() !== year ||
    start.getUTCMonth() !== month - 1 ||
    start.getUTCDate() !== day
  ) {
    return null;
  }

  const end =
    period === 'day'
      ? new Date(Date.UTC(year, month - 1, day + 1))
      : period === 'month'
        ? new Date(Date.UTC(year, month, 1))
        : new Date(Date.UTC(year + 1, 0, 1));

  const label =
    period === 'day'
      ? start.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          timeZone: 'UTC',
        })
      : period === 'month'
        ? start.toLocaleDateString('en-US', {
            month: 'long',
            year: 'numeric',
            timeZone: 'UTC',
          })
        : String(year);

  return { start, end, label };
}

async function reportCounts(
  range: { start: Date; end: Date; label: string },
  allowedFeatures: AdminFeature[] | null,
) {
  const conditions: SQL[] = [
    gte(submissions.createdAt, range.start),
    lt(submissions.createdAt, range.end),
    isNull(submissions.deletedAt),
  ];
  if (allowedFeatures) conditions.push(inArray(submissions.type, allowedFeatures));

  const rows = await db
    .select({
      type: submissions.type,
      createdAt: submissions.createdAt,
    })
    .from(submissions)
    .where(and(...conditions));

  const byType: Record<SubmissionType, number> = {
    testimonial_video: 0,
    linkedin_post: 0,
    referral: 0,
    campus_ambassador: 0,
  };

  for (const row of rows) {
    byType[row.type as SubmissionType]++;
  }

  return {
    start: range.start.toISOString(),
    end: range.end.toISOString(),
    label: range.label,
    total: rows.length,
    byType,
  };
}

adminRoute.get('/reports/submissions', async (c) => {
  const allowedFeatures = allowedAdminFeatures(c);
  const periodQuery = c.req.query('period');
  const period: SubmissionReportPeriod =
    periodQuery === 'day' || periodQuery === 'month' || periodQuery === 'year'
      ? periodQuery
      : 'month';
  const compareQuery = c.req.query('compare');
  const comparePeriod: SubmissionReportPeriod | null =
    compareQuery === 'day' || compareQuery === 'month' || compareQuery === 'year'
      ? compareQuery
      : null;

  const currentRange = reportRange(period, c.req.query('date'));
  if (!currentRange) {
    return c.json({ error: 'Invalid report date' }, 400);
  }

  const compareRange = comparePeriod
    ? reportRange(comparePeriod, c.req.query('compareDate'))
    : null;
  if (comparePeriod && !compareRange) {
    return c.json({ error: 'Invalid comparison date' }, 400);
  }
  const [current, previous] = await Promise.all([
    reportCounts(currentRange, allowedFeatures),
    compareRange ? reportCounts(compareRange, allowedFeatures) : Promise.resolve(null),
  ]);

  const report: SubmissionReportResponse = {
    period,
    current,
    previous,
  };

  return c.json(report);
});

// --- List submissions ---
adminRoute.get('/submissions', async (c) => {
  const type = c.req.query('type');
  const approvalStatus = c.req.query('approvalStatus');
  const referralStatus = c.req.query('referralStatus');
  const q = c.req.query('q')?.trim();
  const limit = Math.min(Math.max(Number(c.req.query('limit') || 100), 1), 500);
  const offset = Math.max(Number(c.req.query('offset') || 0), 0);

  const conditions: SQL[] = [];
  const allowedFeatures = allowedAdminFeatures(c);
  if (type && isSubmissionType(type)) {
    if (allowedFeatures && !allowedFeatures.includes(type)) {
      return c.json({ error: 'You do not have access to this submission type' }, 403);
    }
    conditions.push(eq(submissions.type, type));
  } else if (allowedFeatures) {
    conditions.push(inArray(submissions.type, allowedFeatures));
  }
  if (approvalStatus && isApprovalStatus(approvalStatus))
    conditions.push(eq(submissions.approvalStatus, approvalStatus));
  if (referralStatus && isReferralStatus(referralStatus))
    conditions.push(eq(submissions.referralStatus, referralStatus));

  // Simple text search across a few fields
  if (q) {
    const like = `%${q.toLowerCase()}%`;
    conditions.push(
      sql`(lower(${submissions.studentName}) like ${like}
        or lower(${submissions.studentEmail}) like ${like}
        or lower(coalesce(${submissions.university}, '')) like ${like}
        or lower(coalesce(${submissions.referredName}, '')) like ${like}
        or lower(coalesce(${submissions.referredEmail}, '')) like ${like})`,
    );
  }

  conditions.push(isNull(submissions.deletedAt));
  const where = and(...conditions);

  const rows = await db
    .select()
    .from(submissions)
    .where(where)
    .orderBy(desc(submissions.createdAt))
    .limit(limit)
    .offset(offset);

  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(submissions)
    .where(where);

  return c.json({ items: rows, total: count, limit, offset });
});

// --- Get single submission with consent ---
adminRoute.get('/submissions/:id', async (c) => {
  const id = c.req.param('id');
  const rows = await db
    .select()
    .from(submissions)
    .leftJoin(consentRecords, eq(consentRecords.submissionId, submissions.id))
    .where(and(eq(submissions.id, id), isNull(submissions.deletedAt)))
    .limit(1);

  if (rows.length === 0) return c.json({ error: 'Not found' }, 404);

  const row = rows[0];
  if (!featureAllowed(c, row.submissions.type as AdminFeature)) {
    return c.json({ error: 'You do not have access to this submission type' }, 403);
  }
  return c.json({
    ...row.submissions,
    consent: row.consent_records,
  });
});

// --- Update submission (approval / referral status / notes) ---
adminRoute.patch(
  '/submissions/:id',
  requireAdminRole('super_admin', 'reviewer'),
  zValidator('json', updateSubmissionSchema, (result, c) => {
    if (!result.success) {
      return c.json({ error: 'Validation failed', details: result.error.flatten() }, 400);
    }
  }),
  async (c) => {
    const id = c.req.param('id');
    const data = c.req.valid('json');

    const existingRows = await db
      .select()
      .from(submissions)
      .where(and(eq(submissions.id, id), isNull(submissions.deletedAt)))
      .limit(1);
    const existing = existingRows[0];
    if (!existing) return c.json({ error: 'Not found' }, 404);
    if (!featureAllowed(c, existing.type as AdminFeature)) {
      return c.json({ error: 'You do not have access to this submission type' }, 403);
    }

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (data.approvalStatus !== undefined) updates.approvalStatus = data.approvalStatus;
    if (data.referralStatus !== undefined) updates.referralStatus = data.referralStatus;
    if (data.adminNotes !== undefined) updates.adminNotes = data.adminNotes;

    const nextStatus = data.approvalStatus as ApprovalStatus | undefined;
    const shouldEmail =
      nextStatus === 'approved' || nextStatus === 'rejected'
        ? nextStatus !== existing.approvalStatus
        : false;

    let emailSent: boolean | null = null;
    let emailMessage: string | null = null;
    if (shouldEmail && (nextStatus === 'approved' || nextStatus === 'rejected')) {
      try {
        emailSent = await sendSubmissionDecisionEmail({
          to: existing.studentEmail,
          name: existing.studentName,
          submissionType: existing.type as SubmissionType,
          status: nextStatus,
          submittedAt: new Date(existing.createdAt),
          adminMessage: data.decisionMessage ?? null,
          dashboardUrl: `${webAppUrl()}/candidate`,
        });
        updates.decisionEmailStatus = emailSent ? 'sent' : 'failed';
        updates.decisionEmailSentAt = emailSent ? new Date() : null;
        emailMessage = emailSent
          ? `Decision email sent to ${existing.studentEmail}.`
          : `Decision saved, but the email could not be delivered. Configure SMTP_* or RESEND_API_KEY + EMAIL_FROM, then use Resend email.`;
      } catch (err: any) {
        emailSent = false;
        updates.decisionEmailStatus = 'failed';
        updates.decisionEmailSentAt = null;
        emailMessage = err?.message || 'Decision saved, but the email could not be sent.';
      }
    }

    const [updated] = await db
      .update(submissions)
      .set(updates)
      .where(eq(submissions.id, id))
      .returning();

    return c.json({ ...updated, emailSent, emailMessage });
  },
);

// --- Resend the accept/reject email after a decision ---
adminRoute.post(
  '/submissions/:id/resend-decision-email',
  requireAdminRole('super_admin', 'reviewer'),
  zValidator('json', resendDecisionEmailSchema, (result, c) => {
    if (!result.success) {
      return c.json({ error: 'Validation failed', details: result.error.flatten() }, 400);
    }
  }),
  async (c) => {
    const id = c.req.param('id');
    const data = c.req.valid('json');
    const rows = await db
      .select()
      .from(submissions)
      .where(and(eq(submissions.id, id), isNull(submissions.deletedAt)))
      .limit(1);
    const submission = rows[0];
    if (!submission) return c.json({ error: 'Not found' }, 404);
    if (submission.approvalStatus !== 'approved' && submission.approvalStatus !== 'rejected') {
      return c.json({ error: 'Approve or reject this submission before sending a decision email' }, 400);
    }

    let emailSent = false;
    let emailMessage: string;
    try {
      emailSent = await sendSubmissionDecisionEmail({
        to: submission.studentEmail,
        name: submission.studentName,
        submissionType: submission.type as SubmissionType,
        status: submission.approvalStatus,
        submittedAt: new Date(submission.createdAt),
        adminMessage: data.decisionMessage ?? null,
        dashboardUrl: `${webAppUrl()}/candidate`,
      });
      emailMessage = emailSent
        ? `Decision email resent to ${submission.studentEmail}.`
        : 'Email delivery is not configured. Configure SMTP_* or RESEND_API_KEY + EMAIL_FROM and try again.';
    } catch (err: any) {
      emailMessage = err?.message || 'Could not resend the decision email.';
    }

    const [updated] = await db
      .update(submissions)
      .set({
        decisionEmailStatus: emailSent ? 'sent' : 'failed',
        decisionEmailSentAt: emailSent ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(eq(submissions.id, id))
      .returning();

    return c.json({ ...updated, emailSent, emailMessage });
  },
);

// --- CSV export for Zoho CRM (referrals) ---
function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return '';
  let s = String(value);
  // Guard against spreadsheet formula injection when opened in Excel/Sheets.
  if (/^[=+@]/.test(s) || /^-\D/.test(s)) {
    s = "'" + s;
  }
  if (/[",\n\r]/.test(s)) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

function splitName(full: string): { first: string; last: string } {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { first: '', last: '' };
  if (parts.length === 1) return { first: parts[0], last: parts[0] };
  return { first: parts.slice(0, -1).join(' '), last: parts[parts.length - 1] };
}

adminRoute.get('/export/referrals.csv', async (c) => {
  const approvalStatus = c.req.query('approvalStatus');
  const referralStatus = c.req.query('referralStatus');

  const conditions: SQL[] = [eq(submissions.type, 'referral'), isNull(submissions.deletedAt)];
  if (approvalStatus && isApprovalStatus(approvalStatus))
    conditions.push(eq(submissions.approvalStatus, approvalStatus));
  if (referralStatus && isReferralStatus(referralStatus))
    conditions.push(eq(submissions.referralStatus, referralStatus));

  const rows = await db
    .select()
    .from(submissions)
    .leftJoin(consentRecords, eq(consentRecords.submissionId, submissions.id))
    .where(and(...conditions))
    .orderBy(desc(submissions.createdAt));

  // Zoho-friendly headers. "Last Name" is mandatory in Zoho.
  const headers = [
    'Last Name',
    'First Name',
    'Email',
    'Phone',
    'Company/University',
    'Description',
    'Lead Source',
    'Referral Status',
    'Referred By Name',
    'Referred By Email',
    'Referred Program',
    'Submission Date',
    'Consent Given',
    'Consent Timestamp',
    'Approval Status',
    'Submission ID',
  ];

  const lines: string[] = [headers.join(',')];

  for (const row of rows) {
    const s = row.submissions;
    const consent = row.consent_records;
    const name = splitName(s.referredName || '');
    const descriptionParts = [
      s.referralNotes ? `Referral notes: ${s.referralNotes}` : null,
      s.university ? `Referred by university: ${s.university}` : null,
      s.program ? `Referred by program: ${s.program}` : null,
    ].filter(Boolean);

    const record = [
      name.last || s.referredName || 'Unknown',
      name.first,
      s.referredEmail || '',
      s.referredPhone || '',
      s.referredUniversity || '',
      descriptionParts.join(' | '),
      'ZenV Pilot Referral',
      s.referralStatus || 'new',
      s.studentName,
      s.studentEmail,
      s.program || '',
      new Date(s.createdAt).toISOString(),
      consent?.consentGiven ? 'Yes' : 'No',
      consent?.consentTimestamp ? new Date(consent.consentTimestamp).toISOString() : '',
      s.approvalStatus,
      s.id,
    ];

    lines.push(record.map(csvEscape).join(','));
  }

  const csv = '\uFEFF' + lines.join('\r\n'); // BOM for Excel/Zoho friendliness
  const filename = `zenv-referrals-${new Date().toISOString().slice(0, 10)}.csv`;

  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  });
});

// --- CSV export for referral invites (Referral verification queue -> Zoho CRM Leads) ---
type ReferralInviteExportScope = 'all' | 'verified' | 'signed_up' | 'pending';

const REFERRAL_INVITE_EXPORT_SCOPES: ReferralInviteExportScope[] = [
  'all',
  'verified',
  'signed_up',
  'pending',
];

adminRoute.get('/export/referral-invites.csv', async (c) => {
  if (!featureAllowed(c, 'referral')) {
    return c.json({ error: 'You do not have access to referrals' }, 403);
  }

  const rawScope = c.req.query('scope') || 'all';
  const scope: ReferralInviteExportScope = (
    REFERRAL_INVITE_EXPORT_SCOPES as string[]
  ).includes(rawScope)
    ? (rawScope as ReferralInviteExportScope)
    : 'all';

  const conditions: SQL[] = [];
  if (scope === 'verified') {
    conditions.push(isNotNull(referralInvites.adminVerifiedAt));
  } else if (scope === 'signed_up') {
    conditions.push(isNotNull(referralInvites.usedByUserId), isNull(referralInvites.adminVerifiedAt));
  } else if (scope === 'pending') {
    conditions.push(isNull(referralInvites.usedByUserId));
  }

  const invites = await db
    .select()
    .from(referralInvites)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(referralInvites.createdAt))
    .limit(10000);

  const candidateIds = Array.from(
    new Set(invites.map((row) => row.usedByUserId).filter((id): id is string => !!id)),
  );
  const candidateUsers = candidateIds.length
    ? await db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          phone: users.phone,
          university: users.university,
          program: users.program,
          location: users.location,
          linkedinUrl: users.linkedinUrl,
          emailVerifiedAt: users.emailVerifiedAt,
          adminApprovedAt: users.adminApprovedAt,
        })
        .from(users)
        .where(inArray(users.id, candidateIds))
    : [];
  const candidateById = new Map(candidateUsers.map((user) => [user.id, user]));
  const now = new Date();

  // Standard Zoho CRM Leads headers come first so Zoho auto-maps them on import.
  const headers = [
    'Last Name',
    'First Name',
    'Email',
    'Phone',
    'Company',
    'Lead Source',
    'Description',
    'ZenV Referral ID',
    'ZenV Referral Status',
    'ZenV Referred By Name',
    'ZenV Referred By Email',
    'ZenV Program',
    'ZenV Location',
    'ZenV LinkedIn',
    'ZenV Invite Created At',
    'ZenV Signup Date',
    'ZenV Verified Date',
    'ZenV Candidate Approved',
    'ZenV Consent Timestamp',
  ];

  const lines: string[] = [headers.join(',')];

  for (const invite of invites) {
    const candidate = invite.usedByUserId ? candidateById.get(invite.usedByUserId) : undefined;
    const email = candidate?.email || invite.referredTo || '';
    const fallbackName = email ? email.split('@')[0].replace(/[._-]+/g, ' ') : '';
    const fullName = (candidate?.name || invite.referredName || fallbackName || '').trim();
    const name = splitName(fullName || 'Referral');

    let statusLabel = 'Invited - not signed up';
    if (invite.adminVerifiedAt) {
      statusLabel = 'Verified';
    } else if (invite.usedByUserId) {
      statusLabel = 'Signed up - pending verification';
    } else if (new Date(invite.expiresAt).getTime() < now.getTime()) {
      statusLabel = 'Invite expired - not signed up';
    }

    const descriptionParts = [
      `Referred by ${invite.referredBy} (${invite.referredByEmail})`,
      `Referral ID: ${invite.code}`,
      `Status: ${statusLabel}`,
      invite.referralNotes ? `Referral notes: ${invite.referralNotes}` : null,
    ].filter(Boolean);

    const record = [
      name.last || 'Unknown',
      name.first,
      email,
      candidate?.phone || '',
      candidate?.university || '',
      'External Referral',
      descriptionParts.join(' | '),
      invite.code,
      statusLabel,
      invite.referredBy,
      invite.referredByEmail,
      candidate?.program || '',
      candidate?.location || '',
      candidate?.linkedinUrl || '',
      new Date(invite.createdAt).toISOString(),
      invite.usedAt ? new Date(invite.usedAt).toISOString() : '',
      invite.adminVerifiedAt ? new Date(invite.adminVerifiedAt).toISOString() : '',
      candidate ? (candidate.adminApprovedAt ? 'Yes' : 'No') : '',
      invite.consentTimestamp ? new Date(invite.consentTimestamp).toISOString() : '',
    ];

    lines.push(record.map(csvEscape).join(','));
  }

  const csv = '\uFEFF' + lines.join('\r\n');
  const filename = `zenv-referral-invites-${scope}-${now.toISOString().slice(0, 10)}.csv`;

  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'X-Export-Count': String(invites.length),
    },
  });
});

// --- CSV export for all submissions (generic) ---
adminRoute.get('/export/submissions.csv', async (c) => {
  const rows = await db
    .select()
    .from(submissions)
    .leftJoin(consentRecords, eq(consentRecords.submissionId, submissions.id))
    .where(isNull(submissions.deletedAt))
    .orderBy(desc(submissions.createdAt));

  const headers = [
    'Submission ID',
    'Type',
    'Approval Status',
    'Referral Status',
    'Student Name',
    'Student Email',
    'Student Phone',
    'University',
    'Program',
    'Video Method',
    'Video URL',
    'Uploaded Video URL',
    'Company Name',
    'Internship Experience',
    'What Learned',
    'LinkedIn Post URL',
    'Referred Name',
    'Referred Email',
    'Referred Phone',
    'Ambassador Passing Year',
    'Ambassador Expertise',
    'Ambassador Motivation',
    'Ambassador Help Zenv',
    'Consent Given',
    'Consent Version',
    'Consent Timestamp',
    'Consent Image URL',
    'Consent Takedown Agreed',
    'Created At',
    'Admin Notes',
    'Decision Email Status',
    'Decision Email Sent At',
  ];

  const lines: string[] = [headers.join(',')];
  for (const row of rows) {
    const s = row.submissions;
    const consent = row.consent_records;
    lines.push(
      [
        s.id,
        s.type,
        s.approvalStatus,
        s.referralStatus || '',
        s.studentName,
        s.studentEmail,
        s.studentPhone || '',
        s.university || '',
        s.program || '',
        s.videoMethod,
        s.videoUrl || '',
        s.uploadedVideoUrl || '',
        s.companyName || '',
        s.internshipExperience || '',
        s.learnedFromInternship || '',
        s.linkedInPostUrl || '',
        s.referredName || '',
        s.referredEmail || '',
        s.referredPhone || '',
        s.ambassadorPassingYear || '',
        s.ambassadorExpertise || '',
        s.ambassadorMotivation || '',
        s.ambassadorHelpZenv || '',
        consent?.consentGiven ? 'Yes' : 'No',
        consent?.consentTextVersion || '',
        consent?.consentTimestamp ? new Date(consent.consentTimestamp).toISOString() : '',
        consent?.consentImageUrl || '',
        consent?.consentTakedownAgreed ? 'Yes' : 'No',
        new Date(s.createdAt).toISOString(),
        s.adminNotes || '',
        s.decisionEmailStatus || '',
        s.decisionEmailSentAt ? new Date(s.decisionEmailSentAt).toISOString() : '',
      ]
        .map(csvEscape)
        .join(','),
    );
  }

  const csv = '\uFEFF' + lines.join('\r\n');
  const filename = `zenv-submissions-${new Date().toISOString().slice(0, 10)}.csv`;
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  });
});
