import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  SUBMISSION_TYPE_LABELS,
  type AdminStats,
  type SubmissionType,
  type ApprovalStatus,
} from '@zenv/shared';
import { adminFetch, clearAuth, getAuthUser, getToken } from '../lib/api';
import { apiCacheKey, invalidateClientCache, peekClientCache } from '../lib/clientCache';
import { formatDateShort } from '../lib/format';
import { FaqSection } from '../components/FaqSection';
import { Skeleton, SkeletonTableRows } from '../components/Skeleton';
import {
  CandidateNotificationsSkeleton,
  CandidateReferralsSkeleton,
  CandidateTimelineSkeleton,
} from '../components/Skeletons';
// (draft banner removed; submissions auto-save from the submit form)

type CandidateSubmission = {
  id: string;
  type: SubmissionType;
  approvalStatus: ApprovalStatus;
  createdAt: string;
  updatedAt: string;
  decisionEmailStatus?: 'sent' | 'failed' | null;
  decisionEmailSentAt?: string | null;
  referredName?: string | null;
  videoUrl?: string | null;
  linkedInPostUrl?: string | null;
  university?: string | null;
  consent?: {
    consentGiven: boolean;
    consentText: string;
    consentTextVersion: string;
    consentTimestamp: string;
  } | null;
};

type CandidateStats = {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  referrals: number;
  convertedReferrals: number;
};

type CandidateNotification = {
  id: string;
  kind: string;
  title: string;
  message: string;
  createdAt: string;
  href: string;
};

type CandidateReferral = {
  id: string;
  code: string;
  referredName: string;
  referredTo: string;
  expiresAt: string;
  emailSentAt: string | null;
  usedAt: string | null;
  createdAt: string;
  status: 'signed_up' | 'expired' | 'email_sent' | 'pending';
};

type CandidateTab = 'overview' | 'notifications';

export function CandidateDashboardPage() {
  const navigate = useNavigate();
  const user = getAuthUser();
  const [activeTab, setActiveTab] = useState<CandidateTab>('overview');
  const [showProfileProgress, setShowProfileProgress] = useState(false);
  const [stats, setStats] = useState<CandidateStats | null>(
    () => peekClientCache<CandidateStats>(apiCacheKey('/api/candidate/stats', getToken())) ?? null,
  );
  const [items, setItems] = useState<CandidateSubmission[]>(
    () =>
      peekClientCache<{ items: CandidateSubmission[] }>(
        apiCacheKey('/api/candidate/submissions', getToken()),
      )?.items ?? [],
  );
  const [notifications, setNotifications] = useState<CandidateNotification[]>(
    () =>
      peekClientCache<{ items: CandidateNotification[] }>(
        apiCacheKey('/api/candidate/notifications', getToken()),
      )?.items ?? [],
  );
  const [referrals, setReferrals] = useState<CandidateReferral[]>(
    () =>
      peekClientCache<{ items: CandidateReferral[] }>(
        apiCacheKey('/api/candidate/referrals', getToken()),
      )?.items ?? [],
  );
  const [notificationReadAt, setNotificationReadAt] = useState(0);
  const [resendingReferralId, setResendingReferralId] = useState<string | null>(null);
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<string | null>(null);
  const [loading, setLoading] = useState(
    () => !peekClientCache(apiCacheKey('/api/candidate/stats', getToken())),
  );
  const [error, setError] = useState<string | null>(null);

  const profileItems = [
    { label: 'Profile photo', complete: !!user?.profilePhotoUrl },
    { label: 'Phone number', complete: !!user?.phone },
    { label: 'University', complete: !!user?.university },
    { label: 'Program', complete: !!user?.program },
    { label: 'Branch', complete: !!user?.branch },
    { label: 'Location', complete: !!user?.location },
    { label: 'LinkedIn profile', complete: !!user?.linkedinUrl },
    { label: 'GitHub profile', complete: !!user?.githubUrl },
    { label: 'Email verified', complete: !!user?.emailVerifiedAt },
  ];
  const completedProfileItems = profileItems.filter((item) => item.complete).length;
  const profileCompletion = Math.round((completedProfileItems / profileItems.length) * 100);
  const missingProfileItems = profileItems.filter((item) => !item.complete);

  useEffect(() => {
    if (!user) {
      navigate('/login', { replace: true });
      return;
    }
    if (user.role !== 'candidate') {
      navigate(user.role === 'admin' ? '/admin' : '/login', { replace: true });
      return;
    }
    const readAt = Number(localStorage.getItem(`zenv-notifications-read:${user.id}`) || 0);
    setNotificationReadAt(readAt);
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  async function load(force = false) {
    if (force) invalidateClientCache('api:');
    const hasCachedAll = Boolean(
      peekClientCache(apiCacheKey('/api/candidate/stats', getToken())) &&
        peekClientCache(apiCacheKey('/api/candidate/submissions', getToken())) &&
        peekClientCache(apiCacheKey('/api/candidate/notifications', getToken())) &&
        peekClientCache(apiCacheKey('/api/candidate/referrals', getToken())),
    );
    if (hasCachedAll) setLoading(false);
    else setLoading(true);
    setError(null);
    try {
      const [statsRes, listRes, notificationsRes, referralsRes] = await Promise.all([
        adminFetch<CandidateStats>('/api/candidate/stats'),
        adminFetch<{ items: CandidateSubmission[] }>('/api/candidate/submissions'),
        adminFetch<{ items: CandidateNotification[] }>('/api/candidate/notifications'),
        adminFetch<{ items: CandidateReferral[] }>('/api/candidate/referrals'),
      ]);
      setStats(statsRes);
      setItems(listRes.items);
      setSelectedSubmissionId((current) =>
        current && listRes.items.some((item) => item.id === current)
          ? current
          : listRes.items[0]?.id ?? null,
      );
      setNotifications(notificationsRes.items);
      setReferrals(referralsRes.items);
    } catch (err: any) {
      if (err?.status === 401) {
        clearAuth();
        navigate('/login', { replace: true });
        return;
      }
      setError(err?.message || 'Failed to load your submissions.');
    } finally {
      setLoading(false);
    }
  }

  function logout() {
    clearAuth();
    navigate('/login', { replace: true });
  }

  function markNotificationsRead() {
    if (!user) return;
    const now = Date.now();
    localStorage.setItem(`zenv-notifications-read:${user.id}`, String(now));
    setNotificationReadAt(now);
  }

  async function resendReferral(id: string) {
    setResendingReferralId(id);
    setError(null);
    try {
      await adminFetch(`/api/candidate/referrals/${id}/resend`, { method: 'POST' });
      await load();
    } catch (err: any) {
      setError(err?.message || 'Could not resend the referral email.');
    } finally {
      setResendingReferralId(null);
    }
  }

  const selectedSubmission =
    items.find((item) => item.id === selectedSubmissionId) ?? items[0] ?? null;

  const timelineSteps = selectedSubmission
    ? [
        {
          label: 'Submitted',
          detail: `Submitted ${formatDateShort(selectedSubmission.createdAt)}`,
          complete: true,
          active: false,
        },
        {
          label: 'Under review',
          detail:
            selectedSubmission.approvalStatus === 'pending'
              ? 'The ZenV team is reviewing your contribution.'
              : `Review completed ${formatDateShort(selectedSubmission.updatedAt)}`,
          complete: selectedSubmission.approvalStatus !== 'pending',
          active: selectedSubmission.approvalStatus === 'pending',
        },
        {
          label: 'Decision',
          detail:
            selectedSubmission.approvalStatus === 'pending'
              ? 'Waiting for an approval or rejection decision.'
              : selectedSubmission.approvalStatus === 'approved'
                ? 'Your contribution was approved.'
                : 'Your contribution was rejected.',
          complete: selectedSubmission.approvalStatus !== 'pending',
          active: false,
        },
        {
          label: 'Decision email',
          detail:
            selectedSubmission.decisionEmailStatus === 'sent'
              ? `Email sent ${formatDateShort(selectedSubmission.decisionEmailSentAt ?? selectedSubmission.updatedAt)}`
              : selectedSubmission.decisionEmailStatus === 'failed'
                ? 'Email delivery failed. The ZenV team can resend it.'
                : selectedSubmission.approvalStatus === 'pending'
                  ? 'Email will be sent after a decision.'
                  : 'Decision email has not been sent yet.',
          complete: selectedSubmission.decisionEmailStatus === 'sent',
          active: selectedSubmission.approvalStatus !== 'pending' && !selectedSubmission.decisionEmailStatus,
        },
      ]
    : [];

  const unreadCount = notifications.filter((n) => new Date(n.createdAt).getTime() > notificationReadAt).length;

  return (
    <div className="container">
      <div className="page-header page-header-row">
        <div>
          <p className="page-kicker">Candidate Portal</p>
          <h1 className="page-title">Welcome back{user?.name ? `, ${user.name}` : ''}</h1>
          <p className="page-lead">
            Manage your profile, track submissions, and stay updated on your pilot activity.
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate(`/candidate/${user?.id}`)}>Share profile</button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowProfileProgress((v) => !v)}>Profile</button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('/submit')}>New submission</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={logout}>Sign out</button>
        </div>
      </div>

      {showProfileProgress && (
        <div className="card candidate-profile-progress-card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Profile progress</h2>
              <p className="card-desc">Complete your profile to help the ZenV team know you better.</p>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowProfileProgress(false)}>Close</button>
          </div>
          <div className="candidate-profile-progress-body">
            <div className="candidate-progress-ring" style={{ ['--progress' as any]: profileCompletion }} aria-label={`Profile ${profileCompletion}% complete`} role="img">
              <div className="candidate-progress-ring-inner">
                <strong>{profileCompletion}%</strong>
                <span>Complete</span>
              </div>
            </div>
            <div className="candidate-profile-progress-info">
              <p className="candidate-profile-progress-summary">
                {profileCompletion === 100
                  ? 'Your profile is complete.'
                  : `${completedProfileItems} of ${profileItems.length} items complete. Add ${missingProfileItems.slice(0, 3).map((item) => item.label.toLowerCase()).join(', ')}${missingProfileItems.length > 3 ? '...' : ''}.`}
              </p>
              <div className="candidate-completion-checklist">
                {profileItems.map((item) => (
                  <span key={item.label} className={item.complete ? 'complete' : ''}>
                    <span aria-hidden="true">{item.complete ? '?' : '?'}</span>
                    {item.label}
                  </span>
                ))}
              </div>
              <div style={{ marginTop: 14 }}>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('/profile')}>
                  {profileCompletion === 100 ? 'Edit profile' : 'Complete profile'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="candidate-tabs" role="tablist" aria-label="Candidate dashboard sections">
        <button type="button" role="tab" aria-selected={activeTab === 'overview'} className={`candidate-tab${activeTab === 'overview' ? ' active' : ''}`} onClick={() => setActiveTab('overview')}>
          Overview
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'notifications'} className={`candidate-tab${activeTab === 'notifications' ? ' active' : ''}`} onClick={() => setActiveTab('notifications')}>
          Notifications{unreadCount > 0 ? <span className="candidate-tab-count">{unreadCount}</span> : null}
        </button>
      </div>

      {activeTab === 'notifications' && (
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Notifications</h2>
              <p className="card-desc">Updates from submissions, referrals, and profile reviews.</p>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={markNotificationsRead}>
              Mark all read
            </button>
          </div>
          <div className="candidate-notification-list candidate-notification-list-full">
            {loading && notifications.length === 0 ? (
              <CandidateNotificationsSkeleton />
            ) : notifications.length === 0 ? (
              <div className="empty-state">
                <p className="empty-title">No notifications</p>
                <p className="empty-text">You're all caught up. Updates will appear here.</p>
              </div>
            ) : notifications.map((notification) => {
              const unread = new Date(notification.createdAt).getTime() > notificationReadAt;
              return (
                <button
                  type="button"
                  key={notification.id}
                  className={'candidate-notification' + (unread ? ' unread' : '')}
                  onClick={() => navigate(notification.href)}
                >
                  <strong>{notification.title}</strong>
                  <span>{notification.message}</span>
                  <small>{formatDateShort(notification.createdAt)}</small>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === 'overview' && (<>
      <div className="stats-grid">
        <div className="stat-card accent" aria-busy={!stats && loading}>
          <span className="stat-label">Total submissions</span>
          <div className="stat-value">
            {stats ? stats.total : loading ? <Skeleton height={32} width={58} /> : '?'}
          </div>
          <div className="stat-meta">Your pilot contributions</div>
        </div>
        <div className="stat-card" aria-busy={!stats && loading}>
          <span className="stat-label">Pending review</span>
          <div className="stat-value">
            {stats ? stats.pending : loading ? <Skeleton height={32} width={58} /> : '?'}
          </div>
          <div className="stat-meta">
            {stats
              ? `${stats.approved} approved ? ${stats.rejected} rejected`
              : loading
                ? <Skeleton height={13} width="84%" />
                : '?'}
          </div>
        </div>
        <div className="stat-card" aria-busy={!stats && loading}>
          <span className="stat-label">Referrals</span>
          <div className="stat-value">
            {stats ? stats.referrals : loading ? <Skeleton height={32} width={58} /> : '?'}
          </div>
          <div className="stat-meta">
            {stats
              ? `${stats.convertedReferrals} converted`
              : loading
                ? <Skeleton height={13} width="66%" />
                : '?'}
          </div>
        </div>
        <div className="stat-card">
          <span className="stat-label">Account</span>
          <div className="stat-value" style={{ fontSize: '1rem', fontFamily: 'DM Sans, sans-serif', fontWeight: 600 }}>
            {user?.role === 'admin' ? 'Admin' : 'Candidate'}
          </div>
          {user?.isCampusAmbassador && (
            <div style={{ marginTop: 6 }}>
              <span className="badge badge-ambassador" title="You are a verified campus ambassador">
                <span className="badge-dot" aria-hidden="true" />Campus Ambassador
              </span>
            </div>
          )}
          <div className="stat-meta" style={{ wordBreak: 'break-word' }}>{user?.email}</div>
          <div className="stat-meta">
            {user?.adminApprovedAt ? 'Admin approved' : 'Pending admin approval'}
          </div>
          <button type="button" className="btn btn-secondary btn-sm" style={{ marginTop: 10 }} onClick={() => setShowProfileProgress(true)}>
            View profile progress
          </button>
        </div>
      </div>

      <div className="card candidate-referrals-card">
        <div className="card-header">
          <div>
            <h2 className="card-title">My referrals</h2>
            <p className="card-desc">Track invite delivery and signup conversion.</p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate('/submit')}>
            Refer someone
          </button>
        </div>
        {loading && referrals.length === 0 ? (
          <CandidateReferralsSkeleton />
        ) : referrals.length === 0 ? (
          <div className="empty-state">
            <p className="empty-title">No referrals yet</p>
            <p className="empty-text">Invite someone to ZenV and track their signup here.</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table" style={{ minWidth: 760 }}>
              <thead>
                <tr>
                  <th>Person</th>
                  <th>Referral ID</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {referrals.map((referral) => (
                  <tr key={referral.id}>
                    <td>
                      <strong>{referral.referredName}</strong>
                      <div className="cell-muted">{referral.referredTo}</div>
                    </td>
                    <td className="mono">{referral.code}</td>
                    <td>
                      <span className={`badge badge-${referral.status === 'signed_up' ? 'approved' : referral.status === 'expired' ? 'rejected' : 'pending'}`}>
                        {referral.status === 'signed_up'
                          ? 'Signed up'
                          : referral.status === 'expired'
                            ? 'Expired'
                            : referral.status === 'email_sent'
                              ? 'Email sent'
                              : 'Pending email'}
                      </span>
                    </td>
                    <td className="cell-muted">{formatDateShort(referral.createdAt)}</td>
                    <td>
                      {referral.status !== 'signed_up' && referral.status !== 'expired' ? (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={resendingReferralId === referral.id}
                          onClick={() => resendReferral(referral.id)}
                        >
                          {resendingReferralId === referral.id ? 'Sending...' : 'Resend'}
                        </button>
                      ) : (
                        <span className="cell-muted">
                          {referral.status === 'signed_up' ? 'Completed' : 'No action'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card candidate-timeline-card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Submission timeline</h2>
            <p className="card-desc">Track the progress of one contribution from submission to decision email.</p>
          </div>
          {items.length > 0 ? (
            <select
              className="select candidate-timeline-select"
              value={selectedSubmission?.id ?? ''}
              onChange={(e) => setSelectedSubmissionId(e.target.value)}
              aria-label="Choose a submission"
            >
              {items.map((item) => (
                <option key={item.id} value={item.id}>
                  {SUBMISSION_TYPE_LABELS[item.type]} ? {formatDateShort(item.createdAt)}
                </option>
              ))}
            </select>
          ) : loading ? (
            <Skeleton radius={8} height={40} width={240} />
          ) : null}
        </div>
        {loading && !selectedSubmission ? (
          <CandidateTimelineSkeleton />
        ) : selectedSubmission ? (
          <div className="candidate-timeline">
            {timelineSteps.map((step, index) => (
              <div
                className={`candidate-timeline-step${step.complete ? ' complete' : ''}${step.active ? ' active' : ''}`}
                key={step.label}
              >
                <div className="candidate-timeline-marker" aria-hidden="true">
                  {step.complete ? '?' : index + 1}
                </div>
                <div>
                  <strong>{step.label}</strong>
                  <p>{step.detail}</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <p className="empty-title">No timeline yet</p>
            <p className="empty-text">Submit a contribution to see its progress here.</p>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Submission history</h2>
            <p className="card-desc">All contributions submitted with your account, with consent confirmation.</p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void load(true)} disabled={loading}>Refresh</button>
        </div>

        {error && <div style={{ padding: '16px 28px' }}><div className="alert alert-error" style={{ marginBottom: 0 }}>{error}</div></div>}

        <div className="table-wrap">
          <table className="table" style={{ minWidth: 760 }}>
            <thead>
              <tr>
                <th>Submitted</th>
                <th>Type</th>
                <th>Details</th>
                <th>Approval</th>
                <th>Consent</th>
              </tr>
            </thead>
            <tbody aria-busy={loading && items.length === 0}>
              {loading && items.length === 0 ? (
                <>
                  <tr className="sr-only"><td colSpan={5}>Loading your submissions</td></tr>
                  <SkeletonTableRows
                    rows={5}
                    columns={[
                      { kind: 'text', width: 92 },
                      { kind: 'badge', width: 122 },
                      { kind: 'text', width: 180 },
                      { kind: 'badge', width: 92 },
                      { kind: 'badge', width: 92 },
                    ]}
                  />
                </>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={5}>
                    <div className="empty-state">
                      <div className="empty-icon" aria-hidden="true">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M9 12h6M9 16h4M5 3h10l4 4v14H5z"/><path d="M15 3v4h4"/></svg>
                      </div>
                      <p className="empty-title">No submissions yet</p>
                      <p className="empty-text">Use the submission form to share your first testimonial, post, referral, or ambassador sign-up.</p>
                      <div style={{ marginTop: 16 }}>
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('/submit')}>Go to submission form</button>
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                items.map((s) => (
                  <tr key={s.id}>
                    <td className="cell-muted" style={{ whiteSpace: 'nowrap' }}>{formatDateShort(s.createdAt)}</td>
                    <td><span className="badge badge-type">{SUBMISSION_TYPE_LABELS[s.type]}</span></td>
                    <td className="cell-muted" style={{ maxWidth: 300 }}>
                      {s.type === 'referral' && (s.referredName ? `Referred: ${s.referredName}` : '?')}
                      {s.type === 'testimonial_video' && (s.videoUrl ? 'Video link provided' : '?')}
                      {s.type === 'linkedin_post' && (s.linkedInPostUrl ? 'LinkedIn post provided' : '?')}
                      {s.type === 'campus_ambassador' && (s.university || 'Ambassador sign-up')}
                    </td>
                    <td>
                      <span className={`badge badge-${s.approvalStatus}`}>
                        <span className="badge-dot" aria-hidden="true" />
                        {s.approvalStatus.charAt(0).toUpperCase() + s.approvalStatus.slice(1)}
                      </span>
                    </td>
                    <td>
                      {s.consent?.consentGiven ? (
                        <span className="badge badge-approved" title={s.consent.consentText}>
                          <span className="badge-dot" aria-hidden="true" />Recorded
                        </span>
                      ) : (
                        <span className="badge badge-rejected">Missing</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="table-footer">
          {loading && items.length === 0 ? (
            <Skeleton height={13} width={150} />
          ) : (
            <span className="table-count">Showing {items.length} submission{items.length === 1 ? '' : 's'}</span>
          )}
          <span className="table-count">Consent records are stored with every submission.</span>
        </div>
      </div>
      </>)}

      <FaqSection />
    </div>
  );
}
