import { z } from 'zod';
import {
  AMBASSADOR_PASSING_YEARS,
  SUBMISSION_TYPES,
  CONSENT_TEXT_VERSION,
  PROFILE_DIRECTORY_SORTS,
  PROFILE_REVIEW_ORDERS,
  FEATURE_LIMIT_PERIODS,
  REPORT_REASONS,
  REPORT_STATUSES,
  REPORT_TARGET_TYPES,
} from '@zenv/shared';

const emptyToUndefined = (v: unknown) =>
  typeof v === 'string' && v.trim() === '' ? undefined : v;

const optionalTrimmed = (max: number) =>
  z.preprocess(emptyToUndefined, z.string().trim().max(max).optional());

const requiredTrimmed = (max: number) => z.string().trim().min(1).max(max);

const optionalEmail = z.preprocess(
  emptyToUndefined,
  z.string().trim().email().max(255).optional(),
);
const optionalUrl = z.preprocess(
  emptyToUndefined,
  z.string().trim().url().max(1000).optional(),
);

export const createSubmissionSchema = z
  .object({
    studentName: requiredTrimmed(200),
    studentEmail: z.string().trim().email().max(255),
    studentPhone: optionalTrimmed(50),
    university: optionalTrimmed(200),
    program: optionalTrimmed(200),

    type: z.enum(SUBMISSION_TYPES),

    videoMethod: z.enum(['link', 'upload']).default('link'),
    videoUrl: optionalUrl,
    uploadedVideoUrl: optionalUrl,
    videoFileName: optionalTrimmed(255),
    companyName: optionalTrimmed(200),
    internshipExperience: optionalTrimmed(100),
    learnedFromInternship: optionalTrimmed(5000),
    consentImageUrl: optionalUrl,
    consentFileName: optionalTrimmed(255),
    consentTakedownAgreed: z.boolean().default(false),
    testimonialText: optionalTrimmed(5000),

    linkedInPostUrl: optionalUrl,

    referredName: optionalTrimmed(200),
    referredEmail: optionalEmail,
    referredPhone: optionalTrimmed(50),
    referredUniversity: optionalTrimmed(200),
    referralNotes: optionalTrimmed(2000),
    referralDirection: z.enum(['refer', 'referred']).optional(),
    // Optional: the referrer's own Referral ID (if someone referred them).
    referrerReferralCode: optionalTrimmed(100),

    ambassadorPassingYear: z.enum(AMBASSADOR_PASSING_YEARS).optional(),
    ambassadorExpertise: optionalTrimmed(3000),
    ambassadorMotivation: optionalTrimmed(3000),
    ambassadorHelpZenv: optionalTrimmed(3000),
    ambassadorSocialHandle: optionalTrimmed(200),

    consentGiven: z.literal(true, {
      errorMap: () => ({ message: 'Consent is required to submit' }),
    }),
    consentTextVersion: z.string().trim().min(1).max(20).default(CONSENT_TEXT_VERSION),
  })
  .superRefine((data, ctx) => {
    // Referral invites do not need publication terms. LinkedIn posts still need the
    // takedown agreement, but no screenshot/photo proof is required.
    if (data.type === 'referral') return;

    if (data.type !== 'linkedin_post' && !data.consentImageUrl) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['consentImageUrl'],
        message: 'A consent screenshot is required',
      });
    }

    if (!data.consentTakedownAgreed) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['consentTakedownAgreed'],
        message: 'You must agree to the upload and takedown terms',
      });
    }
  })
  .superRefine((data, ctx) => {
    if (data.type === 'testimonial_video') {
      const hasVideo =
        data.videoMethod === 'upload' ? !!data.uploadedVideoUrl : !!data.videoUrl;
      if (!hasVideo) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [data.videoMethod === 'upload' ? 'uploadedVideoUrl' : 'videoUrl'],
          message:
            data.videoMethod === 'upload'
              ? 'Upload a video for this submission'
              : 'A video URL is required for a testimonial video submission',
        });
      }
    }
    if (data.type === 'linkedin_post') {
      if (!data.linkedInPostUrl) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['linkedInPostUrl'],
          message: 'A LinkedIn post URL is required for a LinkedIn post submission',
        });
      }
    }
    if (data.type === 'referral') {
      if (!data.referralDirection) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['referralDirection'],
          message: 'Choose whether you are referring someone or were referred by someone',
        });
      } else if (data.referralDirection === 'refer') {
        if (!data.referredName) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['referredName'],
            message: 'Referred person name is required for a referral',
          });
        }
        if (!data.referredEmail) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['referredEmail'],
            message: 'A valid email is required so we can send the referral invite',
          });
        } else if (data.referredEmail.toLowerCase() === data.studentEmail.toLowerCase()) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['referredEmail'],
            message: 'You cannot refer yourself',
          });
        }
      } else if (!data.referrerReferralCode) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['referrerReferralCode'],
          message: 'Enter the Referral ID of the person who referred you',
        });
      }
    }
    if (data.type === 'campus_ambassador') {
      if (!data.ambassadorPassingYear) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['ambassadorPassingYear'],
          message: 'Please select your passing year',
        });
      }
      if (!data.ambassadorExpertise) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['ambassadorExpertise'],
          message: 'Please tell us your expertise',
        });
      }
      if (!data.ambassadorMotivation) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['ambassadorMotivation'],
          message: 'Please tell us why you want to be a campus ambassador',
        });
      }
      if (!data.ambassadorHelpZenv) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['ambassadorHelpZenv'],
          message: 'Please tell us how you will help ZenV',
        });
      }
    }
  });

export type CreateSubmissionInput = z.infer<typeof createSubmissionSchema>;

export const updateFeatureLimitsSchema = z
  .object({
    items: z
      .array(
        z.object({
          feature: z.enum(SUBMISSION_TYPES),
          limitCount: z.number().int().min(1).max(100000).nullable(),
          period: z.enum(FEATURE_LIMIT_PERIODS),
          periodCount: z.number().int().min(1).max(3650),
        }),
      )
      .min(4)
      .max(4),
  })
  .superRefine((data, ctx) => {
    const features = data.items.map((item) => item.feature);
    if (new Set(features).size !== SUBMISSION_TYPES.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['items'],
        message: 'Configure one setting for each of the four features',
      });
    }
  });

export const updateSubmissionSchema = z.object({
  approvalStatus: z.enum(['pending', 'approved', 'rejected']).optional(),
  referralStatus: z
    .enum(['new', 'contacted', 'qualified', 'converted', 'declined'])
    .nullable()
    .optional(),
  adminNotes: z.preprocess(
    emptyToUndefined,
    z.string().trim().max(5000).optional().nullable(),
  ),
  decisionMessage: z.preprocess(
    emptyToUndefined,
    z.string().trim().max(2000).optional().nullable(),
  ),
});

export const resendDecisionEmailSchema = z.object({
  decisionMessage: z.preprocess(
    emptyToUndefined,
    z.string().trim().max(2000).optional().nullable(),
  ),
});

export type UpdateSubmissionInput = z.infer<typeof updateSubmissionSchema>;

export const createAdminUserSchema = z.object({
  name: requiredTrimmed(200),
  email: z.string().trim().email().max(255),
  password: z.string().min(6).max(200),
  role: z.enum(['admin', 'candidate']),
  adminRole: z.enum(['super_admin', 'reviewer', 'viewer']).nullable().optional(),
  adminFeatures: z.array(
    z.enum(['testimonial_video', 'linkedin_post', 'referral', 'campus_ambassador']),
  ).default([]),
  phone: optionalTrimmed(50).nullable(),
  university: optionalTrimmed(200).nullable(),
  program: optionalTrimmed(200).nullable(),
  sendVerificationEmail: z.boolean().default(true),
}).superRefine((data, ctx) => {
  if (data.role === 'admin' && !data.adminRole) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['adminRole'],
      message: 'Choose an admin role',
    });
  }
});

export const updateProfileSchema = z.object({
  name: requiredTrimmed(200),
  phone: optionalTrimmed(50),
  university: optionalTrimmed(200),
  program: optionalTrimmed(200),
  branch: optionalTrimmed(200),
  location: optionalTrimmed(200),
  linkedinUrl: optionalUrl,
  githubUrl: optionalUrl,
  profilePhotoUrl: optionalUrl,
  profilePhotoFileName: optionalTrimmed(255),
});

export const profileDirectoryQuerySchema = z.object({
  // 1 = oldest → latest, -1 = latest → oldest.
  reviewOrder: z.enum(PROFILE_REVIEW_ORDERS).default('asc'),
  profileSort: z.enum(PROFILE_DIRECTORY_SORTS).default('score'),
  q: optionalTrimmed(100),
  university: optionalTrimmed(200),
  program: optionalTrimmed(200),
  branch: optionalTrimmed(200),
  location: optionalTrimmed(200),
  role: z.enum(['candidate', 'admin']).optional(),
});

export const createProfileReviewSchema = z.object({
  comment: z.string().trim().min(1, 'Write a short review').max(500),
});

export const profileReactionSchema = z.object({
  reaction: z.enum(['like', 'dislike']),
});

export const updateUserRoleSchema = z.object({
  role: z.enum(['admin', 'candidate']).optional(),
  adminRole: z.enum(['super_admin', 'reviewer', 'viewer']).nullable().optional(),
  adminFeatures: z.array(
    z.enum(['testimonial_video', 'linkedin_post', 'referral', 'campus_ambassador']),
  ).optional(),
}).superRefine((data, ctx) => {
  if (data.role === 'admin' && !data.adminRole) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['adminRole'],
      message: 'Choose an admin role',
    });
  }
  if (
    data.adminRole !== undefined &&
    data.adminRole !== null &&
    data.adminRole !== 'super_admin' &&
    data.adminFeatures?.length === 0
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['adminFeatures'],
      message: 'Choose at least one feature',
    });
  }
});

export const signupSchema = z.object({
  role: z.enum(['admin', 'candidate']),
  name: z.string().trim().min(2).max(200),
  email: z.string().trim().email().max(255),
  password: z.string().min(6).max(200),
  adminCode: z.string().trim().optional(),
  referralCode: z.string().trim().max(100).optional(),
  phone: optionalTrimmed(50),
  university: optionalTrimmed(200),
  program: optionalTrimmed(200),
});

export type SignupInput = z.infer<typeof signupSchema>;

export const loginSchema = z.object({
  role: z.enum(['admin', 'candidate']),
  email: z.string().trim().email().max(255),
  password: z.string().min(1),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const referralLookupSchema = z.object({
  email: z
    .string()
    .trim()
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address')
    .max(255),
});

export const verifyEmailSchema = z.object({
  token: z.string().trim().min(16).max(500),
});

export const resendVerificationSchema = z.object({
  email: z.string().trim().email().max(255),
});

export const requestPasswordResetSchema = z.object({
  email: z.string().trim().email().max(255),
});

export const resetPasswordSchema = z.object({
  email: z.string().trim().email().max(255),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit reset code'),
  password: z.string().min(6).max(200),
});

export const createReportSchema = z.object({
  targetType: z.enum(REPORT_TARGET_TYPES),
  targetId: z.string().trim().uuid('Invalid target id'),
  reason: z.enum(REPORT_REASONS),
  details: optionalTrimmed(1000),
});

export const verifyContentReportSchema = z.object({
  status: z.enum(['valid', 'invalid']),
  adminNotes: optionalTrimmed(2000).nullable(),
});
