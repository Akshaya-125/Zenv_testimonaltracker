import { and, asc, eq, gte, sql } from 'drizzle-orm';
import {
  REPORT_SCORE_WINDOW_DAYS,
  REPORT_SPAM_PENALTY_THRESHOLD,
  REPORT_VALID_REWARD_STEP,
  type ScoreEventReason,
} from '@zenv/shared';
import { accountScoreEvents, contentReports, users } from './db/schema';
import type { Db } from './db/index.js';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

export interface ScoreChangeResult {
  delta: number;
  reason: ScoreEventReason;
  scoreAfter: number;
}

export function scoreWindowStart(now = new Date()): Date {
  return new Date(now.getTime() - REPORT_SCORE_WINDOW_DAYS * 24 * 60 * 60 * 1000);
}

/**
 * Reverses any score events previously granted for this report.
 * Called when an admin changes a report from `valid` to `invalid`.
 */
async function reverseReportScore(tx: Tx, reportId: string): Promise<void> {
  const events = await tx
    .select()
    .from(accountScoreEvents)
    .where(eq(accountScoreEvents.reportId, reportId));

  for (const event of events) {
    const [updated] = await tx
      .update(users)
      .set({
        accountScore: sql`greatest(0, ${users.accountScore} - ${event.delta})`,
        updatedAt: new Date(),
      })
      .where(eq(users.id, event.userId))
      .returning({ accountScore: users.accountScore });

    // Keep the audit trail consistent with the reverted score.
    await tx
      .update(accountScoreEvents)
      .set({ scoreAfter: updated?.accountScore ?? 0 })
      .where(eq(accountScoreEvents.id, event.id));
  }
}

/**
 * Computes and applies the reporter's account score change for a newly verified
 * valid report.
 *
 * - If the reporter's first 5 valid verified reports in the rolling 30-day window
 *   were all spam reports, the 6th and every subsequent valid report in that window
 *   deducts -1 (auto-applied once an admin verifies the reports).
 * - Otherwise, each valid report in the rolling 30-day window earns +1 for
 *   reports 1-5, +2 for reports 6-10, +3 for reports 11-15, and so on
 *   (reward increases by +1 after every 5 valid reports). Tiers reset after 30 days.
 */
async function applyValidReportScore(
  tx: Tx,
  reportId: string,
  reporterUserId: string,
  now: Date,
): Promise<ScoreChangeResult | null> {
  const windowStart = scoreWindowStart(now);
  const recentReports = await tx
    .select({
      id: contentReports.id,
      reason: contentReports.reason,
      verifiedAt: contentReports.verifiedAt,
    })
    .from(contentReports)
    .where(
      and(
        eq(contentReports.reporterUserId, reporterUserId),
        eq(contentReports.status, 'valid'),
        gte(contentReports.verifiedAt, windowStart),
      ),
    )
    .orderBy(asc(contentReports.verifiedAt), asc(contentReports.id));

  const count = recentReports.length;
  let delta = 0;
  let reason: ScoreEventReason | null = null;

  const firstFiveAllSpam =
    count >= REPORT_SPAM_PENALTY_THRESHOLD &&
    recentReports.slice(0, REPORT_SPAM_PENALTY_THRESHOLD).every((r) => r.reason === 'spam');

  if (firstFiveAllSpam && count > REPORT_SPAM_PENALTY_THRESHOLD) {
    delta = -1;
    reason = 'spam_report_penalty';
  } else {
    delta = Math.floor((count - 1) / REPORT_VALID_REWARD_STEP) + 1;
    reason = 'valid_report_reward';
  }

  if (!reason || delta === 0) return null;

  const [updated] = await tx
    .update(users)
    .set({
      accountScore: sql`greatest(0, ${users.accountScore} + ${delta})`,
      updatedAt: now,
    })
    .where(eq(users.id, reporterUserId))
    .returning({ accountScore: users.accountScore });

  const scoreAfter = updated?.accountScore ?? 0;
  await tx.insert(accountScoreEvents).values({
    userId: reporterUserId,
    delta,
    reason,
    reportId,
    scoreAfter,
    createdAt: now,
  });

  return { delta, reason, scoreAfter };
}

/**
 * Applies (or reverses) the score effects of changing a report's verdict.
 * Must be called inside the same transaction as the report update, after the
 * report's `status` and `verifiedAt` have been updated.
 */
export async function applyVerdictScore(
  tx: Tx,
  report: { id: string; reporterUserId: string; status: string },
  nextStatus: 'valid' | 'invalid',
  now: Date,
): Promise<ScoreChangeResult | null> {
  if (report.status === 'valid' && nextStatus !== 'valid') {
    await reverseReportScore(tx, report.id);
    return null;
  }
  if (report.status === nextStatus) return null;
  if (nextStatus !== 'valid') return null;
  return applyValidReportScore(tx, report.id, report.reporterUserId, now);
}
