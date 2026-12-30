import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { and, desc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import {
  REPORT_TAKEDOWN_PURGE_DAYS,
  type AccountScoreEvent,
  type AdminContentReportsResponse,
  type AdminReportItem,
  type ReportRecord,
  type ReportTargetType,
} from '@zenv/shared';
import { db } from '../db/index.js';
import {
  accountScoreEvents,
  contentReports,
  profileReviews,
  submissions,
  users,
} from '../db/schema';
import { requireAdmin, requireAdminRole, requireAuth } from '../middleware';
import { verifyContentReportSchema } from '../validation';
import { loadTargetSnapshot } from '../reportTargets';
import { mapReportRecord, toIso } from '../reportHelpers';
import { applyVerdictScore } from '../scoring';
import { sweepExpiredTakedowns, takedownPurgeCutoff } from '../moderation';

export const adminContentReportsRoute = new Hono();

adminContentReportsRoute.use('*', requireAuth);
adminContentReportsRoute.use('*', requireAdmin);

type JoinedReportRow = {
  report: typeof contentReports.$inferSelect;
  reporterName: string;
  reporterEmail: string;
  reporterAccountScore: number;
};

async function loadJoinedReports(where?: SQL): Promise<JoinedReportRow[]> {
  return db
    .select({
      report: contentReports,
      reporterName: users.name,
      reporterEmail: users.email,
      reporterAccountScore: users.accountScore,
    })
    .from(contentReports)
    .innerJoin(users, eq(contentReports.reporterUserId, users.id))
    .where(where)
    .orderBy(desc(contentReports.createdAt));
}

function targetKey(targetType: ReportTargetType, targetId: string) {
  return `${targetType}:${targetId}`;
}

function mapScoreEvent(row: typeof accountScoreEvents.$inferSelect): AccountScoreEvent {
  return {
    id: row.id,
    userId: row.userId,
    delta: row.delta,
    reason: row.reason,
    reportId: row.reportId,
    scoreAfter: row.scoreAfter,
    createdAt: toIso(row.createdAt)!,
  };
}

async function buildAdminItems(rows: JoinedReportRow[]): Promise<AdminReportItem[]> {
  if (rows.length === 0) return [];

  const keys = [...new Set(rows.map((r) => targetKey(r.report.targetType, r.report.targetId)))];
  const reportIds = rows.map((r) => r.report.id);
  const uniqueTargets = [...new Map(
    rows.map((r) => [targetKey(r.report.targetType, r.report.targetId), {
      targetType: r.report.targetType,
      targetId: r.report.targetId,
    }]),
  ).values()];

  const targetConditions: SQL[] = [];
  for (const t of uniqueTargets) {
    targetConditions.push(
      and(eq(contentReports.targetType, t.targetType), eq(contentReports.targetId, t.targetId))!,
    );
  }

  const [relatedRows, eventRows, snapshots] = await Promise.all([
    targetConditions.length > 0
      ? loadJoinedReports(sql`(${sql.join(targetConditions, sql` or `)})`)
      : Promise.resolve([]),
    db
      .select()
      .from(accountScoreEvents)
      .where(inArray(accountScoreEvents.reportId, reportIds)),
    Promise.all(
      uniqueTargets.map((t) => loadTargetSnapshot(t.targetType, t.targetId)),
    ),
  ]);

  const snapshotMap = new Map<string, Awaited<ReturnType<typeof loadTargetSnapshot>>>();
  uniqueTargets.forEach((t, i) => snapshotMap.set(targetKey(t.targetType, t.targetId), snapshots[i]));

  const previousByTarget = new Map<string, ReportRecord[]>();
  for (const row of relatedRows) {
    const key = targetKey(row.report.targetType, row.report.targetId);
    const list = previousByTarget.get(key) ?? [];
    list.push(
      mapReportRecord(row.report, {
        name: row.reporterName,
        email: row.reporterEmail,
        accountScore: row.reporterAccountScore,
      }),
    );
    previousByTarget.set(key, list);
  }

  const eventsByReport = new Map<string, AccountScoreEvent[]>();
  for (const event of eventRows) {
    if (!event.reportId) continue;
    const list = eventsByReport.get(event.reportId) ?? [];
    list.push(mapScoreEvent(event));
    eventsByReport.set(event.reportId, list);
  }

  return rows.map((row) => {
    const key = targetKey(row.report.targetType, row.report.targetId);
    const target = snapshotMap.get(key) ?? null;
    const previousReports = (previousByTarget.get(key) ?? [])
      .filter((r) => r.id !== row.report.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return {
      ...mapReportRecord(row.report, {
        name: row.reporterName,
        email: row.reporterEmail,
        accountScore: row.reporterAccountScore,
      }),
      target,
      previousReports,
      scoreEvents: eventsByReport.get(row.report.id) ?? [],
      canTakedown: row.report.status === 'valid' && !target?.takenDown,
    };
  });
}

async function singleAdminItem(reportId: string): Promise<AdminReportItem | null> {
  const rows = await loadJoinedReports(eq(contentReports.id, reportId));
  if (rows.length === 0) return null;
  return (await buildAdminItems(rows))[0] ?? null;
}

adminContentReportsRoute.get('/', async (c) => {
  void sweepExpiredTakedowns();
  const status = c.req.query('status');
  const targetType = c.req.query('targetType');
  const reason = c.req.query('reason');
  const q = c.req.query('q')?.trim();
  const limit = Math.min(Math.max(Number(c.req.query('limit') || 50), 1), 200);
  const offset = Math.max(Number(c.req.query('offset') || 0), 0);

  const conditions: SQL[] = [];
  if (status === 'pending' || status === 'valid' || status === 'invalid') {
    conditions.push(eq(contentReports.status, status));
  }
  if (targetType === 'post' || targetType === 'comment' || targetType === 'profile') {
    conditions.push(eq(contentReports.targetType, targetType));
  }
  if (reason && ['spam', 'harassment', 'misleading', 'inappropriate', 'other'].includes(reason)) {
    conditions.push(eq(contentReports.reason, reason as any));
  }
  if (q) {
    const like = `%${q.toLowerCase()}%`;
    conditions.push(
      sql`(lower(${users.name}) like ${like} or lower(${users.email}) like ${like} or lower(coalesce(${contentReports.details}, '')) like ${like})`,
    );
  }

  const where = conditions.length > 0 ? and(...conditions) : undefined;
  const [rows, countRows] = await Promise.all([
    db
      .select({
        report: contentReports,
        reporterName: users.name,
        reporterEmail: users.email,
        reporterAccountScore: users.accountScore,
      })
      .from(contentReports)
      .innerJoin(users, eq(contentReports.reporterUserId, users.id))
      .where(where)
      .orderBy(desc(contentReports.createdAt))
      .limit(limit)
      .offset(offset),
    db
      .select({
        status: contentReports.status,
        count: sql<number>`count(*)::int`,
      })
      .from(contentReports)
      .groupBy(contentReports.status),
  ]);

  const counts = { pending: 0, valid: 0, invalid: 0, total: 0 };
  for (const row of countRows) {
    counts[row.status] = row.count;
    counts.total += row.count;
  }

  const items = await buildAdminItems(rows);
  const response: AdminContentReportsResponse = {
    items,
    total: countRows.reduce((sum, r) => sum + r.count, 0),
    limit,
    offset,
    counts,
  };
  return c.json(response);
});

adminContentReportsRoute.get('/:id', async (c) => {
  const item = await singleAdminItem(c.req.param('id') ?? '');
  if (!item) return c.json({ error: 'Report not found' }, 404);
  return c.json(item);
});

adminContentReportsRoute.patch(
  '/:id/verify',
  requireAdminRole('super_admin', 'reviewer'),
  zValidator('json', verifyContentReportSchema, (result, c) => {
    if (!result.success) {
      return c.json({ error: 'Validation failed', details: result.error.flatten() }, 400);
    }
  }),
  async (c) => {
    const id = c.req.param('id') ?? '';
    const { status, adminNotes } = c.req.valid('json');
    const admin = c.get('user');
    const adminId = admin.legacy ? null : admin.userId;
    const now = new Date();

    const existing = await db
      .select()
      .from(contentReports)
      .where(eq(contentReports.id, id))
      .limit(1);
    if (existing.length === 0) return c.json({ error: 'Report not found' }, 404);

    let scoreChange: Awaited<ReturnType<typeof applyVerdictScore>> = null;
    await db.transaction(async (tx) => {
      await tx
        .update(contentReports)
        .set({
          status,
          verifiedAt: now,
          verifiedByUserId: adminId,
          ...(adminNotes !== undefined ? { adminNotes } : {}),
        })
        .where(eq(contentReports.id, id));

      scoreChange = await applyVerdictScore(tx, existing[0], status, now);
    });

    const item = await singleAdminItem(id);
    return c.json({ ...item, scoreChange });
  },
);

adminContentReportsRoute.post(
  '/:id/takedown',
  requireAdminRole('super_admin', 'reviewer'),
  async (c) => {
    const id = c.req.param('id') ?? '';
    const admin = c.get('user');
    const adminId = admin.legacy ? null : admin.userId;
    const now = new Date();

    const [report] = await db
      .select()
      .from(contentReports)
      .where(eq(contentReports.id, id))
      .limit(1);
    if (!report) return c.json({ error: 'Report not found' }, 404);
    if (report.status !== 'valid') {
      return c.json({ error: 'Verify this report as valid before taking down the content' }, 400);
    }
    const snapshot = await loadTargetSnapshot(report.targetType, report.targetId);
    if (!snapshot) return c.json({ error: 'Target content not found' }, 404);
    if (snapshot.takenDown) {
      return c.json({ error: 'This content has already been taken down' }, 400);
    }

    // Use the earliest valid report for this target to decide the 30-day purge point.
    const [earliest] = await db
      .select({ verifiedAt: contentReports.verifiedAt })
      .from(contentReports)
      .where(
        and(
          eq(contentReports.targetType, report.targetType),
          eq(contentReports.targetId, report.targetId),
          eq(contentReports.status, 'valid'),
        ),
      )
      .orderBy(contentReports.verifiedAt)
      .limit(1);
    const validReportAt = earliest?.verifiedAt ?? report.verifiedAt ?? report.createdAt;
    const purged = new Date(validReportAt).getTime() <= takedownPurgeCutoff(now).getTime();

    await db.transaction(async (tx) => {
      if (report.targetType === 'post') {
        if (purged) {
          await tx.delete(submissions).where(eq(submissions.id, report.targetId));
        } else {
          await tx
            .update(submissions)
            .set({
              deletedAt: now,
              takedownValidReportAt: validReportAt,
              takedownByUserId: adminId,
              updatedAt: now,
            })
            .where(eq(submissions.id, report.targetId));
        }
      } else if (report.targetType === 'comment') {
        if (purged) {
          await tx.delete(profileReviews).where(eq(profileReviews.id, report.targetId));
        } else {
          await tx
            .update(profileReviews)
            .set({
              deletedAt: now,
              takedownValidReportAt: validReportAt,
              takedownByUserId: adminId,
              updatedAt: now,
            })
            .where(eq(profileReviews.id, report.targetId));
        }
      } else {
        if (purged) {
          await tx.delete(users).where(eq(users.id, report.targetId));
        } else {
          await tx
            .update(users)
            .set({
              deletedAt: now,
              takedownValidReportAt: validReportAt,
              takedownByUserId: adminId,
              updatedAt: now,
            })
            .where(eq(users.id, report.targetId));
        }
      }

      await tx
        .update(contentReports)
        .set({ takedownAt: now })
        .where(eq(contentReports.id, id));
    });

    return c.json({
      ok: true,
      purged,
      message: purged
        ? `The valid report is over ${REPORT_TAKEDOWN_PURGE_DAYS} days old; the ${report.targetType} was permanently deleted.`
        : `${report.targetType} taken down (soft deleted). It will be permanently deleted ${REPORT_TAKEDOWN_PURGE_DAYS} days after the valid report.`,
    });
  },
);

adminContentReportsRoute.post(
  '/purge-expired',
  requireAdminRole('super_admin'),
  async (c) => {
    const result = await sweepExpiredTakedowns();
    return c.json({ ok: true, purged: result });
  },
);
