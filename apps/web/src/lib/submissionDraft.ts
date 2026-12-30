import type { AmbassadorPassingYear, SubmissionType } from '@zenv/shared';

export type SubmissionDraftData = {
  type: SubmissionType;
  videoMethod: 'link' | 'upload';
  videoUrl: string;
  companyName: string;
  internshipExperience: string;
  learnedFromInternship: string;
  testimonialText: string;
  linkedInPostUrl: string;
  referredName: string;
  referredEmail: string;
  referredPhone: string;
  referredUniversity: string;
  referralNotes: string;
  referralDirection: '' | 'refer' | 'referred';
  referrerReferralCode: string;
  ambassadorPassingYear: AmbassadorPassingYear | '';
  ambassadorExpertise: string;
  ambassadorMotivation: string;
  ambassadorHelpZenv: string;
  ambassadorSocialHandle: string;
  consentTakedownAgreed: boolean;
};

export type SubmissionDraft = {
  updatedAt: string;
  data: SubmissionDraftData;
};

function draftKey(userId: string): string {
  return `zenv-submission-draft:${userId}`;
}

export function loadSubmissionDraft(userId: string): SubmissionDraft | null {
  const raw = localStorage.getItem(draftKey(userId));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SubmissionDraft;
  } catch {
    localStorage.removeItem(draftKey(userId));
    return null;
  }
}

export function saveSubmissionDraft(userId: string, data: SubmissionDraftData): void {
  localStorage.setItem(
    draftKey(userId),
    JSON.stringify({ updatedAt: new Date().toISOString(), data }),
  );
}

export function clearSubmissionDraft(userId: string): void {
  localStorage.removeItem(draftKey(userId));
}
