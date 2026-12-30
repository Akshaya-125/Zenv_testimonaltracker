import { useEffect, useState, type ReactNode } from 'react';
import {
  AMBASSADOR_PASSING_YEAR_LABELS,
  APPROVAL_STATUSES,
  SUBMISSION_TYPES,
  SUBMISSION_TYPE_LABELS,
  type AdminStats,
  type ApprovalStatus,
  type ConsentRecord,
  type SubmissionRecord,
  type SubmissionType,
} from '@zenv/shared';
import { adminFetch, clearAuth, downloadAdminCsv, getAuthUser, getToken } from '../lib/api';
import { apiCacheKey, peekClientCache } from '../lib/clientCache';
import { formatDate, formatDateShort } from '../lib/format';
import { VideoPreview } from '../components/VideoPreview';
import { FaqSection } from '../components/FaqSection';
import { Skeleton, SkeletonTableRows } from '../components/Skeleton';
import { AdminDrawerDetailSkeleton } from '../components/Skeletons';

type SubmissionRow = SubmissionRecord & {
  consent?: ConsentRecord | null;
};

type ListResponse = {
  items: SubmissionRow[];
  total: number;
  limit: number;
  offset: number;
};

const TYPE_OPTIONS = [
  { value: '', label: 'All activity' },
  ...SUBMISSION_TYPES.map((type) => ({ value: type, label: SUBMISSION_TYPE_LABELS[type] })),
];

const APPROVAL_OPTIONS = [
  { value: '', label: 'All decisions' },
  ...APPROVAL_STATUSES.map((status) => ({
    value: status,
    label: status.charAt(0).toUpperCase() + status.slice(1),
  })),
];

const ACTIVITY_ICON = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 19V9M10 19V5M16 19v-7M22 19H2" />
  </svg>
);

const REVIEW_ICON = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
);

const MIX_ICON = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3v9l7.8 4.5" />
    <path d="M12 3a9 9 0 1 0 9 9" />
  </svg>
);

function approvalBadge(status: ApprovalStatus) {
  const label = status.charAt(0).toUpperCase() + status.slice(1);
  return <span className={`ws-badge ${status}`}>{label}</span>;
}

function decisionEmailBadge(submission: SubmissionRow) {
  if (submission.approvalStatus !== 'approved' && submission.approvalStatus !== 'rejected') {
    return <span className="ws-cell-muted">—</span>;
  }
  if (submission.decisionEmailStatus === 'failed') return <span className="ws-badge failed">Failed</span>;
  if (submission.decisionEmailStatus === 'sent') return <span className="ws-badge approved">Sent</span>;
  return <span className="ws-cell-muted">Not sent</span>;
}

function typeBadge(type: SubmissionType) {
  return <span className="ws-badge type">{SUBMISSION_TYPE_LABELS[type]}</span>;
}

function StatCard({
  label,
  value,
  meta,
  icon,
  lead = false,
  compact = false,
}: {
  label: string;
  value: ReactNode;
  meta: ReactNode;
  icon: ReactNode;
  lead?: boolean;
  compact?: boolean;
}) {
  return (
    <div className={'ws-stat' + (lead ? ' ws-stat-lead' : '')}>
      <div className="ws-stat-head">
        <span className="ws-stat-label">{label}</span>
        <span className="ws-stat-icon" aria-hidden="true">{icon}</span>
      </div>
      <div className={'ws-stat-value' + (compact ? ' compact' : '')}>{value}</div>
      <div className="ws-stat-meta">{meta}</div>
    </div>
  );
}

function DetailSection({
  index,
  title,
  badges,
  children,
}: {
  index: string;
  title: string;
  badges?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="ws-section">
      <div className="ws-section-head">
        <span className="ws-section-index">{index}</span>
        <h3 className="ws-section-title">{title}</h3>
        {badges && <div className="ws-section-badges">{badges}</div>}
      </div>
      {children}
    </section>
  );
}

function DetailField({
  label,
  children,
  full = false,
}: {
  label: string;
  children: ReactNode;
  full?: boolean;
}) {
  return (
    <div className={'ws-detail-field' + (full ? ' full' : '')}>
      <span className="ws-detail-label">{label}</span>
      <div className="ws-detail-value">{children}</div>
    </div>
  );
}

export function AdminDashboardPage() {
  const authUser = getAuthUser();
  const isAdmin = authUser?.role === 'admin';
  const adminRole = isAdmin ? (authUser?.adminRole ?? 'super_admin') : null;
  const canReview = adminRole === 'super_admin' || adminRole === 'reviewer';

  const [stats, setStats] = useState<AdminStats | null>(
    () => peekClientCache<AdminStats>(apiCacheKey('/api/admin/stats', getToken())) ?? null,
  );
  const [items, setItems] = useState<SubmissionRow[]>(
    () =>
      peekClientCache<ListResponse>(
        apiCacheKey('/api/admin/submissions?limit=200', getToken()),
      )?.items ?? [],
  );
  const [total, setTotal] = useState(
    () =>
      peekClientCache<ListResponse>(
        apiCacheKey('/api/admin/submissions?limit=200', getToken()),
      )?.total ?? 0,
  );
  const [loading, setLoading] = useState(
    () =>
      !peekClientCache<ListResponse>(
        apiCacheKey('/api/admin/submissions?limit=200', getToken()),
      ),
  );
  const [error, setError] = useState<string | null>(null);

  const [type, setType] = useState('');
  const [approvalStatus, setApprovalStatus] = useState('');
  const [q, setQ] = useState('');
  const [qDraft, setQDraft] = useState('');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<SubmissionRow | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [decisionMessageDraft, setDecisionMessageDraft] = useState('');

  async function loadStats() {
    try {
      const data = await adminFetch<AdminStats>('/api/admin/stats');
      setStats(data);
    } catch (err: any) {
      if (err?.status === 401) {
        clearAuth();
        return;
      }
      console.error(err);
    }
  }

  async function loadList() {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (type) params.set('type', type);
      if (approvalStatus) params.set('approvalStatus', approvalStatus);
      if (q) params.set('q', q);
      params.set('limit', '200');
      const data = await adminFetch<ListResponse>(`/api/admin/submissions?${params.toString()}`);
      setItems(data.items);
      setTotal(data.total);
    } catch (err: any) {
      if (err?.status === 401) {
        clearAuth();
        return;
      }
      setError(err?.message || 'Failed to load submissions.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadStats();
  }, []);

  useEffect(() => {
    void loadList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, approvalStatus, q]);

  async function openDetail(id: string) {
    setSelectedId(id);
    setDetail(null);
    setDetailError(null);
    setActionMsg(null);
    setDetailLoading(true);
    try {
      const data = await adminFetch<SubmissionRow>(`/api/admin/submissions/${id}`);
      setDetail(data);
      setNoteDraft(data.adminNotes || '');
      setDecisionMessageDraft('');
    } catch (err: any) {
      setDetailError(err?.message || 'Failed to load submission.');
    } finally {
      setDetailLoading(false);
    }
  }

  function closeDetail() {
    setSelectedId(null);
    setDetail(null);
    setDetailError(null);
    setActionMsg(null);
  }

  async function patchSubmission(
    id: string,
    patch: Partial<Pick<SubmissionRow, 'approvalStatus' | 'adminNotes'>> & {
      decisionMessage?: string;
    },
  ) {
    setSaving(true);
    setActionMsg(null);
    try {
      const updated = await adminFetch<SubmissionRow & { emailMessage?: string | null }>(
        `/api/admin/submissions/${id}`,
        { method: 'PATCH', body: JSON.stringify(patch) },
      );
      const { emailMessage, ...record } = updated;
      setDetail((prev) => (prev ? { ...prev, ...record, consent: prev.consent } : prev));
      setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...record } : it)));
      await loadStats();
      setActionMsg(emailMessage || 'Saved.');
    } catch (err: any) {
      setActionMsg(err?.message || 'Failed to save changes.');
    } finally {
      setSaving(false);
    }
  }

  async function resendDecisionEmail(id: string) {
    setSaving(true);
    setActionMsg(null);
    try {
      const updated = await adminFetch<SubmissionRow & { emailMessage?: string | null }>(
        `/api/admin/submissions/${id}/resend-decision-email`,
        { method: 'POST', body: JSON.stringify({ decisionMessage: decisionMessageDraft || null }) },
      );
      const { emailMessage, ...record } = updated;
      setDetail((prev) => (prev ? { ...prev, ...record, consent: prev.consent } : prev));
      setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...record } : it)));
      setActionMsg(emailMessage || 'Decision email resent.');
    } catch (err: any) {
      setActionMsg(err?.message || 'Could not resend the decision email.');
    } finally {
      setSaving(false);
    }
  }

  async function handleExportAll() {
    try {
      const name = `zenv-submissions-${new Date().toISOString().slice(0, 10)}.csv`;
      await downloadAdminCsv('/api/admin/export/submissions.csv', name);
    } catch (err: any) {
      alert(err?.message || 'Export failed');
    }
  }

  function onSearchSubmit(event: React.FormEvent) {
    event.preventDefault();
    setQ(qDraft.trim());
  }

  const hasFilters = !!(type || approvalStatus || q);

  return (
    <div>
      <div className="ws-page-head">
        <div className="ws-page-head-copy">
          <p className="ws-kicker">Pilot operations</p>
          <h2 className="ws-page-title">Submissions</h2>
          <p className="ws-page-lead">
            One queue for every contribution. Verify evidence, record a decision, and prepare the Zoho export.
          </p>
        </div>
        <div className="ws-page-actions">
          <button type="button" className="ws-btn" onClick={handleExportAll}>Export CSV</button>
        </div>
      </div>

      <div className="ws-stat-grid" aria-busy={!stats}>
        <StatCard
          lead
          label="Total activity"
          value={stats ? stats.total : <Skeleton height={30} width={64} />}
          meta={stats ? `${stats.recent7Days} received in the last 7 days` : <Skeleton height={12} width="78%" />}
          icon={ACTIVITY_ICON}
        />
        <StatCard
          label="Needs review"
          value={stats ? stats.pending : <Skeleton height={30} width={50} />}
          meta={stats ? `${stats.approved} approved · ${stats.rejected} rejected` : <Skeleton height={12} width="70%" />}
          icon={REVIEW_ICON}
        />
        <StatCard
          label="Activity mix"
          compact
          icon={MIX_ICON}
          value={stats ? (
            <div className="ws-mini-grid">
              <span>Testimonials</span><span>{stats.byType.testimonial_video}</span>
              <span>LinkedIn posts</span><span>{stats.byType.linkedin_post}</span>
              <span>Ambassadors</span><span>{stats.byType.campus_ambassador}</span>
            </div>
          ) : (
            <div className="ws-mini-grid" aria-hidden="true">
              <span><Skeleton height={11} width={76} /></span><span><Skeleton height={11} width={18} /></span>
              <span><Skeleton height={11} width={86} /></span><span><Skeleton height={11} width={18} /></span>
              <span><Skeleton height={11} width={72} /></span><span><Skeleton height={11} width={18} /></span>
            </div>
          )}
          meta="Four contribution types in the queue."
        />
      </div>

      <section className="ws-panel">
        <div className="ws-panel-head">
          <div>
            <h2 className="ws-panel-title">Activity queue</h2>
            <p className="ws-panel-desc">Filter by contribution type or decision. Open a row to review the evidence.</p>
          </div>
          <div className="ws-panel-actions">
            <button type="button" className="ws-btn ws-btn-sm" onClick={() => { void loadStats(); void loadList(); }}>
              Refresh
            </button>
          </div>
        </div>

        <div className="ws-tabs" role="tablist" aria-label="Submission activity">
          {TYPE_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="tab"
              aria-selected={type === option.value}
              className={'ws-tab' + (type === option.value ? ' active' : '')}
              onClick={() => setType(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>

        <div className="ws-toolbar">
          <div className="ws-filters">
            <div className="ws-field-inline">
              <label className="ws-label" htmlFor="filter-approval">Decision</label>
              <select id="filter-approval" className="ws-select" value={approvalStatus} onChange={(e) => setApprovalStatus(e.target.value)}>
                {APPROVAL_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </div>
            <form className="ws-field-inline search" onSubmit={onSearchSubmit}>
              <label className="ws-label" htmlFor="filter-q">Search</label>
              <div className="ws-search-row">
                <input id="filter-q" className="ws-input" placeholder="Name, email, university..." value={qDraft} onChange={(e) => setQDraft(e.target.value)} />
                <button type="submit" className="ws-btn">Find</button>
              </div>
            </form>
          </div>
          {hasFilters && (
            <button
              type="button"
              className="ws-btn ws-btn-ghost ws-btn-sm"
              onClick={() => { setType(''); setApprovalStatus(''); setQ(''); setQDraft(''); }}
            >
              Clear filters
            </button>
          )}
        </div>

        {error && <div className="ws-alert-wrap"><div className="ws-alert error">{error}</div></div>}

        <div className="ws-table-wrap">
          <table className="ws-table">
            <thead>
              <tr>
                <th>Received</th>
                <th>Contribution</th>
                <th>Submitter</th>
                <th>Evidence</th>
                <th>Decision</th>
                <th>Decision email</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody aria-busy={loading}>
              {loading && items.length === 0 ? (
                <SkeletonTableRows
                  rows={6}
                  columns={[
                    { kind: 'text', label: 'Received', width: 84 },
                    { kind: 'badge', label: 'Contribution', width: 122 },
                    { kind: 'pair', label: 'Submitter' },
                    { kind: 'text', label: 'Evidence', width: 150 },
                    { kind: 'badge', label: 'Decision', width: 88 },
                    { kind: 'badge', label: 'Decision email', width: 74 },
                    { kind: 'button', label: 'Actions', width: 74, alignRight: true },
                  ]}
                />
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    <div className="ws-empty">
                      <div className="ws-empty-icon" aria-hidden="true">
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                          <path d="M9 12h6M9 16h4M5 3h10l4 4v14H5z" /><path d="M15 3v4h4" />
                        </svg>
                      </div>
                      <p className="ws-empty-title">No submissions found</p>
                      <p className="ws-empty-text">
                        {hasFilters ? 'Adjust or clear the filters to see more activity.' : 'New contributions will appear here as students submit them.'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                items.map((s) => (
                  <tr key={s.id}>
                    <td data-label="Received" className="ws-cell-muted" style={{ whiteSpace: 'nowrap' }}>{formatDateShort(s.createdAt)}</td>
                    <td data-label="Contribution">{typeBadge(s.type as SubmissionType)}</td>
                    <td data-label="Submitter">
                      <div className="ws-cell-primary">{s.studentName}</div>
                      <div className="ws-cell-sub">{s.studentEmail}</div>
                    </td>
                    <td data-label="Evidence" className="ws-cell-muted" style={{ maxWidth: 240 }}>
                      {s.type === 'referral' && (s.referredName ? `Referred: ${s.referredName}` : '—')}
                      {s.type === 'testimonial_video' && (s.videoUrl || s.uploadedVideoUrl ? 'Video provided' : '—')}
                      {s.type === 'linkedin_post' && (s.linkedInPostUrl ? 'LinkedIn post provided' : '—')}
                      {s.type === 'campus_ambassador' && (s.university || 'Ambassador sign-up')}
                    </td>
                    <td data-label="Decision">{approvalBadge(s.approvalStatus as ApprovalStatus)}</td>
                    <td data-label="Decision email">{decisionEmailBadge(s)}</td>
                    <td data-label="Actions" style={{ textAlign: 'right' }}>
                      <button type="button" className="ws-btn ws-btn-sm" onClick={() => void openDetail(s.id)}>Review</button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="ws-table-footer">
          {loading && items.length === 0 ? (
            <Skeleton height={13} width={168} />
          ) : (
            <span>Showing {items.length} of {total} submission{total === 1 ? '' : 's'}</span>
          )}
          <span>CSV export includes consent and referral fields for Zoho CRM.</span>
        </div>
      </section>

      {selectedId && (
        <div className="ws-overlay" role="dialog" aria-modal="true" aria-label="Submission review" onClick={(e) => { if (e.target === e.currentTarget) closeDetail(); }}>
          <div className="ws-drawer">
            <div className="ws-drawer-head">
              <div style={{ minWidth: 0 }}>
                <p className="ws-drawer-kicker">Submission review</p>
                <h2 className="ws-drawer-title">Evidence & decision</h2>
                <p className="ws-drawer-id ws-mono">{selectedId}</p>
              </div>
              <button type="button" className="ws-drawer-close" onClick={closeDetail} aria-label="Close review">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
            </div>

            <div className="ws-drawer-body">
              {detailLoading && <AdminDrawerDetailSkeleton />}
              {detailError && <div className="ws-alert error">{detailError}</div>}
              {detail && (
                <>
                  <DetailSection
                    index="01"
                    title="Submission"
                    badges={(
                      <>
                        {typeBadge(detail.type as SubmissionType)}
                        {approvalBadge(detail.approvalStatus as ApprovalStatus)}
                      </>
                    )}
                  >
                    <p className="ws-cell-muted">Received {formatDate(detail.createdAt)}</p>
                  </DetailSection>

                  <DetailSection index="02" title="Student">
                    <div className="ws-detail-grid">
                      <DetailField label="Name">{detail.studentName}</DetailField>
                      <DetailField label="Email"><a href={`mailto:${detail.studentEmail}`}>{detail.studentEmail}</a></DetailField>
                      <DetailField label="Phone">{detail.studentPhone || <span className="ws-cell-muted">—</span>}</DetailField>
                      <DetailField label="University">{detail.university || <span className="ws-cell-muted">—</span>}</DetailField>
                      <DetailField label="Program" full>{detail.program || <span className="ws-cell-muted">—</span>}</DetailField>
                    </div>
                  </DetailSection>

                  <DetailSection index="03" title="Evidence">
                    <div className="ws-detail-grid">
                      {detail.type === 'testimonial_video' && (
                        <>
                          <DetailField label="Video method">{detail.videoMethod === 'upload' ? 'Upload' : 'Link'}</DetailField>
                          <DetailField label="Company">{detail.companyName || <span className="ws-cell-muted">—</span>}</DetailField>
                          <DetailField label="Experience at upload">{detail.internshipExperience || <span className="ws-cell-muted">—</span>}</DetailField>
                          <DetailField label="What they learned" full>{detail.learnedFromInternship || <span className="ws-cell-muted">—</span>}</DetailField>
                          <DetailField label="Video" full>
                            {detail.videoUrl || detail.uploadedVideoUrl
                              ? <a href={detail.videoUrl || detail.uploadedVideoUrl} target="_blank" rel="noreferrer noopener">{detail.videoUrl || detail.uploadedVideoUrl}</a>
                              : <span className="ws-cell-muted">—</span>}
                            <VideoPreview url={detail.videoUrl || detail.uploadedVideoUrl} />
                          </DetailField>
                          <DetailField label="Testimonial note" full>{detail.testimonialText || <span className="ws-cell-muted">—</span>}</DetailField>
                        </>
                      )}
                      {detail.type === 'linkedin_post' && (
                        <DetailField label="LinkedIn post URL" full>
                          {detail.linkedInPostUrl
                            ? <a href={detail.linkedInPostUrl} target="_blank" rel="noreferrer noopener">{detail.linkedInPostUrl}</a>
                            : <span className="ws-cell-muted">—</span>}
                        </DetailField>
                      )}
                      {detail.type === 'referral' && (
                        <>
                          <DetailField label="Referred person">{detail.referredName || <span className="ws-cell-muted">—</span>}</DetailField>
                          <DetailField label="Referred email">{detail.referredEmail ? <a href={`mailto:${detail.referredEmail}`}>{detail.referredEmail}</a> : <span className="ws-cell-muted">—</span>}</DetailField>
                          <DetailField label="Referred university">{detail.referredUniversity || <span className="ws-cell-muted">—</span>}</DetailField>
                          <DetailField label="Referred phone">{detail.referredPhone || <span className="ws-cell-muted">—</span>}</DetailField>
                          <DetailField label="Referral notes" full>{detail.referralNotes || <span className="ws-cell-muted">—</span>}</DetailField>
                        </>
                      )}
                      {detail.type === 'campus_ambassador' && (
                        <>
                          <DetailField label="Passing year">{detail.ambassadorPassingYear ? AMBASSADOR_PASSING_YEAR_LABELS[detail.ambassadorPassingYear] : <span className="ws-cell-muted">—</span>}</DetailField>
                          <DetailField label="Social handle">{detail.ambassadorSocialHandle || <span className="ws-cell-muted">—</span>}</DetailField>
                          <DetailField label="Expertise" full>{detail.ambassadorExpertise || <span className="ws-cell-muted">—</span>}</DetailField>
                          <DetailField label="Why they want to be an ambassador" full>{detail.ambassadorMotivation || <span className="ws-cell-muted">—</span>}</DetailField>
                          <DetailField label="How they will help ZenV" full>{detail.ambassadorHelpZenv || <span className="ws-cell-muted">—</span>}</DetailField>
                        </>
                      )}
                    </div>
                  </DetailSection>

                  <DetailSection index="04" title="Consent record">
                    {detail.consent ? (
                      <div className="ws-consent-box">
                        <p className="ws-consent-text">{detail.consent.consentText}</p>
                        <div className="ws-consent-meta">
                          <div><strong>Given:</strong> {detail.consent.consentGiven ? 'Yes' : 'No'}</div>
                          <div><strong>Version:</strong> {detail.consent.consentTextVersion}</div>
                          <div><strong>Timestamp:</strong> {formatDate(detail.consent.consentTimestamp)}</div>
                          <div><strong>IP:</strong> {detail.consent.consentIp || '—'}</div>
                          <div><strong>Name:</strong> {detail.consent.studentName}</div>
                          <div><strong>Email:</strong> {detail.consent.studentEmail}</div>
                          <div><strong>Takedown terms:</strong> {detail.consent.consentTakedownAgreed ? 'Agreed' : 'Not agreed'}</div>
                          <div style={{ gridColumn: '1 / -1' }}>
                            <strong>Proof:</strong>{' '}
                            {detail.consent.consentImageUrl ? (
                              <>
                                <a href={detail.consent.consentImageUrl} target="_blank" rel="noreferrer noopener">Open screenshot</a>
                                {/\.(png|jpe?g|webp|gif)(\?|$)/i.test(detail.consent.consentImageUrl) && (
                                  <div className="ws-consent-proof">
                                    <img src={detail.consent.consentImageUrl} alt="Consent proof screenshot" />
                                  </div>
                                )}
                              </>
                            ) : <span className="ws-cell-muted">—</span>}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="ws-alert info">No consent record found for this submission.</div>
                    )}
                  </DetailSection>

                  <DetailSection index="05" title="Review & actions">
                    {!canReview && (
                      <div className="ws-alert info" style={{ marginBottom: 14 }}>
                        Your Viewer role is read-only. A Reviewer or Super Admin can record decisions.
                      </div>
                    )}
                    <div className="ws-review-grid">
                      <div className="ws-field">
                        <label className="ws-label" htmlFor="approvalStatus">Decision</label>
                        <select
                          id="approvalStatus"
                          className="ws-select"
                          value={detail.approvalStatus}
                          onChange={(e) => void patchSubmission(detail.id, { approvalStatus: e.target.value as ApprovalStatus })}
                          disabled={saving || !canReview}
                        >
                          {APPROVAL_STATUSES.map((status) => (
                            <option key={status} value={status}>{status.charAt(0).toUpperCase() + status.slice(1)}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="ws-field full" style={{ marginBottom: 12 }}>
                      <label className="ws-label" htmlFor="decisionMessage">Message to submitter <span className="ws-note">(optional, included in the email)</span></label>
                      <textarea
                        id="decisionMessage"
                        className="ws-textarea"
                        value={decisionMessageDraft}
                        onChange={(e) => setDecisionMessageDraft(e.target.value)}
                        placeholder="Add a short note, or leave blank for the standard message."
                        disabled={!canReview}
                      />
                    </div>

                    <div className="ws-action-bar">
                      <button
                        type="button"
                        className="ws-btn ws-btn-primary"
                        disabled={saving || !canReview}
                        onClick={() => void patchSubmission(detail.id, { approvalStatus: 'approved', decisionMessage: decisionMessageDraft })}
                      >
                        Accept & email
                      </button>
                      <button
                        type="button"
                        className="ws-btn ws-btn-danger"
                        disabled={saving || !canReview}
                        onClick={() => void patchSubmission(detail.id, { approvalStatus: 'rejected', decisionMessage: decisionMessageDraft })}
                      >
                        Reject & email
                      </button>
                      {(detail.approvalStatus === 'approved' || detail.approvalStatus === 'rejected') && (
                        <button type="button" className="ws-btn" disabled={saving || !canReview} onClick={() => void resendDecisionEmail(detail.id)}>
                          Resend email
                        </button>
                      )}
                      {decisionEmailBadge(detail)}
                      {actionMsg && <span className="ws-action-status">{actionMsg}</span>}
                    </div>

                    <div className="ws-field full">
                      <label className="ws-label" htmlFor="adminNotes">Internal notes</label>
                      <textarea
                        id="adminNotes"
                        className="ws-textarea"
                        value={noteDraft}
                        onChange={(e) => setNoteDraft(e.target.value)}
                        placeholder="Context for the team. Not shown to the submitter."
                      />
                      <div className="ws-action-bar" style={{ margin: '8px 0 0' }}>
                        <button type="button" className="ws-btn ws-btn-sm" disabled={saving || !canReview} onClick={() => void patchSubmission(detail.id, { adminNotes: noteDraft })}>
                          {saving ? 'Saving...' : 'Save notes'}
                        </button>
                      </div>
                    </div>
                  </DetailSection>

                  <DetailSection index="06" title="Record">
                    <div className="ws-detail-grid">
                      <DetailField label="Submission ID"><span className="ws-mono">{detail.id}</span></DetailField>
                      <DetailField label="Last updated">{formatDate(detail.updatedAt)}</DetailField>
                    </div>
                  </DetailSection>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <FaqSection />
    </div>
  );
}
