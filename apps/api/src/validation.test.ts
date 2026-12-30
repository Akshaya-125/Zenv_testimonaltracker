import { describe, expect, test } from 'bun:test';
import { createSubmissionSchema } from './validation';

const baseTestimonial = {
  studentName: 'Test User',
  studentEmail: 'test@example.com',
  type: 'testimonial_video' as const,
  videoMethod: 'link' as const,
  videoUrl: 'https://example.com/video',
  consentGiven: true as const,
  consentTextVersion: 'v1',
  consentImageUrl: 'https://example.com/consent.png',
  consentTakedownAgreed: true,
};

const baseAmbassador = {
  studentName: 'Campus Lead',
  studentEmail: 'lead@example.com',
  type: 'campus_ambassador' as const,
  ambassadorPassingYear: '2nd' as const,
  ambassadorExpertise: 'Community building',
  ambassadorMotivation: 'I want to help students discover ZenV.',
  ambassadorHelpZenv: 'I will host events and share resources.',
  consentGiven: true as const,
  consentTextVersion: 'v1',
  consentImageUrl: 'https://example.com/consent.png',
  consentTakedownAgreed: true,
};

const baseReferral = {
  studentName: 'Referring User',
  studentEmail: 'referrer@example.com',
  type: 'referral' as const,
  consentGiven: true as const,
  consentTextVersion: 'v1',
};

describe('createSubmissionSchema testimonial_video', () => {
  test('accepts a valid testimonial video submission without internship fields', () => {
    const result = createSubmissionSchema.safeParse(baseTestimonial);
    expect(result.success).toBe(true);
  });

  test('does not require companyName, internshipExperience, or learnedFromInternship', () => {
    const result = createSubmissionSchema.safeParse({
      ...baseTestimonial,
      companyName: '',
      internshipExperience: '',
      learnedFromInternship: '',
    });

    expect(result.success).toBe(true);
  });

  test('still requires video for testimonial submissions', () => {
    const result = createSubmissionSchema.safeParse({
      ...baseTestimonial,
      videoUrl: '',
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path.join('.'));
      expect(paths).toContain('videoUrl');
    }
  });

  test('still requires consent proof and takedown agreement for testimonial submissions', () => {
    const result = createSubmissionSchema.safeParse({
      ...baseTestimonial,
      consentImageUrl: '',
      consentTakedownAgreed: false,
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path.join('.'));
      expect(paths).toContain('consentImageUrl');
      expect(paths).toContain('consentTakedownAgreed');
    }
  });
});

describe('createSubmissionSchema campus_ambassador', () => {
  test('accepts a valid campus ambassador submission', () => {
    const result = createSubmissionSchema.safeParse(baseAmbassador);
    expect(result.success).toBe(true);
  });

  test('requires ambassador-specific fields', () => {
    const result = createSubmissionSchema.safeParse({
      ...baseAmbassador,
      ambassadorPassingYear: undefined,
      ambassadorExpertise: '',
      ambassadorMotivation: '',
      ambassadorHelpZenv: '',
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path.join('.'));
      expect(paths).toContain('ambassadorPassingYear');
      expect(paths).toContain('ambassadorExpertise');
      expect(paths).toContain('ambassadorMotivation');
      expect(paths).toContain('ambassadorHelpZenv');
    }
  });

  test('rejects passing years outside the 1st to 3rd year options', () => {
    const result = createSubmissionSchema.safeParse({
      ...baseAmbassador,
      ambassadorPassingYear: '4th',
    });

    expect(result.success).toBe(false);
  });
});

describe('createSubmissionSchema referral', () => {
  test('requires a referral direction', () => {
    const result = createSubmissionSchema.safeParse(baseReferral);

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((i) => i.path.join('.'))).toContain('referralDirection');
    }
  });

  test('requires referred person fields when referring someone', () => {
    const result = createSubmissionSchema.safeParse({
      ...baseReferral,
      referralDirection: 'refer',
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path.join('.'));
      expect(paths).toContain('referredName');
      expect(paths).toContain('referredEmail');
    }
  });

  test('requires a Referral ID when the candidate was referred', () => {
    const result = createSubmissionSchema.safeParse({
      ...baseReferral,
      referralDirection: 'referred',
      referrerReferralCode: '',
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((i) => i.path.join('.'))).toContain('referrerReferralCode');
    }
  });
});
