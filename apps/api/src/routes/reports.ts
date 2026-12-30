import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { and, desc, eq } from 'drizzle-orm';
import {
  REPORT_COOLDOWN_DAYS,
  REPORT_TARGET_TYPE_LABELS,
  type MyReportsResponse,
  type ReportSubmitResponse,
  type ReportTargetType,
} from '@zenv/shared';
import { db } from '../db/index.js';
import { contentReports, users } from '../db/schema';
import { requireAuth } from '../middleware';
import { createReportSchema } from '../validation';
import { isTargetActive, loadTargetSnapshot } from '../reportTargets';
import { mapReportRecord } from '../reportHelpers';

export const reportsRoute = new Hono();

reportsRoute.use('*', requireAuth);

reportsRoute.post(
  '/',
  zValidator('json', createReportSchema, (result, c) => {
    if (!result.success) {
      return c.json(
        { error: 'Validation failed', details: result.error.flatten() },
        400,
      );
    }
  }),
  async (c) => {
    const viewer = c.get('user');
    const { targetType, targetId, reason, details } = c.req.valid('json');
    const label = REPORT_TARGET_TYPE_LABELS[targetType].toLowerCase();
    const now = new Date();

    // Only active content can be reported.
    const [snapshot, active] = await Promise.all([
      loadTargetSnapshot(targetType, targetId),
      isTargetActive(targetType, targetId),
    ]);
    if (!snapshot || !active) {
      return c.json({ error: `This ${label} is no longer active` }, 409);
    }
    if (snapshot.authorUserId === viewer.userId) {
      return c.json({ error: `You cannot report your own ${label}` }, 400);
    }

    // A user can report a given post/comment/profile only once. Repeated attempts
    // are silently ignored (no new report row is registered).
    const [duplicate] = await db
      .select({ id: contentReports.id })
      .from(contentReports)
      .where(
        and(
          eq(contentReports.reporterUserId, viewer.userId),
          eq(contentReports.targetType, targetType),
          eq(contentReports.targetId, targetId),
        ),
      )
      .limit(1);
    if (duplicate) {
      const response: ReportSubmitResponse = {
        registered: false,
        ignoredReason: 'duplicate',
        message: `You have already reported this ${label}.`,
      };
      return c.json(response, 200);
    }

    // Cooldown per target type (post: 7d, comment: 3d, profile: 30d).
    const [latest] = await db
      .select({ createdAt: contentReports.createdAt })
      .from(contentReports)
      .where(
        and(
          eq(contentReports.reporterUserId, viewer.userId),
          eq(contentReports.targetType, targetType),
        ),
      )
      .orderBy(desc(contentReports.createdAt))
      .limit(1);
    const cooldownMs = REPORT_COOLDOWN_DAYS[targetType] * 24 * 60 * 60 * 1000;
    if (latest && now.getTime() - new Date(latest.createdAt).getTime() < cooldownMs) {
      const until = new Date(new Date(latest.createdAt).getTime() + cooldownMs);
      const response: ReportSubmitResponse = {
        registered: false,
        ignoredReason: 'cooldown',
        retryAfter: until.toISOString(),
        message: `You can report another ${label} after ${until.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}.`,
      };
      return c.json(response, 200);
    }

    const inserted = await db
      .insert(contentReports)
      .values({
        reporterUserId: viewer.userId,
        targetType,
        targetId,
        reason,
        details: details ?? null,
      })
      .onConflictDoNothing()
      .returning();

    if (inserted.length === 0) {
      const response: ReportSubmitResponse = {
        registered: false,
        ignoredReason: 'duplicate',
        message: `You have already reported this ${label}.`,
      };
      return c.json(response, 200);
    }

    const [reporter] = await db
      .select({ name: users.name, email: users.email, accountScore: users.accountScore })
      .from(users)
      .where(eq(users.id, viewer.userId))
      .limit(1);

    const response: ReportSubmitResponse = {
      registered: true,
      report: mapReportRecord(inserted[0], reporter ?? {
        name: viewer.name,
        email: viewer.email,
        accountScore: 100,
      }),
      message: 'Report submitted. Our admins will review it.',
    };
    return c.json(response, 201);
  },
);

reportsRoute.get('/mine', async (c) => {
  const viewer = c.get('user');
  const rows = await db
    .select({ report: contentReports, name: users.name, email: users.email, accountScore: users.accountScore })
    .from(contentReports)
    .innerJoin(users, eq(contentReports.reporterUserId, users.id))
    .where(eq(contentReports.reporterUserId, viewer.userId))
    .orderBy(desc(contentReports.createdAt))
    .limit(200);

  const now = Date.now();
  const cooldowns = {} as MyReportsResponse['cooldowns'];
  for (const targetType of ['post', 'comment', 'profile'] as ReportTargetType[]) {
    const days = REPORT_COOLDOWN_DAYS[targetType];
    const latest = rows.find((r) => r.report.targetType === targetType);
    const untilMs = latest ? new Date(latest.report.createdAt).getTime() + days * 24 * 60 * 60 * 1000 : 0;
    cooldowns[targetType] = {
      days,
      until: untilMs > now ? new Date(untilMs).toISOString() : null,
    };
  }

  const response: MyReportsResponse = {
    items: rows.map((r) => mapReportRecord(r.report, r)),
    cooldowns,
  };
  return c.json(response);
});
