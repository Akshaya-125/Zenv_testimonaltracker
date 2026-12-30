export const SUBMISSION_TYPES = [
  'testimonial_video',
  'linkedin_post',
  'referral',
  'campus_ambassador',
] as const;

export type SubmissionType = (typeof SUBMISSION_TYPES)[number];

export const SUBMISSION_TYPE_LABELS: Record<SubmissionType, string> = {
  testimonial_video: 'Testimonial Video',
  linkedin_post: 'LinkedIn Post',
  referral: 'Referral',
  campus_ambassador: 'Campus Ambassador Sign-up',
};

export const APPROVAL_STATUSES = ['pending', 'approved', 'rejected'] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

export const REFERRAL_STATUSES = [
  'new',
  'contacted',
  'qualified',
  'converted',
  'declined',
] as const;
export type ReferralStatus = (typeof REFERRAL_STATUSES)[number];

export const REFERRAL_STATUS_LABELS: Record<ReferralStatus, string> = {
  new: 'New',
  contacted: 'Contacted',
  qualified: 'Qualified',
  converted: 'Converted',
  declined: 'Declined',
};

export const USER_ROLES = ['admin', 'candidate'] as const;
export type UserRole = (typeof USER_ROLES)[number];

/** Admin sub-roles. Legacy admin accounts without a sub-role are treated as super admins. */
export const ADMIN_ROLES = ['super_admin', 'reviewer', 'viewer'] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

export const ADMIN_FEATURES = [
  'testimonial_video',
  'linkedin_post',
  'referral',
  'campus_ambassador',
] as const;
export type AdminFeature = (typeof ADMIN_FEATURES)[number];

export const FEATURE_LIMIT_PERIODS = ['day', 'month', 'year'] as const;
export type FeatureLimitPeriod = (typeof FEATURE_LIMIT_PERIODS)[number];

export const FEATURE_LIMIT_PERIOD_LABELS: Record<FeatureLimitPeriod, string> = {
  day: 'Days',
  month: 'Months',
  year: 'Years',
};

export const ADMIN_FEATURE_LABELS: Record<AdminFeature, string> = {
  testimonial_video: 'Testimonial videos',
  linkedin_post: 'LinkedIn posts',
  referral: 'Referrals',
  campus_ambassador: 'Campus ambassador',
};

export interface CandidateFeatureLimit {
  feature: SubmissionType;
  limitCount: number | null;
  period: FeatureLimitPeriod;
  periodCount: number;
  usage: number;
  periodStart: string;
  periodEnd: string;
  limitReached: boolean;
}

export interface CandidateFeatureLimitsResponse {
  items: CandidateFeatureLimit[];
}

export interface FeatureLimitSetting {
  feature: SubmissionType;
  limitCount: number | null;
  period: FeatureLimitPeriod;
  periodCount: number;
}

export const ADMIN_ROLE_LABELS: Record<AdminRole, string> = {
  super_admin: 'Super Admin',
  reviewer: 'Reviewer',
  viewer: 'Viewer',
};

export const ADMIN_ROLE_DESCRIPTIONS: Record<AdminRole, string> = {
  super_admin: 'Full access, including creating admin accounts and changing user roles.',
  reviewer: 'Can review submissions, approve or reject them, and resend decision emails.',
  viewer: 'Read-only access to submissions and exports.',
};

export function isAdminRole(value: string): value is AdminRole {
  return (ADMIN_ROLES as readonly string[]).includes(value);
}

export const AMBASSADOR_PASSING_YEARS = [
  '1st',
  '2nd',
  '3rd',
] as const;
export type AmbassadorPassingYear = (typeof AMBASSADOR_PASSING_YEARS)[number];

export const AMBASSADOR_PASSING_YEAR_LABELS: Record<AmbassadorPassingYear, string> = {
  '1st': '1st year',
  '2nd': '2nd year',
  '3rd': '3rd year',
};

export function isEligibleAmbassadorYear(year: AmbassadorPassingYear): boolean {
  return year === '1st' || year === '2nd' || year === '3rd';
}

export interface AuthUser {
  id: string;
  role: UserRole;
  /** Present for admin accounts. Missing on legacy admin tokens implies super_admin. */
  adminRole?: AdminRole | null;
  adminFeatures?: AdminFeature[];
  name: string;
  email: string;
  phone?: string | null;
  university?: string | null;
  program?: string | null;
  branch?: string | null;
  location?: string | null;
  linkedinUrl?: string | null;
  githubUrl?: string | null;
  profilePhotoUrl?: string | null;
  emailVerifiedAt?: string | null;
  adminApprovedAt?: string | null;
  /** True when the candidate has an approved campus ambassador submission. */
  isCampusAmbassador?: boolean;
  /** Trust/reach score, starting at 100 for every account. */
  accountScore?: number;
  createdAt?: string;
}

export interface PublicCandidateProfile {
  id: string;
  name: string;
  role: 'candidate';
  profilePhotoUrl: string | null;
  university: string | null;
  program: string | null;
  branch: string | null;
  location: string | null;
  linkedinUrl: string | null;
  githubUrl: string | null;
  createdAt: string;
  isCampusAmbassador: boolean;
  accountScore: number;
  likeCount: number;
  dislikeCount: number;
  reactionScore: number;
  reviewCount: number;
  reviews: Array<{
    id: string;
    reviewerUserId: string;
    reviewerName: string;
    reviewerPhotoUrl: string | null;
    comment: string;
    createdAt: string;
  }>;
}

export interface AdminUserRecord {
  id: string;
  role: UserRole;
  adminRole: AdminRole | null;
  adminFeatures: AdminFeature[];
  name: string;
  email: string;
  phone: string | null;
  university: string | null;
  program: string | null;
  branch: string | null;
  location: string | null;
  linkedinUrl: string | null;
  githubUrl: string | null;
  profilePhotoUrl: string | null;
  emailVerifiedAt: string | null;
  adminApprovedAt: string | null;
  accountScore: number;
  createdAt: string;
}

/** `1` means oldest → latest; `-1` means latest → oldest. */
export const PROFILE_REVIEW_ORDERS = ['asc', 'desc'] as const;
export type ProfileReviewOrder = (typeof PROFILE_REVIEW_ORDERS)[number];

export const PROFILE_REVIEW_ORDER_LABELS: Record<ProfileReviewOrder, string> = {
  asc: 'Oldest to latest',
  desc: 'Latest to oldest',
};

export const PROFILE_DIRECTORY_SORTS = ['score', 'likes', 'dislikes', 'newest', 'oldest', 'name'] as const;
export type ProfileDirectorySort = (typeof PROFILE_DIRECTORY_SORTS)[number];

export const PROFILE_DIRECTORY_SORT_LABELS: Record<ProfileDirectorySort, string> = {
  score: 'Best score',
  likes: 'Most liked',
  dislikes: 'Most disliked',
  newest: 'Newest profiles',
  oldest: 'Oldest profiles',
  name: 'Name (A–Z)',
};

export function isProfileReviewOrder(value: string): value is ProfileReviewOrder {
  return (PROFILE_REVIEW_ORDERS as readonly string[]).includes(value);
}

export function isProfileDirectorySort(value: string): value is ProfileDirectorySort {
  return (PROFILE_DIRECTORY_SORTS as readonly string[]).includes(value);
}

export interface ProfileReview {
  id: string;
  profileUserId: string;
  reviewerUserId: string;
  reviewerName: string;
  reviewerPhotoUrl: string | null;
  comment: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProfileReviewDirectoryItem {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  adminRole: AdminRole | null;
  profilePhotoUrl: string | null;
  university: string | null;
  program: string | null;
  branch: string | null;
  location: string | null;
  linkedinUrl: string | null;
  githubUrl: string | null;
  createdAt: string;
  /** True when the candidate has an approved campus ambassador submission. */
  isCampusAmbassador: boolean;
  /** Likes cast by other signed-in users. */
  likeCount: number;
  /** Dislikes cast by other signed-in users. */
  dislikeCount: number;
  /** Net score: likes minus dislikes. */
  reactionScore: number;
  reviewCount: number;
  isViewerLiked: boolean;
  viewerReaction: 'like' | 'dislike' | null;
  isOwnProfile: boolean;
  /** A simple quality signal: at least one other member liked this profile. */
  goodProfile: boolean;
  /** Trust/reach score (starts at 100; changes from verified reports). */
  accountScore: number;
  /** Reaction score scaled by accountScore/100, used for the default 'score' ranking. */
  effectiveScore: number;
  reviews: ProfileReview[];
}

export interface ProfileReviewDirectoryResponse {
  items: ProfileReviewDirectoryItem[];
  total: number;
  reviewOrder: ProfileReviewOrder;
  profileSort: ProfileDirectorySort;
  viewerUserId: string;
}

export interface ProfileLikeResponse {
  profileUserId: string;
  liked: boolean;
  likeCount: number;
  dislikeCount: number;
  reactionScore: number;
  reaction: 'like' | 'dislike' | null;
}

export interface CreateAdminUserInput {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  adminRole?: AdminRole | null;
  phone?: string | null;
  university?: string | null;
  program?: string | null;
  sendVerificationEmail?: boolean;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

export interface SignupResponse {
  requiresEmailVerification: true;
  emailSent: boolean;
  message: string;
  user: AuthUser;
  /** Local/dev fallback link so the signup can verify even without email delivery. */
  verifyUrl?: string;
}

export interface SubmissionPayload {
  studentName: string;
  studentEmail: string;
  studentPhone?: string;
  university?: string;
  program?: string;

  type: SubmissionType;

  videoMethod?: 'link' | 'upload';
  videoUrl?: string;
  uploadedVideoUrl?: string;
  videoFileName?: string;
  companyName?: string;
  internshipExperience?: string;
  learnedFromInternship?: string;
  testimonialText?: string;

  linkedInPostUrl?: string;

  referredName?: string;
  referredEmail?: string;
  referredPhone?: string;
  referredUniversity?: string;
  referralNotes?: string;
  /** Whether the candidate is referring someone or was referred by someone. */
  referralDirection?: 'refer' | 'referred';
  /** Optional: if the referrer was themselves referred, capture that Referral ID. */
  referrerReferralCode?: string;

  ambassadorPassingYear?: AmbassadorPassingYear;
  ambassadorExpertise?: string;
  ambassadorMotivation?: string;
  ambassadorHelpZenv?: string;
  ambassadorSocialHandle?: string;

  consentGiven: boolean;
  consentTextVersion: string;
}

export interface SubmissionRecord extends SubmissionPayload {
  id: string;
  userId?: string | null;
  approvalStatus: ApprovalStatus;
  referralStatus: ReferralStatus | null;
  adminNotes: string | null;
  decisionEmailStatus?: 'sent' | 'failed' | null;
  decisionEmailSentAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ConsentRecord {
  id: string;
  submissionId: string;
  consentGiven: boolean;
  consentTextVersion: string;
  consentText: string;
  consentTimestamp: string;
  consentIp: string | null;
  consentImageUrl: string | null;
  consentFileName?: string | null;
  consentTakedownAgreed: boolean;
  studentName: string;
  studentEmail: string;
}

export interface AdminStats {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  byType: Record<SubmissionType, number>;
  referrals: {
    total: number;
    new: number;
    contacted: number;
    qualified: number;
    converted: number;
    declined: number;
  };
  recent7Days: number;
}

export type SubmissionReportPeriod = 'day' | 'month' | 'year';

export interface SubmissionReportCounts {
  start: string;
  end: string;
  label: string;
  total: number;
  byType: Record<SubmissionType, number>;
}

export interface SubmissionReportResponse {
  period: SubmissionReportPeriod;
  current: SubmissionReportCounts;
  previous: SubmissionReportCounts | null;
}

export interface CandidateStats {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  referrals: number;
  convertedReferrals: number;
}

export const REFERRAL_INVITE_DAYS = 7;

export interface ReferralLookupResponse {
  referred: boolean;
  referralCode?: string;
  referralId?: string;
  referredBy?: string;
  referredByName?: string;
  expiresAt?: string;
}

export const CONSENT_TEXT_VERSION = 'v1';

export const CONSENT_TEXT = `I confirm that this submission is my own and I give ZenV permission to collect, store, and review the information and materials I have provided (including any video link, LinkedIn post link, referral details, or ambassador sign-up information) for the purpose of evaluating the pilot program and contacting me or the referred person about ZenV programs. I understand I can request deletion of my data by contacting ZenV.`;

export function isSubmissionType(value: string): value is SubmissionType {
  return (SUBMISSION_TYPES as readonly string[]).includes(value);
}

export function isApprovalStatus(value: string): value is ApprovalStatus {
  return (APPROVAL_STATUSES as readonly string[]).includes(value);
}

export function isReferralStatus(value: string): value is ReferralStatus {
  return (REFERRAL_STATUSES as readonly string[]).includes(value);
}

export function isUserRole(value: string): value is UserRole {
  return (USER_ROLES as readonly string[]).includes(value);
}

// --- Content reporting & account score ---

export const REPORT_TARGET_TYPES = ['post', 'comment', 'profile'] as const;
export type ReportTargetType = (typeof REPORT_TARGET_TYPES)[number];

export const REPORT_TARGET_TYPE_LABELS: Record<ReportTargetType, string> = {
  post: 'Post',
  comment: 'Comment',
  profile: 'Profile',
};

export const REPORT_REASONS = [
  'spam',
  'harassment',
  'misleading',
  'inappropriate',
  'other',
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  spam: 'Spam or scam',
  harassment: 'Harassment or abuse',
  misleading: 'Misleading or false information',
  inappropriate: 'Inappropriate content',
  other: 'Other',
};

export const REPORT_STATUSES = ['pending', 'valid', 'invalid'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  pending: 'Pending review',
  valid: 'Valid',
  invalid: 'Invalid',
};

/** A user may file at most one report per target, plus a cooldown per target type. */
export const REPORT_COOLDOWN_DAYS: Record<ReportTargetType, number> = {
  post: 7,
  comment: 3,
  profile: 30,
};

export const ACCOUNT_SCORE_DEFAULT = 100;
/** Rolling window for reward tiers, spam penalty and takedown purge. */
export const REPORT_SCORE_WINDOW_DAYS = 30;
export const REPORT_VALID_REWARD_STEP = 5;
export const REPORT_SPAM_PENALTY_THRESHOLD = 5;
export const REPORT_TAKEDOWN_PURGE_DAYS = 30;

export const SCORE_EVENT_REASONS = ['valid_report_reward', 'spam_report_penalty'] as const;
export type ScoreEventReason = (typeof SCORE_EVENT_REASONS)[number];

export interface CreateReportInput {
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  details?: string;
}

export interface ReportTargetSnapshot {
  id: string;
  label: string;
  text: string | null;
  url: string | null;
  authorName: string | null;
  authorEmail: string | null;
  authorUserId: string | null;
  authorAccountScore: number | null;
  takenDown: boolean;
  takedownValidReportAt: string | null;
}

export interface ReportRecord {
  id: string;
  reporterUserId: string;
  reporterName: string;
  reporterEmail: string;
  reporterAccountScore: number;
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  details: string | null;
  status: ReportStatus;
  verifiedAt: string | null;
  verifiedByUserId: string | null;
  adminNotes: string | null;
  takedownAt: string | null;
  createdAt: string;
}

export interface AdminReportItem extends ReportRecord {
  target: ReportTargetSnapshot | null;
  /** Other reports filed for the same post/comment/profile. */
  previousReports: ReportRecord[];
  /** Score changes triggered by this report (for reporter or target author). */
  scoreEvents: AccountScoreEvent[];
  canTakedown: boolean;
}

export interface AccountScoreEvent {
  id: string;
  userId: string;
  delta: number;
  reason: ScoreEventReason;
  reportId: string | null;
  scoreAfter: number;
  createdAt: string;
}

export interface ReportSubmitResponse {
  /** False when the report was silently ignored (duplicate or cooldown). */
  registered: boolean;
  ignoredReason?: 'duplicate' | 'cooldown';
  retryAfter?: string;
  report?: ReportRecord;
  message: string;
}

export interface MyReportsResponse {
  items: ReportRecord[];
  cooldowns: Record<ReportTargetType, { until: string | null; days: number }>;
}

export interface FeedPostItem {
  id: string;
  type: 'testimonial_video' | 'linkedin_post';
  studentName: string;
  testimonialText: string | null;
  videoUrl: string | null;
  uploadedVideoUrl: string | null;
  linkedInPostUrl: string | null;
  companyName: string | null;
  university: string | null;
  program: string | null;
  authorUserId: string | null;
  createdAt: string;
  /** True when the signed-in viewer has already reported this post. */
  reportedByMe: boolean;
}

export interface FeedResponse {
  items: FeedPostItem[];
  total: number;
}

export interface AdminContentReportsResponse {
  items: AdminReportItem[];
  total: number;
  limit: number;
  offset: number;
  counts: {
    pending: number;
    valid: number;
    invalid: number;
    total: number;
  };
}

export function isReportTargetType(value: string): value is ReportTargetType {
  return (REPORT_TARGET_TYPES as readonly string[]).includes(value);
}

export function isReportReason(value: string): value is ReportReason {
  return (REPORT_REASONS as readonly string[]).includes(value);
}

export function isReportStatus(value: string): value is ReportStatus {
  return (REPORT_STATUSES as readonly string[]).includes(value);
}
