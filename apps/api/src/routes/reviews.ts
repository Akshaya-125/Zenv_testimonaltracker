import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type {
  ProfileLikeResponse,
  ProfileReview,
  ProfileReviewDirectoryItem,
  ProfileReviewDirectoryResponse,
} from '@zenv/shared';
import { CACHE_TTL_MS, cached } from '../cache';
import { db } from '../db/index.js';
import { profileLikes, profileReviews, submissions, users } from '../db/schema';
import { requireAuth } from '../middleware';
import {
  createProfileReviewSchema,
  profileReactionSchema,
  profileDirectoryQuerySchema,
} from '../validation';

export const reviewsRoute = new Hono();

reviewsRoute.use('*', requireAuth);

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

type ReviewJoinRow = {
  id: string;
  profileUserId: string;
  reviewerUserId: string;
  comment: string;
  createdAt: Date;
  updatedAt: Date;
  reviewerName: string;
  reviewerPhotoUrl: string | null;
};

function mapReview(row: ReviewJoinRow): ProfileReview {
  return {
    id: row.id,
    profileUserId: row.profileUserId,
    reviewerUserId: row.reviewerUserId,
    reviewerName: row.reviewerName,
    reviewerPhotoUrl: row.reviewerPhotoUrl,
    comment: row.comment,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}

async function reactionCountsFor(profileUserId: string) {
  const [row] = await db
    .select({
      likeCount: sql<number>`count(*) filter (where ${profileLikes.reaction} = 'like')::int`,
      dislikeCount: sql<number>`count(*) filter (where ${profileLikes.reaction} = 'dislike')::int`,
    })
    .from(profileLikes)
    .where(eq(profileLikes.profileUserId, profileUserId));
  const likeCount = row?.likeCount ?? 0;
  const dislikeCount = row?.dislikeCount ?? 0;
  return { likeCount, dislikeCount, reactionScore: likeCount - dislikeCount };
}

async function targetProfileExists(profileUserId: string): Promise<boolean> {
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.id, profileUserId), isNull(users.deletedAt)))
    .limit(1);
  return rows.length > 0;
}

/**
 * Directory of profiles with like counts and short reviews.
 * Review order: `asc` = 1 (oldest → latest), `desc` = -1 (latest → oldest).
 * Profiles are ordered by likes by default so the most liked/good profiles surface first.
 */
reviewsRoute.get(
  '/profiles',
  zValidator('query', profileDirectoryQuerySchema, (result, c) => {
    if (!result.success) {
      return c.json(
        { error: 'Invalid sort options', details: result.error.flatten() },
        400,
      );
    }
  }),
  async (c) => {
    const viewer = c.get('user');
    const { reviewOrder, profileSort, q, university, program, branch, location, role } =
      c.req.valid('query');

    // Shared datasets are cached; viewer-specific reactions and filtering are
    // applied per request so no user-specific data leaks across sessions.
    const [userRows, likeRows, reviewRows, ambassadorRows] = await cached(
      'directory:base',
      CACHE_TTL_MS.medium,
      () =>
        Promise.all([
          db
            .select({
              id: users.id,
              name: users.name,
              email: users.email,
              role: users.role,
              adminRole: users.adminRole,
              profilePhotoUrl: users.profilePhotoUrl,
              university: users.university,
              program: users.program,
              branch: users.branch,
              location: users.location,
              linkedinUrl: users.linkedinUrl,
              githubUrl: users.githubUrl,
              accountScore: users.accountScore,
              createdAt: users.createdAt,
            })
            .from(users)
            .where(isNull(users.deletedAt))
            .limit(500),
          db
            .select({
              profileUserId: profileLikes.profileUserId,
              reviewerUserId: profileLikes.reviewerUserId,
              reaction: profileLikes.reaction,
            })
            .from(profileLikes),
          db
            .select({
              id: profileReviews.id,
              profileUserId: profileReviews.profileUserId,
              reviewerUserId: profileReviews.reviewerUserId,
              comment: profileReviews.comment,
              createdAt: profileReviews.createdAt,
              updatedAt: profileReviews.updatedAt,
              reviewerName: users.name,
              reviewerPhotoUrl: users.profilePhotoUrl,
            })
            .from(profileReviews)
            .innerJoin(users, eq(profileReviews.reviewerUserId, users.id))
            .where(isNull(profileReviews.deletedAt)),
          db
            .select({ userId: submissions.userId })
            .from(submissions)
            .where(
              and(
                eq(submissions.type, 'campus_ambassador'),
                eq(submissions.approvalStatus, 'approved'),
              ),
            ),
        ]),
    );

    const normalizedQuery = q?.trim().toLowerCase();
    const matchesFilter = (value: string | null, filter: string | undefined) =>
      !filter || (value ?? '').toLowerCase().includes(filter.toLowerCase());
    const filteredUserRows = userRows.filter(
      (user) =>
        (!normalizedQuery ||
          user.name.toLowerCase().includes(normalizedQuery) ||
          user.email.toLowerCase().includes(normalizedQuery)) &&
        matchesFilter(user.university, university) &&
        matchesFilter(user.program, program) &&
        matchesFilter(user.branch, branch) &&
        matchesFilter(user.location, location) &&
        (!role || user.role === role),
    );

    const likeCounts = new Map<string, number>();
    const dislikeCounts = new Map<string, number>();
    const viewerReactions = new Map<string, 'like' | 'dislike'>();
    for (const like of likeRows) {
      // Defensive: a user's own like never counts as "from other people".
      if (like.reviewerUserId === like.profileUserId) continue;
      const reaction = like.reaction === 'dislike' ? 'dislike' : 'like';
      if (reaction === 'dislike') {
        dislikeCounts.set(like.profileUserId, (dislikeCounts.get(like.profileUserId) ?? 0) + 1);
      } else {
        likeCounts.set(like.profileUserId, (likeCounts.get(like.profileUserId) ?? 0) + 1);
      }
      if (like.reviewerUserId === viewer.userId) {
        viewerReactions.set(like.profileUserId, reaction);
      }
    }

    const ambassadorUserIds = new Set(
      ambassadorRows.map((r) => r.userId).filter((id): id is string => !!id),
    );

    const reviewsByProfile = new Map<string, ProfileReview[]>();
    for (const row of reviewRows) {
      if (row.reviewerUserId === row.profileUserId) continue;
      const list = reviewsByProfile.get(row.profileUserId) ?? [];
      list.push(mapReview(row));
      reviewsByProfile.set(row.profileUserId, list);
    }

    const items: ProfileReviewDirectoryItem[] = filteredUserRows.map((user) => {
      const likeCount = likeCounts.get(user.id) ?? 0;
      const dislikeCount = dislikeCounts.get(user.id) ?? 0;
      const reactionScore = likeCount - dislikeCount;
      const accountScore = user.accountScore;
      const effectiveScore = Math.round((reactionScore * accountScore) / 100 * 100) / 100;
      const viewerReaction = viewerReactions.get(user.id) ?? null;
      const reviews = (reviewsByProfile.get(user.id) ?? []).sort((a, b) => {
        const diff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        return reviewOrder === 'asc' ? diff : -diff;
      });

      return {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        adminRole: user.adminRole,
        profilePhotoUrl: user.profilePhotoUrl,
        university: user.university,
        program: user.program,
        branch: user.branch,
        location: user.location,
        linkedinUrl: user.linkedinUrl,
        githubUrl: user.githubUrl,
        createdAt: toIso(user.createdAt),
        isCampusAmbassador: user.role === 'candidate' && ambassadorUserIds.has(user.id),
        likeCount,
        dislikeCount,
        reactionScore,
        reviewCount: reviews.length,
        isViewerLiked: viewerReaction === 'like',
        viewerReaction,
        isOwnProfile: user.id === viewer.userId,
        goodProfile: likeCount > 0,
        accountScore,
        effectiveScore,
        reviews,
      };
    });

    items.sort((a, b) => {
      if (profileSort === 'score') {
        return (
          b.effectiveScore - a.effectiveScore ||
          b.reviewCount - a.reviewCount ||
          a.name.localeCompare(b.name)
        );
      }
      if (profileSort === 'newest') {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (profileSort === 'oldest') {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
      if (profileSort === 'name') {
        return a.name.localeCompare(b.name);
      }
      if (profileSort === 'dislikes') {
        return b.dislikeCount - a.dislikeCount || b.likeCount - a.likeCount || a.name.localeCompare(b.name);
      }
      if (profileSort === 'likes') {
        return b.likeCount - a.likeCount || b.dislikeCount - a.dislikeCount || a.name.localeCompare(b.name);
      }
      return (
        b.reactionScore - a.reactionScore ||
        b.reviewCount - a.reviewCount ||
        a.name.localeCompare(b.name)
      );
    });

    c.header('Cache-Control', 'private, no-store');
    const response: ProfileReviewDirectoryResponse = {
      items,
      total: items.length,
      reviewOrder,
      profileSort,
      viewerUserId: viewer.userId,
    };
    return c.json(response);
  },
);

reviewsRoute.post(
  '/profiles/:userId/reaction',
  zValidator('json', profileReactionSchema, (result, c) => {
    if (!result.success) {
      return c.json({ error: 'Invalid reaction' }, 400);
    }
  }),
  async (c) => {
  const viewer = c.get('user');
  const profileUserId = c.req.param('userId');
  const { reaction } = c.req.valid('json');

  if (!isUuid(profileUserId)) return c.json({ error: 'Invalid profile id' }, 400);
  if (profileUserId === viewer.userId) {
    return c.json({ error: 'You cannot react to your own profile' }, 400);
  }
  if (!(await targetProfileExists(profileUserId))) {
    return c.json({ error: 'Profile not found' }, 404);
  }

  await db
    .insert(profileLikes)
    .values({ profileUserId, reviewerUserId: viewer.userId, reaction })
    .onConflictDoUpdate({
      target: [profileLikes.profileUserId, profileLikes.reviewerUserId],
      set: { reaction },
    });

  const counts = await reactionCountsFor(profileUserId);
  const response: ProfileLikeResponse = {
    profileUserId,
    liked: reaction === 'like',
    likeCount: counts.likeCount,
    dislikeCount: counts.dislikeCount,
    reactionScore: counts.reactionScore,
    reaction,
  };
  return c.json(response, 201);
  },
);

reviewsRoute.delete('/profiles/:userId/reaction', async (c) => {
  const viewer = c.get('user');
  const profileUserId = c.req.param('userId');

  if (!isUuid(profileUserId)) return c.json({ error: 'Invalid profile id' }, 400);

  await db
    .delete(profileLikes)
    .where(
      and(
        eq(profileLikes.profileUserId, profileUserId),
        eq(profileLikes.reviewerUserId, viewer.userId),
      ),
    );

  const counts = await reactionCountsFor(profileUserId);
  const response: ProfileLikeResponse = {
    profileUserId,
    liked: false,
    likeCount: counts.likeCount,
    dislikeCount: counts.dislikeCount,
    reactionScore: counts.reactionScore,
    reaction: null,
  };
  return c.json(response);
});

reviewsRoute.post(
  '/profiles/:userId/reviews',
  zValidator('json', createProfileReviewSchema, (result, c) => {
    if (!result.success) {
      return c.json(
        { error: 'Validation failed', details: result.error.flatten() },
        400,
      );
    }
  }),
  async (c) => {
    const viewer = c.get('user');
    const profileUserId = c.req.param('userId');
    const { comment } = c.req.valid('json');

    if (!isUuid(profileUserId)) return c.json({ error: 'Invalid profile id' }, 400);
    if (profileUserId === viewer.userId) {
      return c.json({ error: 'You cannot review your own profile' }, 400);
    }
    if (!(await targetProfileExists(profileUserId))) {
      return c.json({ error: 'Profile not found' }, 404);
    }
    const [existingReview] = await db
      .select({ deletedAt: profileReviews.deletedAt })
      .from(profileReviews)
      .where(
        and(
          eq(profileReviews.profileUserId, profileUserId),
          eq(profileReviews.reviewerUserId, viewer.userId),
        ),
      )
      .limit(1);
    if (existingReview?.deletedAt) {
      return c.json({ error: 'This review is no longer available' }, 409);
    }

    await db
      .insert(profileReviews)
      .values({ profileUserId, reviewerUserId: viewer.userId, comment })
      .onConflictDoUpdate({
        target: [profileReviews.profileUserId, profileReviews.reviewerUserId],
        set: { comment, updatedAt: new Date() },
      });

    const [row] = await db
      .select({
        id: profileReviews.id,
        profileUserId: profileReviews.profileUserId,
        reviewerUserId: profileReviews.reviewerUserId,
        comment: profileReviews.comment,
        createdAt: profileReviews.createdAt,
        updatedAt: profileReviews.updatedAt,
        reviewerName: users.name,
        reviewerPhotoUrl: users.profilePhotoUrl,
      })
      .from(profileReviews)
      .innerJoin(users, eq(profileReviews.reviewerUserId, users.id))
      .where(
        and(
          eq(profileReviews.profileUserId, profileUserId),
          eq(profileReviews.reviewerUserId, viewer.userId),
        ),
      )
      .limit(1);

    if (!row) return c.json({ error: 'Review could not be saved' }, 500);
    return c.json(mapReview(row), 201);
  },
);

reviewsRoute.delete('/profiles/:userId/reviews', async (c) => {
  const viewer = c.get('user');
  const profileUserId = c.req.param('userId');

  if (!isUuid(profileUserId)) return c.json({ error: 'Invalid profile id' }, 400);

  await db
    .delete(profileReviews)
    .where(
      and(
        eq(profileReviews.profileUserId, profileUserId),
        eq(profileReviews.reviewerUserId, viewer.userId),
      ),
    );

  return c.json({ ok: true });
});
