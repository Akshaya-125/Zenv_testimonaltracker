import { useEffect, useState, type FormEvent, type ReactElement } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AMBASSADOR_PASSING_YEAR_LABELS,
  AMBASSADOR_PASSING_YEARS,
  CONSENT_TEXT,
  CONSENT_TEXT_VERSION,
  FEATURE_LIMIT_PERIOD_LABELS,
  SUBMISSION_TYPE_LABELS,
  type AmbassadorPassingYear,
  type CandidateFeatureLimit,
  type CandidateFeatureLimitsResponse,
  type SubmissionType,
} from '@zenv/shared';
import { apiFetch, getAuthUser } from '../lib/api';
import { VideoPreview } from '../components/VideoPreview';
import { Skeleton, SkeletonStatus } from '../components/Skeleton';
import {
  clearSubmissionDraft,
  loadSubmissionDraft,
  saveSubmissionDraft,
  type SubmissionDraftData,
} from '../lib/submissionDraft';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_VIDEO_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_VIDEO_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/ogg',
  'video/quicktime',
  'video/x-m4v',
]);

function needsConsentProof(type: SubmissionType): boolean {
  return type !== 'referral' && type !== 'linkedin_post';
}

type FormState = {
  studentName: string;
  studentEmail: string;
  studentPhone: string;
  university: string;
  program: string;
  type: SubmissionType;
  videoMethod: 'link' | 'upload';
  videoUrl: string;
  uploadedVideoUrl: string;
  videoFileName: string;
  videoFile: File | null;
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
  consentGiven: boolean;
  consentTakedownAgreed: boolean;
  consentImageUrl: string;
  consentFileName: string;
  consentFile: File | null;
};

function createInitialForm(): FormState {
  const user = getAuthUser();
  return {
    ...initial,
    studentName: user?.name || '',
    studentEmail: user?.email || '',
    studentPhone: user?.phone || '',
    university: user?.university || '',
    program: user?.program || '',
  };
}

const initial: FormState = {
  studentName: '',
  studentEmail: '',
  studentPhone: '',
  university: '',
  program: '',
  type: 'testimonial_video',
  videoMethod: 'link',
  videoUrl: '',
  uploadedVideoUrl: '',
  videoFileName: '',
  videoFile: null,
  companyName: '',
  internshipExperience: '',
  learnedFromInternship: '',
  testimonialText: '',
  linkedInPostUrl: '',
  referredName: '',
  referredEmail: '',
  referredPhone: '',
  referredUniversity: '',
  referralNotes: '',
  referralDirection: '',
  referrerReferralCode: '',
  ambassadorPassingYear: '',
  ambassadorExpertise: '',
  ambassadorMotivation: '',
  ambassadorHelpZenv: '',
  ambassadorSocialHandle: '',
  consentGiven: false,
  consentTakedownAgreed: false,
  consentImageUrl: '',
  consentFileName: '',
  consentFile: null,
};

function IconVideo() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2.5" y="5" width="13" height="14" rx="2.5" />
      <path d="M15.5 9.5L21.5 6.5V17.5L15.5 14.5" />
    </svg>
  );
}
function IconLinkedIn() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 9v9" /><path d="M6 6.5v.01" /><path d="M10 18v-5.5c0-1.5 1-2.5 2.5-2.5s2.5 1 2.5 2.5V18" /><path d="M10 9v9" />
      <rect x="3" y="3" width="18" height="18" rx="4" />
    </svg>
  );
}
function IconReferral() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 21v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1" />
      <circle cx="9" cy="7" r="3.5" />
      <path d="M19 8v6" /><path d="M22 11h-6" />
    </svg>
  );
}
function IconAmbassador() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 2l2.5 5 5.5.8-4 3.9.9 5.6-4.9-2.6L7.1 17.3 8 11.7 4 7.8 9.5 7z" />
    </svg>
  );
}
function IconCheck() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

const TYPE_META: { type: SubmissionType; desc: string; icon: () => ReactElement }[] = [
  { type: 'testimonial_video', desc: 'Upload a video or share a link to your ZenV testimonial.', icon: IconVideo },
  { type: 'linkedin_post', desc: 'Submit a LinkedIn post you published about ZenV.', icon: IconLinkedIn },
  { type: 'referral', desc: 'They get an auto-generated Referral ID and signup link; they join with their own consent.', icon: IconReferral },
  { type: 'campus_ambassador', desc: 'Apply to represent ZenV on your campus.', icon: IconAmbassador },
];

function LocalVideoPreview({ file }: { file: File }) {
  const [src, setSrc] = useState<string>('');
  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setSrc(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  if (!src) return null;
  return (
    <div className="video-preview compact">
      <div className="video-preview-head">
        <span className="video-preview-dot" aria-hidden="true" />
        Selected video (plays after upload too)
      </div>
      <div className="video-frame video-frame-file">
        <video src={src} controls preload="metadata" playsInline />
      </div>
      <p className="video-link-text">Use the player controls to confirm it plays before submitting.</p>
    </div>
  );
}

export function SubmitPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState<FormState>(() => createInitialForm());
  const [submitting, setSubmitting] = useState(false);
  const [draftNotice, setDraftNotice] = useState<string | null>(null);
  const [featureLimits, setFeatureLimits] = useState<CandidateFeatureLimit[]>([]);
  const [limitsLoading, setLimitsLoading] = useState(true);

  useEffect(() => {
    const user = getAuthUser();
    if (!user) {
      navigate('/signup', { replace: true });
      return;
    }
    const draft = loadSubmissionDraft(user.id);
    if (draft) {
      setForm((prev) => ({ ...prev, ...draft.data }));
      setDraftNotice('Your saved draft was restored.');
    }
  }, [navigate]);

  useEffect(() => {
    void apiFetch<CandidateFeatureLimitsResponse>('/api/candidate/limits')
      .then((data) => setFeatureLimits(data.items))
      .catch(() => {
        // The server still enforces limits; this is only the pre-submit warning.
      })
      .finally(() => setLimitsLoading(false));
  }, []);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [success, setSuccess] = useState<
    | { kind: 'submission'; id: string; consentTimestamp: string }
    | { kind: 'referral'; message: string; emailSent: boolean; referralId?: string; direction: 'refer' | 'referred' }
    | null
  >(null);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function buildDraftData(): SubmissionDraftData {
    return {
      type: form.type,
      videoMethod: form.videoMethod,
      videoUrl: form.videoUrl,
      companyName: form.companyName,
      internshipExperience: form.internshipExperience,
      learnedFromInternship: form.learnedFromInternship,
      testimonialText: form.testimonialText,
      linkedInPostUrl: form.linkedInPostUrl,
      referredName: form.referredName,
      referredEmail: form.referredEmail,
      referredPhone: form.referredPhone,
      referredUniversity: form.referredUniversity,
      referralNotes: form.referralNotes,
      referralDirection: form.referralDirection,
      referrerReferralCode: form.referrerReferralCode,
      ambassadorPassingYear: form.ambassadorPassingYear,
      ambassadorExpertise: form.ambassadorExpertise,
      ambassadorMotivation: form.ambassadorMotivation,
      ambassadorHelpZenv: form.ambassadorHelpZenv,
      ambassadorSocialHandle: form.ambassadorSocialHandle,
      consentTakedownAgreed: form.consentTakedownAgreed,
    };
  }

  function saveDraft(silent?: boolean | unknown) {
    const quiet = silent === true;
    const user = getAuthUser();
    if (!user) return;
    saveSubmissionDraft(user.id, buildDraftData());
    if (!quiet) setDraftNotice('Draft saved. You can leave and continue from where you left off.');
  }

  // Auto-save as the user types so work is not lost if they leave before submitting.
  useEffect(() => {
    const user = getAuthUser();
    if (!user || success) return;
    const timer = window.setTimeout(() => {
      saveSubmissionDraft(user.id, buildDraftData());
    }, 600);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, success]);

  function validate(): string | null {
    const e: Record<string, string[]> = {};
    if (!form.studentName.trim()) e.studentName = ['Your name is required.'];
    if (!form.studentEmail.trim()) e.studentEmail = ['Your email is required.'];
    else if (!EMAIL_REGEX.test(form.studentEmail.trim())) e.studentEmail = ['Enter a valid email address.'];

    if (form.type === 'testimonial_video') {
      if (form.videoMethod === 'link' && !form.videoUrl.trim()) {
        e.videoUrl = ['A video URL is required.'];
      }
      if (form.videoMethod === 'upload' && !form.videoFile && !form.uploadedVideoUrl) {
        e.videoFile = ['Please upload a video.'];
      } else if (form.videoFile && form.videoFile.size > MAX_VIDEO_SIZE_BYTES) {
        e.videoFile = ['Video must be 5 MB or smaller.'];
      }
    }
    if (form.type === 'linkedin_post') {
      if (!form.linkedInPostUrl.trim()) e.linkedInPostUrl = ['A LinkedIn post URL is required.'];
    }
    if (form.type === 'referral') {
      if (!form.referralDirection) {
        e.referralDirection = ['Choose whether you are referring someone or were referred by someone.'];
      } else if (form.referralDirection === 'refer') {
        if (!form.referredName.trim()) e.referredName = ['Referred person name is required.'];
        if (!form.referredEmail.trim()) {
          e.referredEmail = ['A valid email is required to send the referral invite.'];
        } else if (!EMAIL_REGEX.test(form.referredEmail.trim())) {
          e.referredEmail = ['Enter a valid email address.'];
        }
        if (form.referredEmail.trim().toLowerCase() === form.studentEmail.trim().toLowerCase()) {
          e.referredEmail = ['You cannot refer yourself.'];
        }
      } else if (!form.referrerReferralCode.trim()) {
        e.referrerReferralCode = ['Enter the Referral ID of the person who referred you.'];
      }
    }
    if (form.type === 'campus_ambassador') {
      if (!form.ambassadorPassingYear) {
        e.ambassadorPassingYear = ['Please select your passing year.'];
      }
      if (!form.ambassadorExpertise.trim()) {
        e.ambassadorExpertise = ['Please tell us your expertise.'];
      }
      if (!form.ambassadorMotivation.trim()) {
        e.ambassadorMotivation = ['Please share why you want to become a campus ambassador.'];
      }
      if (!form.ambassadorHelpZenv.trim()) {
        e.ambassadorHelpZenv = ['Please tell us how you will help ZenV.'];
      }
    }
    if (!form.consentGiven) e.consentGiven = ['You must provide consent to submit.'];
    if (form.type !== 'referral' && !form.consentTakedownAgreed) {
      e.consentTakedownAgreed = ['You must agree to the upload and takedown terms.'];
    }
    if (needsConsentProof(form.type) && !form.consentFile && !form.consentImageUrl) {
      e.consentFile = ['Upload a screenshot of your consent as proof.'];
    }

    setFieldErrors(e);
    if (Object.keys(e).length > 0) return 'Please fix the highlighted fields and try again.';
    return null;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }
    setSubmitting(true);
    try {
      let uploadedVideoUrl = form.uploadedVideoUrl;
      if (form.videoMethod === 'upload' && form.videoFile && !uploadedVideoUrl) {
        const videoData = new FormData();
        videoData.append('file', form.videoFile);
        const videoRes = await apiFetch<{ url: string; fileName: string }>(
          '/api/uploads/video',
          { method: 'POST', body: videoData },
        );
        uploadedVideoUrl = videoRes.url;
        set('uploadedVideoUrl', videoRes.url);
        set('videoFileName', videoRes.fileName);
      }

      let consentImageUrl = form.consentImageUrl;
      if (needsConsentProof(form.type) && form.consentFile && !consentImageUrl) {
        const consentData = new FormData();
        consentData.append('file', form.consentFile);
        const consentRes = await apiFetch<{ url: string; fileName: string }>(
          '/api/uploads/consent',
          { method: 'POST', body: consentData },
        );
        consentImageUrl = consentRes.url;
        set('consentImageUrl', consentRes.url);
        set('consentFileName', consentRes.fileName);
      }

      const isReferral = form.type === 'referral';
      const payload = {
        studentName: form.studentName.trim(),
        studentEmail: form.studentEmail.trim(),
        studentPhone: form.studentPhone.trim() || undefined,
        university: form.university.trim() || undefined,
        program: form.program.trim() || undefined,
        type: form.type,
        videoMethod: form.videoMethod,
        videoUrl: form.videoMethod === 'link' ? form.videoUrl.trim() || undefined : undefined,
        uploadedVideoUrl: form.videoMethod === 'upload' ? uploadedVideoUrl || undefined : undefined,
        videoFileName: form.videoMethod === 'upload' ? form.videoFileName || undefined : undefined,

        testimonialText: form.testimonialText.trim() || undefined,
        linkedInPostUrl: form.linkedInPostUrl.trim() || undefined,
        referralDirection: form.referralDirection || undefined,
        referredName: form.referralDirection === 'refer' ? form.referredName.trim() || undefined : undefined,
        referredEmail: form.referralDirection === 'refer' ? form.referredEmail.trim() || undefined : undefined,
        referredPhone: form.referralDirection === 'refer' ? form.referredPhone.trim() || undefined : undefined,
        referredUniversity: form.referralDirection === 'refer' ? form.referredUniversity.trim() || undefined : undefined,
        referralNotes: form.referralDirection === 'refer' ? form.referralNotes.trim() || undefined : undefined,
        referrerReferralCode: form.referralDirection === 'referred' ? form.referrerReferralCode.trim() || undefined : undefined,
        ambassadorPassingYear: form.ambassadorPassingYear || undefined,
        ambassadorExpertise: form.ambassadorExpertise.trim() || undefined,
        ambassadorMotivation: form.ambassadorMotivation.trim() || undefined,
        ambassadorHelpZenv: form.ambassadorHelpZenv.trim() || undefined,
        ambassadorSocialHandle: form.ambassadorSocialHandle.trim() || undefined,
        consentGiven: true as const,
        consentTextVersion: CONSENT_TEXT_VERSION,
        consentTakedownAgreed: isReferral ? true : form.consentTakedownAgreed,
        consentImageUrl: needsConsentProof(form.type) ? consentImageUrl || undefined : undefined,
        consentFileName: needsConsentProof(form.type) ? form.consentFileName || undefined : undefined,
      };

      const res = await apiFetch<
        | { id: string; consentTimestamp: string; message: string }
        | { referral: true; created: boolean; emailSent: boolean; referralId: string; direction: 'refer' | 'referred'; message: string }
      >('/api/submissions', { method: 'POST', body: JSON.stringify(payload) });

      if ('referral' in res) {
        setSuccess({
          kind: 'referral',
          message: res.message,
          emailSent: res.emailSent,
          referralId: res.referralId,
          direction: res.direction,
        });
      } else {
        setSuccess({ kind: 'submission', id: res.id, consentTimestamp: res.consentTimestamp });
      }
      setForm(createInitialForm());
      setFieldErrors({});
      const user = getAuthUser();
      if (user) clearSubmissionDraft(user.id);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      if (err?.details?.fieldErrors) {
        setFieldErrors(err.details.fieldErrors);
      }
      setError(err?.message || 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  function resetForAnother() {
    setSuccess(null);
    setError(null);
    setFieldErrors({});
    const user = getAuthUser();
    if (user) clearSubmissionDraft(user.id);
    setForm(createInitialForm());
  }

  if (success) {
    return (
      <div className="container">
        <div className="card" style={{ maxWidth: 760, margin: '24px auto 0' }}>
          <div className="success-panel">
            <div className="success-icon" aria-hidden="true">
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                <polyline points="22 4 12 14.01 9 11.01" />
              </svg>
            </div>
            <h1 className="success-title">
              {success.kind === 'referral'
                ? success.direction === 'referred' ? 'Referral details saved' : 'Referral invite sent'
                : 'Submission received'}
            </h1>
            {success.kind === 'referral' ? (
              <>
                <p className="success-text">{success.message}</p>
                <div className="success-details">
                  {success.direction === 'refer' && (
                    <div className="success-detail-row">
                      <span>Invite email</span>
                      <span>{success.emailSent ? 'Sent' : 'Dev mode / already active'}</span>
                    </div>
                  )}
                  {success.referralId && (
                    <div className="success-detail-row">
                      <span>{success.direction === 'referred' ? 'Referral ID' : 'Auto-generated Referral ID'}</span>
                      <span className="mono">{success.referralId}</span>
                    </div>
                  )}
                  {success.direction === 'refer' && (
                    <p className="section-note">
                      The referred person will sign up themselves. ZenV does not post or sign up on their behalf.
                    </p>
                  )}
                </div>
              </>
            ) : (
              <>
                <p className="success-text">
                  Thank you for contributing to the ZenV pilot. Your submission has been recorded along with your consent. The ZenV team will review it shortly.
                </p>
                <div className="success-details">
                  <div className="success-detail-row">
                    <span>Submission ID</span>
                    <span className="mono">{success.id}</span>
                  </div>
                  <div className="success-detail-row">
                    <span>Consent recorded at</span>
                    <span>{new Date(success.consentTimestamp).toLocaleString()}</span>
                  </div>
                </div>
              </>
            )}
            <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-primary" onClick={resetForAnother}>
                Submit another contribution
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => navigate(getAuthUser()?.role === 'admin' ? '/admin' : '/candidate')}>
                Go to dashboard
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const fe = (name: string) => fieldErrors[name]?.[0];
  const selectedLimit = featureLimits.find((item) => item.feature === form.type);
  const limitWarning =
    selectedLimit?.limitReached &&
    !(form.type === 'referral' && form.referralDirection !== 'refer')
      ? selectedLimit
      : null;
  const limitPeriodText =
    limitWarning && limitWarning.periodCount === 1
      ? limitWarning.period
      : limitWarning
        ? FEATURE_LIMIT_PERIOD_LABELS[limitWarning.period].toLowerCase()
        : '';

  return (
    <div className="container">
      <div className="page-header page-header-narrow">
        <p className="page-kicker">ZenV Pilot Program</p>
        <h1 className="page-title">Share your pilot contribution</h1>
        <p className="page-lead">
          Submit a testimonial video, LinkedIn post, referral, or campus ambassador sign-up. Every submission records your consent so ZenV can measure the pilot's real impact.
        </p>
      </div>

      <div className="card form-card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Submission form</h2>
            <p className="card-desc">Fields marked with * are required. Your information is used only for pilot evaluation and follow-up.</p>
          </div>
        </div>
        <div className="card-body">
          {error && <div className="alert alert-error" role="alert">{error}</div>}
          {draftNotice && <div className="alert alert-success" role="status">{draftNotice}</div>}
          {limitsLoading && (
            <div aria-busy="true" style={{ marginBottom: 18 }}>
              <SkeletonStatus label="Checking submission limits" />
              <Skeleton radius={10} height={46} width="100%" />
            </div>
          )}
          {limitWarning && (
            <div className="alert alert-error" role="alert">
              You have reached your limit of {limitWarning.limitCount} {SUBMISSION_TYPE_LABELS[limitWarning.feature].toLowerCase()} submissions
              for the last {limitWarning.periodCount} {limitPeriodText}.
              {limitWarning.usage} have already been used.
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            {/* Type */}
            <div className="form-section">
              <h3 className="form-section-title">What are you submitting? <span style={{ color: 'var(--danger)' }}>*</span></h3>
              <p className="form-section-desc">Choose the type of contribution. The form will show the relevant fields.</p>
              <div className="type-grid">
                {TYPE_META.map(({ type, desc, icon: Icon }) => (
                  <button
                    key={type}
                    type="button"
                    className={'type-card' + (form.type === type ? ' selected' : '')}
                    onClick={() => set('type', type)}
                    aria-pressed={form.type === type}
                  >
                    <span className="type-check" aria-hidden="true">
                      {form.type === type && <IconCheck />}
                    </span>
                    <span className="type-icon"><Icon /></span>
                    <span className="type-card-title">{SUBMISSION_TYPE_LABELS[type]}</span>
                    <span className="type-card-desc">{desc}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Type-specific */}
            <div className="form-section">
              <h3 className="form-section-title">{SUBMISSION_TYPE_LABELS[form.type]} details</h3>
              <p className="form-section-desc">
                {form.type === 'testimonial_video' && 'Share your video by link or upload, and add an optional note about your experience.'}
                {form.type === 'linkedin_post' && 'Share the link to the LinkedIn post you published.'}
                {form.type === 'referral' && 'Enter their name and email. We will email them a signup link; they will join by signing up themselves.'}
                {form.type === 'campus_ambassador' && 'Open to 1st-3rd year students. Tell us your passing year, expertise, why you want to become an ambassador, and how you will help ZenV.'}
              </p>

              {form.type === 'testimonial_video' && (
                <div className="field-grid">
                  <div className="field full">
                    <span className="label">Video method <span style={{ color: 'var(--danger)' }}>*</span></span>
                    <div className="method-switch" role="group" aria-label="Video method">
                      <button
                        type="button"
                        className={'method-btn' + (form.videoMethod === 'link' ? ' selected' : '')}
                        onClick={() => set('videoMethod', 'link')}
                        aria-pressed={form.videoMethod === 'link'}
                      >
                        Paste link
                      </button>
                      <button
                        type="button"
                        className={'method-btn' + (form.videoMethod === 'upload' ? ' selected' : '')}
                        onClick={() => set('videoMethod', 'upload')}
                        aria-pressed={form.videoMethod === 'upload'}
                      >
                        Upload video
                      </button>
                    </div>
                  </div>

                  {form.videoMethod === 'link' ? (
                    <div className="field full">
                      <label className="label" htmlFor="videoUrl">Video URL <span style={{ color: 'var(--danger)' }}>*</span></label>
                      <input id="videoUrl" className="input" type="url" value={form.videoUrl} onChange={(e) => set('videoUrl', e.target.value)} placeholder="https://..." />
                      {fe('videoUrl') && <p className="field-error">{fe('videoUrl')}</p>}
                      <p className="field-hint">Use a link ZenV can access (e.g. YouTube, Loom).</p>
                      <VideoPreview url={form.videoUrl} compact />
                    </div>
                  ) : (
                    <div className="field full">
                      <label className="label" htmlFor="videoFile">Upload testimonial video <span style={{ color: 'var(--danger)' }}>*</span></label>
                      <input
                        id="videoFile"
                        className="input file-input"
                        type="file"
                        accept="video/mp4,video/webm,video/ogg,video/quicktime,video/x-m4v"
                        onChange={(e) => {
                          const file = e.target.files?.[0] || null;
                          if (file && !ALLOWED_VIDEO_TYPES.has(file.type)) {
                            set('videoFile', null);
                            set('videoFileName', '');
                            set('uploadedVideoUrl', '');
                            setFieldErrors((prev) => ({
                              ...prev,
                              videoFile: ['Choose a supported video file.'],
                            }));
                            e.target.value = '';
                            return;
                          }
                          if (file && file.size > MAX_VIDEO_SIZE_BYTES) {
                            set('videoFile', null);
                            set('videoFileName', '');
                            set('uploadedVideoUrl', '');
                            setFieldErrors((prev) => ({
                              ...prev,
                              videoFile: ['Video must be 5 MB or smaller.'],
                            }));
                            e.target.value = '';
                            return;
                          }
                          set('videoFile', file);
                          if (file) set('videoFileName', file.name);
                          set('uploadedVideoUrl', '');
                        }}
                      />
                      <p className="field-hint">MP4, WebM, OGG or MOV. Maximum file size: 5 MB.</p>
                      {form.videoFileName && <p className="field-hint">Selected: {form.videoFileName}</p>}
                      {fe('videoFile') && <p className="field-error">{fe('videoFile')}</p>}
                      {fe('uploadedVideoUrl') && <p className="field-error">{fe('uploadedVideoUrl')}</p>}
                      {form.videoFile && !form.uploadedVideoUrl && <LocalVideoPreview file={form.videoFile} />}
                      {form.uploadedVideoUrl && <VideoPreview url={form.uploadedVideoUrl} compact />}
                    </div>
                  )}


                  <div className="field full">
                    <label className="label" htmlFor="testimonialText">What is your testimonial about? <span className="label-optional">(optional)</span></label>
                    <textarea id="testimonialText" className="textarea" value={form.testimonialText} onChange={(e) => set('testimonialText', e.target.value)} placeholder="A short note about your experience with ZenV..." />
                    {fe('testimonialText') && <p className="field-error">{fe('testimonialText')}</p>}
                  </div>
                </div>
              )}

              {form.type === 'linkedin_post' && (
                <div className="field-grid">
                  <div className="field full">
                    <label className="label" htmlFor="linkedInPostUrl">LinkedIn post URL <span style={{ color: 'var(--danger)' }}>*</span></label>
                    <input id="linkedInPostUrl" className="input" type="url" value={form.linkedInPostUrl} onChange={(e) => set('linkedInPostUrl', e.target.value)} placeholder="https://www.linkedin.com/posts/..." />
                    {fe('linkedInPostUrl') && <p className="field-error">{fe('linkedInPostUrl')}</p>}
                  </div>
                </div>
              )}

              {form.type === 'referral' && (
                <div className="field-grid">
                  <div className="field full">
                    <span className="label">What do you want to do? <span style={{ color: 'var(--danger)' }}>*</span></span>
                    <div className="role-grid">
                      <button
                        type="button"
                        className={'role-card' + (form.referralDirection === 'refer' ? ' selected' : '')}
                        aria-pressed={form.referralDirection === 'refer'}
                        onClick={() => set('referralDirection', 'refer')}
                      >
                        <span className="role-card-title">Refer someone</span>
                        <span className="role-card-desc">Send a signup link to a person you want to refer.</span>
                      </button>
                      <button
                        type="button"
                        className={'role-card' + (form.referralDirection === 'referred' ? ' selected' : '')}
                        aria-pressed={form.referralDirection === 'referred'}
                        onClick={() => set('referralDirection', 'referred')}
                      >
                        <span className="role-card-title">I was referred by someone</span>
                        <span className="role-card-desc">Enter the Referral ID from the person who referred you.</span>
                      </button>
                    </div>
                    {fe('referralDirection') && <p className="field-error">{fe('referralDirection')}</p>}
                  </div>
                  {form.referralDirection === 'refer' && (
                    <>
                      <div className="field">
                        <label className="label" htmlFor="referredName">Person you are referring <span style={{ color: 'var(--danger)' }}>*</span></label>
                        <input id="referredName" className="input" value={form.referredName} onChange={(e) => set('referredName', e.target.value)} placeholder="Their full name" />
                        {fe('referredName') && <p className="field-error">{fe('referredName')}</p>}
                      </div>
                      <div className="field">
                        <label className="label" htmlFor="referredUniversity">Their university / college <span className="label-optional">(optional)</span></label>
                        <input id="referredUniversity" className="input" value={form.referredUniversity} onChange={(e) => set('referredUniversity', e.target.value)} placeholder="Their institution" />
                      </div>
                      <div className="field">
                        <label className="label" htmlFor="referredEmail">Their email <span style={{ color: 'var(--danger)' }}>*</span></label>
                        <input
                          id="referredEmail"
                          className="input"
                          type="email"
                          value={form.referredEmail}
                          onChange={(e) => set('referredEmail', e.target.value)}
                          onBlur={() => {
                            const email = form.referredEmail.trim();
                            setFieldErrors((prev) => ({
                              ...prev,
                              referredEmail:
                                email && !EMAIL_REGEX.test(email)
                                  ? ['Enter a valid email address.']
                                  : [],
                            }));
                          }}
                          placeholder="friend@example.com"
                        />
                        {fe('referredEmail') && <p className="field-error">{fe('referredEmail')}</p>}
                        <p className="field-hint">We'll email them a signup link. They join only by signing up themselves.</p>
                      </div>
                      <div className="field">
                        <label className="label" htmlFor="referredPhone">Their phone <span className="label-optional">(optional)</span></label>
                        <input id="referredPhone" className="input" type="tel" value={form.referredPhone} onChange={(e) => set('referredPhone', e.target.value)} placeholder="+91..." />
                      </div>
                      <div className="field full">
                        <label className="label" htmlFor="referralNotes">Why are you referring them? <span className="label-optional">(optional)</span></label>
                        <textarea id="referralNotes" className="textarea" value={form.referralNotes} onChange={(e) => set('referralNotes', e.target.value)} placeholder="A short note to help ZenV follow up..." style={{ minHeight: 100 }} />
                      </div>
                    </>
                  )}
                  {form.referralDirection === 'referred' && (
                    <div className="field full">
                      <label className="label" htmlFor="referrerReferralCode">Their Referral ID <span style={{ color: 'var(--danger)' }}>*</span></label>
                      <input
                        id="referrerReferralCode"
                        className="input mono"
                        value={form.referrerReferralCode}
                        onChange={(e) => set('referrerReferralCode', e.target.value)}
                        placeholder="e.g. ZENV-XXXXXX"
                      />
                      {fe('referrerReferralCode') && <p className="field-error">{fe('referrerReferralCode')}</p>}
                      <p className="field-hint">Enter the Referral ID from the person who referred you.</p>
                    </div>
                  )}
                </div>
              )}

              {form.type === 'campus_ambassador' && (
                <div className="field-grid">
                  <div className="field">
                    <label className="label" htmlFor="ambassadorPassingYear">Passing year / current study year <span style={{ color: 'var(--danger)' }}>*</span></label>
                    <select
                      id="ambassadorPassingYear"
                      className="select"
                      value={form.ambassadorPassingYear}
                      onChange={(e) => set('ambassadorPassingYear', e.target.value as AmbassadorPassingYear | '')}
                    >
                      <option value="">Select year</option>
                      {AMBASSADOR_PASSING_YEARS.map((year) => (
                        <option key={year} value={year}>{AMBASSADOR_PASSING_YEAR_LABELS[year]}</option>
                      ))}
                    </select>
                    {fe('ambassadorPassingYear') && <p className="field-error">{fe('ambassadorPassingYear')}</p>}
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="ambassadorSocialHandle">Social profile or handle <span className="label-optional">(optional)</span></label>
                    <input id="ambassadorSocialHandle" className="input" value={form.ambassadorSocialHandle} onChange={(e) => set('ambassadorSocialHandle', e.target.value)} placeholder="LinkedIn / Instagram / X handle or URL" />
                  </div>
                  <div className="field full">
                    <label className="label" htmlFor="ambassadorExpertise">What is your expertise? <span style={{ color: 'var(--danger)' }}>*</span></label>
                    <textarea id="ambassadorExpertise" className="textarea" value={form.ambassadorExpertise} onChange={(e) => set('ambassadorExpertise', e.target.value)} placeholder="Tell us your skills, strengths, or areas of experience." />
                    {fe('ambassadorExpertise') && <p className="field-error">{fe('ambassadorExpertise')}</p>}
                  </div>
                  <div className="field full">
                    <label className="label" htmlFor="ambassadorMotivation">Why do you want to become a ZenV campus ambassador? <span style={{ color: 'var(--danger)' }}>*</span></label>
                    <textarea id="ambassadorMotivation" className="textarea" value={form.ambassadorMotivation} onChange={(e) => set('ambassadorMotivation', e.target.value)} placeholder="Tell us what motivates you to represent ZenV on campus..." />
                    {fe('ambassadorMotivation') && <p className="field-error">{fe('ambassadorMotivation')}</p>}
                  </div>
                  <div className="field full">
                    <label className="label" htmlFor="ambassadorHelpZenv">How will you help ZenV? <span style={{ color: 'var(--danger)' }}>*</span></label>
                    <textarea id="ambassadorHelpZenv" className="textarea" value={form.ambassadorHelpZenv} onChange={(e) => set('ambassadorHelpZenv', e.target.value)} placeholder="Share your plan for events, referrals, content, or campus outreach." />
                    {fe('ambassadorHelpZenv') && <p className="field-error">{fe('ambassadorHelpZenv')}</p>}
                  </div>
                </div>
              )}
            </div>

            {/* Consent */}
            <div className="form-section">
              <h3 className="form-section-title">Consent <span style={{ color: 'var(--danger)' }}>*</span></h3>
              <p className="form-section-desc">We record your consent with every submission. Please read and confirm.</p>
              <div className="consent-block">
                <label className="consent-label">
                  <input
                    type="checkbox"
                    className="consent-checkbox"
                    checked={form.consentGiven}
                    onChange={(e) => set('consentGiven', e.target.checked)}
                    required
                  />
                  <span className="consent-text">
                    <strong>I agree.</strong> {CONSENT_TEXT}
                  </span>
                </label>
                <p className="consent-meta">Consent version: {CONSENT_TEXT_VERSION}. A timestamp and record of this consent will be stored with your submission.</p>
              </div>
              {fe('consentGiven') && <p className="field-error" style={{ marginTop: 10 }}>{fe('consentGiven')}</p>}
            </div>

            {/* Consent proof is not required for LinkedIn posts or referral invites. */}
            {needsConsentProof(form.type) && (
              <div className="form-section">
                <h3 className="form-section-title">Consent proof <span style={{ color: 'var(--danger)' }}>*</span></h3>
                <p className="form-section-desc">Upload a screenshot of your consent so ZenV has proof of what you agreed to.</p>
                <div className="field-grid">
                  <div className="field full">
                    <label className="label" htmlFor="consentFile">Consent image / screenshot <span style={{ color: 'var(--danger)' }}>*</span></label>
                    <input
                      id="consentFile"
                      className="input file-input"
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif,application/pdf"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        set('consentFile', file);
                        if (file) set('consentFileName', file.name);
                        set('consentImageUrl', '');
                      }}
                    />
                    <p className="field-hint">PNG, JPG, WEBP, GIF, or PDF. Stored locally on the API server.</p>
                    {form.consentFileName && <p className="field-hint">Selected: {form.consentFileName}</p>}
                    {fe('consentFile') && <p className="field-error">{fe('consentFile')}</p>}
                    {form.consentImageUrl && (
                      <div className="consent-proof-preview">
                        <img src={form.consentImageUrl} alt="Uploaded consent proof preview" />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Publication terms are required for all submissions except referral invites. */}
            {form.type !== 'referral' && (
              <div className="form-section">
                <h3 className="form-section-title">Publication terms <span style={{ color: 'var(--danger)' }}>*</span></h3>
                <div className="field-grid">
                  <div className="field full">
                    <label className="consent-label" style={{ padding: 16, border: '1px solid #D7E5E1', borderRadius: 10, background: '#F7FAF9' }}>
                      <input
                        type="checkbox"
                        className="consent-checkbox"
                        checked={form.consentTakedownAgreed}
                        onChange={(e) => set('consentTakedownAgreed', e.target.checked)}
                        required
                      />
                      <span className="consent-text">
                        <strong>I authorize ZenV to upload/publish on my behalf.</strong> I understand that if I violate the terms or community rules, ZenV can take down my posts and/or revoke my access at any time.
                      </span>
                    </label>
                    {fe('consentTakedownAgreed') && <p className="field-error">{fe('consentTakedownAgreed')}</p>}
                  </div>
                </div>
              </div>
            )}

            <div className="form-actions">
              <button type="button" className="btn btn-secondary" onClick={() => saveDraft()}>
                Save draft
              </button>
              <button type="submit" className="btn btn-primary" disabled={submitting || !!limitWarning || limitsLoading}>
                {submitting ? 'Submitting...' : 'Submit contribution'}
              </button>
              <span className="form-actions-note">By submitting, your consent record will be saved.</span>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
