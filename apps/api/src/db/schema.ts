import {
  pgTable,
  uuid,
  text,
  timestamp,
  boolean,
  pgEnum,
  index,
  uniqueIndex,
  foreignKey,
  jsonb,
  integer,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';
import type { AdminFeature } from '@zenv/shared';

export const userRoleEnum = pgEnum('user_role', ['admin', 'candidate']);
export const adminRoleEnum = pgEnum('admin_role', ['super_admin', 'reviewer', 'viewer']);
export const reportTargetEnum = pgEnum('report_target', ['post', 'comment', 'profile']);
export const reportReasonEnum = pgEnum('report_reason', [
  'spam',
  'harassment',
  'misleading',
  'inappropriate',
  'other',
]);
export const reportStatusEnum = pgEnum('report_status', ['pending', 'valid', 'invalid']);
export const scoreEventReasonEnum = pgEnum('score_event_reason', [
  'valid_report_reward',
  'spam_report_penalty',
]);

export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    role: userRoleEnum('role').notNull().default('candidate'),
    adminRole: adminRoleEnum('admin_role'),
    adminFeatures: jsonb('admin_features').$type<AdminFeature[]>().notNull().default([]),
    name: text('name').notNull(),
    email: text('email').notNull(),
    passwordHash: text('password_hash').notNull(),

    phone: text('phone'),
    university: text('university'),
    program: text('program'),
    branch: text('branch'),
    location: text('location'),
    linkedinUrl: text('linkedin_url'),
    githubUrl: text('github_url'),
    profilePhotoUrl: text('profile_photo_url'),
    profilePhotoFileName: text('profile_photo_file_name'),
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
    adminApprovedAt: timestamp('admin_approved_at', { withTimezone: true }),
    adminApprovedByUserId: uuid('admin_approved_by_user_id'),
    /** Trust/reach score; 100 by default, adjusted from verified reports. */
    accountScore: integer('account_score').notNull().default(100),
    /** Soft-deleted when a profile is taken down by an admin. */
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    takedownValidReportAt: timestamp('takedown_valid_report_at', { withTimezone: true }),
    takedownByUserId: uuid('takedown_by_user_id'),

    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    emailIdx: uniqueIndex('users_email_idx').on(t.email),
    roleIdx: index('users_role_idx').on(t.role),
    adminApprovedByFk: foreignKey({
      columns: [t.adminApprovedByUserId],
      foreignColumns: [t.id],
      name: 'users_admin_approved_by_user_id_users_id_fk',
    }).onDelete('set null'),
    takedownByFk: foreignKey({
      columns: [t.takedownByUserId],
      foreignColumns: [t.id],
      name: 'users_takedown_by_user_id_users_id_fk',
    }).onDelete('set null'),
  }),
);

export const referralInvites = pgTable(
  'referral_invites',
  {
    // Core fields requested: referredTo, referredBy, expiry (7 days)
    referredTo: text('referred_to').notNull(),
    referredBy: text('referred_by').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),

    // Audit / security fields
    id: uuid('id').defaultRandom().primaryKey(),
    code: text('code').notNull(),
    referredName: text('referred_name').notNull(),
    referredByEmail: text('referred_by_email').notNull(),
    referredByUserId: uuid('referred_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    /** If the referrer was themselves referred, the Referral ID they entered. */
    referrerReferralCode: text('referrer_referral_code'),
    referralNotes: text('referral_notes'),
    consentGiven: boolean('consent_given').notNull().default(true),
    consentTextVersion: text('consent_text_version').notNull(),
    consentText: text('consent_text').notNull(),
    consentTimestamp: timestamp('consent_timestamp', { withTimezone: true })
      .notNull()
      .defaultNow(),
    consentIp: text('consent_ip'),
    consentImageUrl: text('consent_image_url'),
    consentFileName: text('consent_file_name'),
    emailSentAt: timestamp('email_sent_at', { withTimezone: true }),
    usedAt: timestamp('used_at', { withTimezone: true }),
    usedByUserId: uuid('used_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    adminVerifiedAt: timestamp('admin_verified_at', { withTimezone: true }),
    adminVerifiedByUserId: uuid('admin_verified_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    codeIdx: uniqueIndex('referral_invites_code_idx').on(t.code),
    referredToIdx: index('referral_invites_referred_to_idx').on(t.referredTo),
    referredByUserIdx: index('referral_invites_referred_by_user_idx').on(t.referredByUserId),
    expiresIdx: index('referral_invites_expires_idx').on(t.expiresAt),
  }),
);

export const emailVerificationTokens = pgTable(
  'email_verification_tokens',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    userIdIdx: index('email_verification_tokens_user_id_idx').on(t.userId),
    tokenHashIdx: uniqueIndex('email_verification_tokens_token_hash_idx').on(t.tokenHash),
    expiresIdx: index('email_verification_tokens_expires_idx').on(t.expiresAt),
  }),
);

export const submissionTypeEnum = pgEnum('submission_type', [
  'testimonial_video',
  'linkedin_post',
  'referral',
  'campus_ambassador',
]);

export const featureLimitPeriodEnum = pgEnum('feature_limit_period', [
  'day',
  'month',
  'year',
]);

export const candidateFeatureLimits = pgTable('candidate_feature_limits', {
  feature: submissionTypeEnum('feature').primaryKey(),
  limitCount: integer('limit_count'),
  period: featureLimitPeriodEnum('period').notNull().default('month'),
  periodCount: integer('period_count').notNull().default(1),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const approvalStatusEnum = pgEnum('approval_status', [
  'pending',
  'approved',
  'rejected',
]);

export const referralStatusEnum = pgEnum('referral_status', [
  'new',
  'contacted',
  'qualified',
  'converted',
  'declined',
]);

export const submissions = pgTable(
  'submissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),

    // Optional link to a signed-in candidate/admin account.
    // Public submissions are still supported for backward compatibility.
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),

    studentName: text('student_name').notNull(),
    studentEmail: text('student_email').notNull(),
    studentPhone: text('student_phone'),
    university: text('university'),
    program: text('program'),

    type: submissionTypeEnum('type').notNull(),

    videoMethod: text('video_method').notNull().default('link'),
    videoUrl: text('video_url'),
    uploadedVideoUrl: text('uploaded_video_url'),
    videoFileName: text('video_file_name'),
    companyName: text('company_name'),
    internshipExperience: text('internship_experience'),
    learnedFromInternship: text('learned_from_internship'),
    testimonialText: text('testimonial_text'),

    linkedInPostUrl: text('linkedin_post_url'),

    referredName: text('referred_name'),
    referredEmail: text('referred_email'),
    referredPhone: text('referred_phone'),
    referredUniversity: text('referred_university'),
    referralNotes: text('referral_notes'),

    ambassadorPassingYear: text('ambassador_passing_year'),
    ambassadorExpertise: text('ambassador_expertise'),
    ambassadorMotivation: text('ambassador_motivation'),
    ambassadorHelpZenv: text('ambassador_help_zenv'),
    ambassadorSocialHandle: text('ambassador_social_handle'),

    approvalStatus: approvalStatusEnum('approval_status')
      .notNull()
      .default('pending'),
    referralStatus: referralStatusEnum('referral_status'),
    adminNotes: text('admin_notes'),
    decisionEmailStatus: text('decision_email_status'),
    decisionEmailSentAt: timestamp('decision_email_sent_at', { withTimezone: true }),
    /** Soft delete for taken-down posts. */
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    takedownValidReportAt: timestamp('takedown_valid_report_at', { withTimezone: true }),
    takedownByUserId: uuid('takedown_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),

    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    deletedAtIdx: index('submissions_deleted_at_idx').on(t.deletedAt),
    userIdIdx: index('submissions_user_id_idx').on(t.userId),
    typeIdx: index('submissions_type_idx').on(t.type),
    approvalIdx: index('submissions_approval_idx').on(t.approvalStatus),
    referralIdx: index('submissions_referral_idx').on(t.referralStatus),
    createdIdx: index('submissions_created_idx').on(t.createdAt),
    emailIdx: index('submissions_email_idx').on(t.studentEmail),
  }),
);

export const consentRecords = pgTable(
  'consent_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    submissionId: uuid('submission_id')
      .notNull()
      .references(() => submissions.id, { onDelete: 'cascade' })
      .unique(),
    consentGiven: boolean('consent_given').notNull(),
    consentTextVersion: text('consent_text_version').notNull(),
    consentText: text('consent_text').notNull(),
    consentTimestamp: timestamp('consent_timestamp', { withTimezone: true })
      .notNull()
      .defaultNow(),
    consentIp: text('consent_ip'),
    consentImageUrl: text('consent_image_url'),
    consentFileName: text('consent_file_name'),
    consentTakedownAgreed: boolean('consent_takedown_agreed').notNull().default(false),
    studentName: text('student_name').notNull(),
    studentEmail: text('student_email').notNull(),
  },
  (t) => ({
    submissionIdx: index('consent_submission_idx').on(t.submissionId),
  }),
);

/**
 * A "like" is always cast by another user. One like per reviewer per profile.
 * Likes are a lightweight signal that a profile is useful/trustworthy.
 */
export const profileLikes = pgTable(
  'profile_likes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    profileUserId: uuid('profile_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    reviewerUserId: uuid('reviewer_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    reaction: text('reaction').notNull().default('like'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    profileIdx: index('profile_likes_profile_idx').on(t.profileUserId),
    reviewerIdx: index('profile_likes_reviewer_idx').on(t.reviewerUserId),
    uniqueLikeIdx: uniqueIndex('profile_likes_profile_reviewer_idx').on(
      t.profileUserId,
      t.reviewerUserId,
    ),
  }),
);

/** Optional short review attached to a like. One review per reviewer per profile. */
export const profileReviews = pgTable(
  'profile_reviews',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    profileUserId: uuid('profile_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    reviewerUserId: uuid('reviewer_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    comment: text('comment').notNull(),
    /** Soft delete for taken-down comments. */
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    takedownValidReportAt: timestamp('takedown_valid_report_at', { withTimezone: true }),
    takedownByUserId: uuid('takedown_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    deletedAtIdx: index('profile_reviews_deleted_at_idx').on(t.deletedAt),
    profileIdx: index('profile_reviews_profile_idx').on(t.profileUserId),
    reviewerIdx: index('profile_reviews_reviewer_idx').on(t.reviewerUserId),
    createdIdx: index('profile_reviews_created_idx').on(t.createdAt),
    uniqueReviewIdx: uniqueIndex('profile_reviews_profile_reviewer_idx').on(
      t.profileUserId,
      t.reviewerUserId,
    ),
  }),
);

/**
 * Abuse report filed by a signed-in user against a post, comment or profile.
 * Polymorphic target: targetId points to submissions.id, profileReviews.id or users.id
 * depending on targetType. One report per (reporter, targetType, targetId).
 */
export const contentReports = pgTable(
  'content_reports',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    reporterUserId: uuid('reporter_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    targetType: reportTargetEnum('target_type').notNull(),
    targetId: uuid('target_id').notNull(),
    reason: reportReasonEnum('reason').notNull(),
    details: text('details'),
    status: reportStatusEnum('status').notNull().default('pending'),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    verifiedByUserId: uuid('verified_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    adminNotes: text('admin_notes'),
    takedownAt: timestamp('takedown_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    reporterIdx: index('content_reports_reporter_idx').on(t.reporterUserId),
    targetIdx: index('content_reports_target_idx').on(t.targetType, t.targetId),
    statusIdx: index('content_reports_status_idx').on(t.status),
    createdIdx: index('content_reports_created_idx').on(t.createdAt),
    uniqueReportIdx: uniqueIndex('content_reports_unique_target_idx').on(
      t.reporterUserId,
      t.targetType,
      t.targetId,
    ),
  }),
);

/** Audit trail of every change to users.accountScore caused by verified reports. */
export const accountScoreEvents = pgTable(
  'account_score_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    delta: integer('delta').notNull(),
    reason: scoreEventReasonEnum('reason').notNull(),
    reportId: uuid('report_id').references(() => contentReports.id, {
      onDelete: 'set null',
    }),
    scoreAfter: integer('score_after').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    userIdx: index('account_score_events_user_idx').on(t.userId),
    reportIdx: uniqueIndex('account_score_events_report_reason_idx').on(
      t.reportId,
      t.reason,
    ),
    createdIdx: index('account_score_events_created_idx').on(t.createdAt),
  }),
);

export const usersRelations = relations(users, ({ many }) => ({
  submissions: many(submissions),
  receivedLikes: many(profileLikes, { relationName: 'profile_likes_profile' }),
  givenLikes: many(profileLikes, { relationName: 'profile_likes_reviewer' }),
  receivedReviews: many(profileReviews, { relationName: 'profile_reviews_profile' }),
  givenReviews: many(profileReviews, { relationName: 'profile_reviews_reviewer' }),
  filedReports: many(contentReports, { relationName: 'content_reports_reporter' }),
  scoreEvents: many(accountScoreEvents),
}));

export const profileLikeRelations = relations(profileLikes, ({ one }) => ({
  profileUser: one(users, {
    fields: [profileLikes.profileUserId],
    references: [users.id],
    relationName: 'profile_likes_profile',
  }),
  reviewer: one(users, {
    fields: [profileLikes.reviewerUserId],
    references: [users.id],
    relationName: 'profile_likes_reviewer',
  }),
}));

export const profileReviewRelations = relations(profileReviews, ({ one }) => ({
  profileUser: one(users, {
    fields: [profileReviews.profileUserId],
    references: [users.id],
    relationName: 'profile_reviews_profile',
  }),
  reviewer: one(users, {
    fields: [profileReviews.reviewerUserId],
    references: [users.id],
    relationName: 'profile_reviews_reviewer',
  }),
}));

export const submissionsRelations = relations(submissions, ({ one }) => ({
  user: one(users, {
    fields: [submissions.userId],
    references: [users.id],
  }),
  consent: one(consentRecords, {
    fields: [submissions.id],
    references: [consentRecords.submissionId],
  }),
}));

export const consentRelations = relations(consentRecords, ({ one }) => ({
  submission: one(submissions, {
    fields: [consentRecords.submissionId],
    references: [submissions.id],
  }),
}));

export const contentReportRelations = relations(contentReports, ({ one, many }) => ({
  reporter: one(users, {
    fields: [contentReports.reporterUserId],
    references: [users.id],
    relationName: 'content_reports_reporter',
  }),
  verifiedBy: one(users, {
    fields: [contentReports.verifiedByUserId],
    references: [users.id],
  }),
  scoreEvents: many(accountScoreEvents),
}));

export const accountScoreEventRelations = relations(accountScoreEvents, ({ one }) => ({
  user: one(users, {
    fields: [accountScoreEvents.userId],
    references: [users.id],
  }),
  report: one(contentReports, {
    fields: [accountScoreEvents.reportId],
    references: [contentReports.id],
  }),
}));

export type UserRow = typeof users.$inferSelect;
export type NewUserRow = typeof users.$inferInsert;
export type SubmissionRow = typeof submissions.$inferSelect;
export type NewSubmissionRow = typeof submissions.$inferInsert;
export type ConsentRow = typeof consentRecords.$inferSelect;
export type ProfileLikeRow = typeof profileLikes.$inferSelect;
export type ProfileReviewRow = typeof profileReviews.$inferSelect;
export type ContentReportRow = typeof contentReports.$inferSelect;
export type AccountScoreEventRow = typeof accountScoreEvents.$inferSelect;
