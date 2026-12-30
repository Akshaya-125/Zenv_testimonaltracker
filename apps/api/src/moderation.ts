import { and, lte, isNotNull } from 'drizzle-orm';
import { REPORT_TAKEDOWN_PURGE_DAYS } from '@zenv/shared';
import { invalidateCache } from './cache';
import { db } from './db/index.js';
import { profileReviews, submissions, users } from './db/schema';

let sweepInFlight: Promise<{ submissions: number; comments: number; profiles: number }> | null = null;

export function takedownPurgeCutoff(now = new Date()): Date {
  return new Date(now.getTime() - REPORT_TAKEDOWN_PURGE_DAYS * 24 * 60 * 60 * 1000);
}

/**
 * Hard-deletes soft-deleted posts, comments and profiles once the valid report
 * that justified the takedown is older than 30 days.
 *
 * Safe to call repeatedly (on startup, on an interval, or when an admin opens
 * the moderation console). Concurrent calls share the same in-flight sweep.
 */
export function sweepExpiredTakedowns(now = new Date()) {
  if (sweepInFlight) return sweepInFlight;

  sweepInFlight = (async () => {
    const cutoff = takedownPurgeCutoff(now);
    const deleted = await db.transaction(async (tx) => {
      const removedPosts = await tx
        .delete(submissions)
        .where(
          and(
            isNotNull(submissions.deletedAt),
            lte(submissions.takedownValidReportAt, cutoff),
          ),
        )
        .returning({ id: submissions.id });

      const removedComments = await tx
        .delete(profileReviews)
        .where(
          and(
            isNotNull(profileReviews.deletedAt),
            lte(profileReviews.takedownValidReportAt, cutoff),
          ),
        )
        .returning({ id: profileReviews.id });

      const removedProfiles = await tx
        .delete(users)
        .where(
          and(
            isNotNull(users.deletedAt),
            lte(users.takedownValidReportAt, cutoff),
          ),
        )
        .returning({ id: users.id });

      return {
        submissions: removedPosts.length,
        comments: removedComments.length,
        profiles: removedProfiles.length,
      };
    });

    if (deleted.submissions || deleted.comments || deleted.profiles) {
      invalidateCache();
      console.log('[moderation] Purged expired takedowns:', deleted);
    }
    return deleted;
  })()
    .catch((err) => {
      console.error('[moderation] Failed to purge expired takedowns:', err);
      return { submissions: 0, comments: 0, profiles: 0 };
    })
    .finally(() => {
      sweepInFlight = null;
    });

  return sweepInFlight;
}
