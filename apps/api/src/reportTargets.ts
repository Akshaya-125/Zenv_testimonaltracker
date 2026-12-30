import { and, eq, inArray, isNull } from 'drizzle-orm';
import { SUBMISSION_TYPE_LABELS, type ReportTargetSnapshot, type ReportTargetType } from '@zenv/shared';
import { db } from './db/index.js';
import { profileReviews, submissions, users } from './db/schema';

export const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function iso(value: Date | string | null): string | null {
  return value ? (value instanceof Date ? value.toISOString() : new Date(value).toISOString()) : null;
}

/** Best-effort snapshot of a report target, even when it has been soft-deleted. */
export async function loadTargetSnapshot(
  targetType: ReportTargetType,
  targetId: string,
): Promise<ReportTargetSnapshot | null> {
  if (!UUID_RE.test(targetId)) return null;

  if (targetType === 'post') {
    const [row] = await db
      .select({
        id: submissions.id,
        studentName: submissions.studentName,
        studentEmail: submissions.studentEmail,
        type: submissions.type,
        testimonialText: submissions.testimonialText,
        videoUrl: submissions.videoUrl,
        uploadedVideoUrl: submissions.uploadedVideoUrl,
        linkedInPostUrl: submissions.linkedInPostUrl,
        approvalStatus: submissions.approvalStatus,
        deletedAt: submissions.deletedAt,
        takedownValidReportAt: submissions.takedownValidReportAt,
        userId: submissions.userId,
        authorName: users.name,
        authorEmail: users.email,
        authorAccountScore: users.accountScore,
      })
      .from(submissions)
      .leftJoin(users, eq(submissions.userId, users.id))
      .where(eq(submissions.id, targetId))
      .limit(1);
    if (!row) return null;
    return {
      id: row.id,
      label: `${row.studentName} · ${SUBMISSION_TYPE_LABELS[row.type]}`,
      text: row.testimonialText,
      url: row.linkedInPostUrl || row.videoUrl || row.uploadedVideoUrl || null,
      authorName: row.authorName ?? row.studentName,
      authorEmail: row.authorEmail ?? row.studentEmail,
      authorUserId: row.userId,
      authorAccountScore: row.authorAccountScore ?? null,
      takenDown: !!row.deletedAt,
      takedownValidReportAt: iso(row.takedownValidReportAt),
    };
  }

  if (targetType === 'comment') {
    const [row] = await db
      .select({
        id: profileReviews.id,
        comment: profileReviews.comment,
        deletedAt: profileReviews.deletedAt,
        takedownValidReportAt: profileReviews.takedownValidReportAt,
        reviewerUserId: profileReviews.reviewerUserId,
        reviewerName: users.name,
        reviewerEmail: users.email,
        reviewerAccountScore: users.accountScore,
        profileUserId: profileReviews.profileUserId,
      })
      .from(profileReviews)
      .innerJoin(users, eq(profileReviews.reviewerUserId, users.id))
      .where(eq(profileReviews.id, targetId))
      .limit(1);
    if (!row) return null;
    const [profileOwner] = await db
      .select({ name: users.name })
      .from(users)
      .where(eq(users.id, row.profileUserId))
      .limit(1);
    return {
      id: row.id,
      label: `Comment by ${row.reviewerName} on ${profileOwner?.name ?? 'a profile'}'s profile`,
      text: row.comment,
      url: null,
      authorName: row.reviewerName,
      authorEmail: row.reviewerEmail,
      authorUserId: row.reviewerUserId,
      authorAccountScore: row.reviewerAccountScore,
      takenDown: !!row.deletedAt,
      takedownValidReportAt: iso(row.takedownValidReportAt),
    };
  }

  const [row] = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      accountScore: users.accountScore,
      deletedAt: users.deletedAt,
      takedownValidReportAt: users.takedownValidReportAt,
    })
    .from(users)
    .where(eq(users.id, targetId))
    .limit(1);
  if (!row) return null;
  return {
    id: row.id,
    label: `Profile: ${row.name}`,
    text: null,
    url: null,
    authorName: row.name,
    authorEmail: row.email,
    authorUserId: row.id,
    authorAccountScore: row.accountScore,
    takenDown: !!row.deletedAt,
    takedownValidReportAt: iso(row.takedownValidReportAt),
  };
}

/**
 * Returns whether a target is active and reportable.
 * Posts must be approved feed posts (testimonial videos / LinkedIn posts) and not taken down.
 */
export async function isTargetActive(
  targetType: ReportTargetType,
  targetId: string,
): Promise<boolean> {
  if (!UUID_RE.test(targetId)) return false;

  if (targetType === 'post') {
    const [row] = await db
      .select({ id: submissions.id })
      .from(submissions)
      .where(
        and(
          eq(submissions.id, targetId),
          eq(submissions.approvalStatus, 'approved'),
          inArray(submissions.type, ['testimonial_video', 'linkedin_post']),
          isNull(submissions.deletedAt),
        ),
      )
      .limit(1);
    return !!row;
  }

  if (targetType === 'comment') {
    const [row] = await db
      .select({
        id: profileReviews.id,
        profileDeletedAt: users.deletedAt,
      })
      .from(profileReviews)
      .innerJoin(users, eq(profileReviews.profileUserId, users.id))
      .where(and(eq(profileReviews.id, targetId), isNull(profileReviews.deletedAt)))
      .limit(1);
    return !!row && !row.profileDeletedAt;
  }

  const [row] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.id, targetId), isNull(users.deletedAt)))
    .limit(1);
  return !!row;
}
