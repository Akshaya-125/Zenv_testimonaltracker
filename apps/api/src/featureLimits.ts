import { and, count, eq, gte, lt } from 'drizzle-orm';
import { CACHE_TTL_MS, cached } from './cache';
import { db } from './db/index.js';
import { candidateFeatureLimits, referralInvites, submissions } from './db/schema';
import type {
  CandidateFeatureLimit,
  FeatureLimitPeriod,
  SubmissionType,
} from '@zenv/shared';

export class FeatureLimitError extends Error {
  constructor(
    public readonly feature: SubmissionType,
    public readonly usage: number,
    public readonly limitCount: number,
    public readonly period: FeatureLimitPeriod,
    public readonly periodCount: number,
  ) {
    super(`Your ${feature.replaceAll('_', ' ')} limit has been reached.`);
  }
}

export function featurePeriodWindow(
  period: FeatureLimitPeriod,
  periodCount: number,
  now = new Date(),
) {
  let start: Date;
  let end = now;
  if (period === 'day') {
    start = new Date(now.getTime() - periodCount * 24 * 60 * 60 * 1000);
  } else if (period === 'month') {
    start = new Date(now);
    start.setUTCMonth(start.getUTCMonth() - periodCount);
  } else if (period === 'year') {
    start = new Date(now);
    start.setUTCFullYear(start.getUTCFullYear() - periodCount);
  } else {
    throw new Error(`Unsupported feature limit period: ${period}`);
  }
  return { start, end };
}

async function usageForFeature(
  userId: string,
  feature: SubmissionType,
  start: Date,
  end: Date,
) {
  const table = feature === 'referral' ? referralInvites : submissions;
  const featureCondition =
    feature === 'referral'
      ? eq(referralInvites.referredByUserId, userId)
      : and(eq(submissions.userId, userId), eq(submissions.type, feature));

  const [row] = await db
    .select({ usage: count() })
    .from(table)
    .where(
      and(
        featureCondition,
        gte(table.createdAt, start),
        lt(table.createdAt, end),
      ),
    );
  return row?.usage ?? 0;
}

export function getCandidateFeatureLimits(userId: string) {
  return cached(`candidate:limits:${userId}`, CACHE_TTL_MS.short, async () => {
    const settings = await db.select().from(candidateFeatureLimits);
    const settingsByFeature = new Map(settings.map((setting) => [setting.feature, setting]));
    const now = new Date();
    const items: CandidateFeatureLimit[] = [];

    for (const feature of [
      'testimonial_video',
      'linkedin_post',
      'referral',
      'campus_ambassador',
    ] as const) {
      const setting = settingsByFeature.get(feature);
      const period = setting?.period ?? 'month';
      const periodCount = setting?.periodCount ?? 1;
      const limitCount = setting?.limitCount ?? null;
      const window = featurePeriodWindow(period, periodCount, now);
      const usage = await usageForFeature(userId, feature, window.start, window.end);
      items.push({
        feature,
        limitCount,
        period,
        periodCount,
        usage,
        periodStart: window.start.toISOString(),
        periodEnd: window.end.toISOString(),
        limitReached: limitCount !== null && usage >= limitCount,
      });
    }
    return items;
  });
}

export async function assertFeatureLimit(userId: string, feature: SubmissionType) {
  const [setting] = await db
    .select()
    .from(candidateFeatureLimits)
    .where(eq(candidateFeatureLimits.feature, feature))
    .limit(1);
  if (!setting?.limitCount) return;

  const window = featurePeriodWindow(setting.period, setting.periodCount);
  const usage = await usageForFeature(userId, feature, window.start, window.end);
  if (usage >= setting.limitCount) {
    throw new FeatureLimitError(
      feature,
      usage,
      setting.limitCount,
      setting.period,
      setting.periodCount,
    );
  }
}
