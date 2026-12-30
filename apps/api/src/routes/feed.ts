import { Hono } from 'hono';
import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import type { FeedPostItem, FeedResponse } from '@zenv/shared';
import { CACHE_TTL_MS, cached, cachedJson } from '../cache';
import { db } from '../db/index.js';
import { contentReports, submissions } from '../db/schema';
import { requireAuth } from '../middleware';

export const feedRoute = new Hono();

feedRoute.use('*', requireAuth);

type FeedPostRow = {
  id: string;
  type: string;
  studentName: string;
  testimonialText: string | null;
  videoUrl: string | null;
  uploadedVideoUrl: string | null;
  linkedInPostUrl: string | null;
  companyName: string | null;
  university: string | null;
  program: string | null;
  userId: string | null;
  createdAt: Date;
};

function approvedPosts(): Promise<FeedPostRow[]> {
  return cached('feed:approved-posts', CACHE_TTL_MS.medium, () =>
    db
      .select({
        id: submissions.id,
        type: submissions.type,
        studentName: submissions.studentName,
        testimonialText: submissions.testimonialText,
        videoUrl: submissions.videoUrl,
        uploadedVideoUrl: submissions.uploadedVideoUrl,
        linkedInPostUrl: submissions.linkedInPostUrl,
        companyName: submissions.companyName,
        university: submissions.university,
        program: submissions.program,
        userId: submissions.userId,
        createdAt: submissions.createdAt,
      })
      .from(submissions)
      .where(
        and(
          eq(submissions.approvalStatus, 'approved'),
          inArray(submissions.type, ['testimonial_video', 'linkedin_post']),
          isNull(submissions.deletedAt),
        ),
      )
      .orderBy(desc(submissions.createdAt))
      .limit(200),
  );
}

/** Approved testimonial videos and LinkedIn posts visible to signed-in members. */
feedRoute.get('/', async (c) => {
  const viewer = c.get('user');
  const [rows, reportedIds] = await Promise.all([
    approvedPosts(),
    cached(`feed:reported:${viewer.userId}`, CACHE_TTL_MS.medium, async () => {
      const reportedRows = await db
        .select({ targetId: contentReports.targetId })
        .from(contentReports)
        .where(
          and(
            eq(contentReports.reporterUserId, viewer.userId),
            eq(contentReports.targetType, 'post'),
          ),
        );
      return new Set(reportedRows.map((r) => r.targetId));
    }),
  ]);

  const items: FeedPostItem[] = rows.map((row) => ({
    id: row.id,
    type: row.type === 'linkedin_post' ? 'linkedin_post' : 'testimonial_video',
    studentName: row.studentName,
    testimonialText: row.testimonialText,
    videoUrl: row.videoUrl,
    uploadedVideoUrl: row.uploadedVideoUrl,
    linkedInPostUrl: row.linkedInPostUrl,
    companyName: row.companyName,
    university: row.university,
    program: row.program,
    authorUserId: row.userId,
    createdAt: row.createdAt.toISOString(),
    reportedByMe: reportedIds.has(row.id),
  }));

  c.header('Cache-Control', 'private, no-store');
  const response: FeedResponse = { items, total: items.length };
  return c.json(response);
});
