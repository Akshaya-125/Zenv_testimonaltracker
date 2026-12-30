import { useEffect, useState } from 'react';
import {
  REPORT_REASON_LABELS,
  REPORT_REASONS,
  REPORT_STATUS_LABELS,
  REPORT_TARGET_TYPE_LABELS,
  REPORT_TARGET_TYPES,
  type AdminContentReportsResponse,
  type AdminReportItem,
  type ReportReason,
  type ReportStatus,
  type ReportTargetType,
  type ScoreEventReason,
} from '@zenv/shared';
import { adminFetch, getAuthUser, getToken } from '../lib/api';
import { apiCacheKey, invalidateClientCache, peekClientCache } from '../lib/clientCache';
import { formatDateShort } from '../lib/format';
import { Skeleton } from '../components/Skeleton';
import { AdminModerationCardsSkeleton } from '../components/Skeletons';

type StatusFilter = ReportStatus | 'all';
type TypeFilter = ReportTargetType | 'all';
type ReasonFilter = ReportReason | 'all';

type VerifyResponse = AdminReportItem & {
  scoreChange: { delta: number; reason: ScoreEventReason; scoreAfter: number } | null;
};

const SCORE_EVENT_LABELS: Record<ScoreEventReason, string> = {
  valid_report_reward: 'Valid report reward',
  spam_report_penalty: 'Spam report penalty',
};

function badgeClass(status: ReportStatus) {
  if (status === 'valid') return 'ws-badge approved';
  if (status === 'invalid') return 'ws-badge rejected';
  return 'ws-badge pending';
}

export function AdminModerationPage() {
  const user = getAuthUser();
  const isSuperAdmin = (user?.adminRole ?? 'super_admin') === 'super_admin';
  const canReview = isSuperAdmin || user?.adminRole === 'reviewer';

  const [status, setStatus] = useState<StatusFilter>('pending');
  const [targetType, setTargetType] = useState<TypeFilter>('all');
  const [reason, setReason] = useState<ReasonFilter>('all');
  const [q, setQ] = useState('');
  const [data, setData] = useState<AdminContentReportsResponse | null>(
    () =>
      peekClientCache<AdminContentReportsResponse>(
        apiCacheKey('/api/admin/content-reports?limit=100&status=pending', getToken()),
      ) ?? null,
  );
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(() => !data);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function load(force = false) {
    if (force) invalidateClientCache('api:');
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: '100' });
      if (status !== 'all') params.set('status', status);
      if (targetType !== 'all') params.set('targetType', targetType);
      if (reason !== 'all') params.set('reason', reason);
      if (q.trim()) params.set('q', q.trim());
      const res = await adminFetch<AdminContentReportsResponse>(
        `/api/admin/content-reports?${params.toString()}`,
      );
      setData(res);
      setNotes((prev) => {
        const next = { ...prev };
        for (const item of res.items) {
          if (!(item.id in next)) next[item.id] = item.adminNotes ?? '';
        }
        return next;
      });
    } catch (err: any) {
      setError(err?.message || 'Failed to load content reports.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, targetType, reason]);

  async function verify(item: AdminReportItem, nextStatus: 'valid' | 'invalid') {
    setBusyId(item.id);
    setError(null);
    setNotice(null);
    try {
      const res = await adminFetch<VerifyResponse>(
        `/api/admin/content-reports/${item.id}/verify`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus, adminNotes: notes[item.id] || null }),
        },
      );
      const change = res.scoreChange;
      setNotice(
        `Report marked ${nextStatus}.` +
          (change
            ? ` Reporter score ${change.delta > 0 ? '+' : ''}${change.delta} (${SCORE_EVENT_LABELS[change.reason]}); now ${change.scoreAfter}.`
            : ''),
      );
      await load();
    } catch (err: any) {
      setError(err?.message || 'Could not update this report.');
    } finally {
      setBusyId(null);
    }
  }

  async function takedown(item: AdminReportItem) {
    setBusyId(item.id);
    setError(null);
    setNotice(null);
    try {
      const res = await adminFetch<{ message: string }>(
        `/api/admin/content-reports/${item.id}/takedown`,
        { method: 'POST' },
      );
      setNotice(res.message);
      await load();
    } catch (err: any) {
      setError(err?.message || 'Could not take down this content.');
    } finally {
      setBusyId(null);
    }
  }

  async function purgeExpired() {
    setBusyId('purge');
    setError(null);
    setNotice(null);
    try {
      const res = await adminFetch<{ purged: { submissions: number; comments: number; profiles: number } }>(
        '/api/admin/content-reports/purge-expired',
        { method: 'POST' },
      );
      const { submissions, comments, profiles } = res.purged;
      setNotice(`Purged ${submissions} posts, ${comments} comments and ${profiles} profiles.`);
      await load();
    } catch (err: any) {
      setError(err?.message || 'Could not purge expired takedowns.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <div className="ws-page-head">
        <div className="ws-page-head-copy">
          <p className="ws-kicker">Trust &amp; safety</p>
          <h2 className="ws-page-title">Content reports</h2>
          <p className="ws-page-lead">
            Verify reports on posts, comments and profiles. Valid reports build reporter trust
            score; repeated spam reports (5+ in 30 days) deduct score from the 6th report onward.
          </p>
        </div>
        <div className="ws-topbar-side">
          {isSuperAdmin && (
            <button
              type="button"
              className="ws-btn ws-btn-sm"
              onClick={() => void purgeExpired()}
              disabled={busyId === 'purge'}
            >
              Purge expired takedowns
            </button>
          )}
          <button type="button" className="ws-btn ws-btn-sm" onClick={() => void load(true)} disabled={loading}>
            Refresh
          </button>
        </div>
      </div>

      <section className="ws-panel">
        <div className="ws-mod-kpis" aria-busy={!data && loading}>
          <div className="ws-mod-kpi"><span>Pending</span><strong>{data ? data.counts.pending : <Skeleton height={23} width={36} />}</strong></div>
          <div className="ws-mod-kpi"><span>Valid</span><strong>{data ? data.counts.valid : <Skeleton height={23} width={36} />}</strong></div>
          <div className="ws-mod-kpi"><span>Invalid</span><strong>{data ? data.counts.invalid : <Skeleton height={23} width={36} />}</strong></div>
          <div className="ws-mod-kpi"><span>Total reports</span><strong>{data ? data.counts.total : <Skeleton height={23} width={44} />}</strong></div>
        </div>

        <div className="ws-report-controls" style={{ padding: '16px 22px' }}>
          <div className="ws-field-inline">
            <label className="ws-label" htmlFor="mod-status">Status</label>
            <select id="mod-status" className="ws-select" value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)}>
              <option value="pending">Pending review</option>
              <option value="valid">Valid</option>
              <option value="invalid">Invalid</option>
              <option value="all">All statuses</option>
            </select>
          </div>
          <div className="ws-field-inline">
            <label className="ws-label" htmlFor="mod-type">Target</label>
            <select id="mod-type" className="ws-select" value={targetType} onChange={(e) => setTargetType(e.target.value as TypeFilter)}>
              <option value="all">All targets</option>
              {REPORT_TARGET_TYPES.map((t) => (
                <option key={t} value={t}>{REPORT_TARGET_TYPE_LABELS[t]}</option>
              ))}
            </select>
          </div>
          <div className="ws-field-inline">
            <label className="ws-label" htmlFor="mod-reason">Reason</label>
            <select id="mod-reason" className="ws-select" value={reason} onChange={(e) => setReason(e.target.value as ReasonFilter)}>
              <option value="all">All reasons</option>
              {REPORT_REASONS.map((r) => (
                <option key={r} value={r}>{REPORT_REASON_LABELS[r]}</option>
              ))}
            </select>
          </div>
          <div className="ws-field-inline">
            <label className="ws-label" htmlFor="mod-q">Search reporter</label>
            <input
              id="mod-q"
              className="ws-input"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void load(); } }}
              placeholder="Name, email or details..."
            />
          </div>
          <div className="ws-field-inline" style={{ alignSelf: 'end' }}>
            <button type="button" className="ws-btn ws-btn-sm" onClick={() => void load()} disabled={loading}>
              Search
            </button>
          </div>
        </div>

        {error && <div className="ws-alert error" style={{ margin: '0 22px 14px' }}>{error}</div>}
        {notice && <div className="ws-alert success" style={{ margin: '0 22px 14px' }}>{notice}</div>}
        {loading && (!data || data.items.length === 0) && !error && (
          <AdminModerationCardsSkeleton canReview={canReview} />
        )}
        {!loading && data && data.items.length === 0 && (
          <div className="ws-empty">
            <p className="ws-empty-title">No reports found</p>
            <p className="ws-empty-text">Reports matching the selected filters will appear here.</p>
          </div>
        )}

        {data && data.items.length > 0 && (
          <div className="ws-mod-list" aria-busy={loading}>
            {data.items.map((item) => (
              <article className="ws-mod-card" key={item.id}>
                <div className="ws-mod-head">
                  <div className="ws-mod-head-left">
                    <span className={badgeClass(item.status)}>
                      {REPORT_STATUS_LABELS[item.status]}
                    </span>
                    <span className="ws-badge type">{REPORT_TARGET_TYPE_LABELS[item.targetType]}</span>
                    <span className="ws-badge">{REPORT_REASON_LABELS[item.reason]}</span>
                    <span className="ws-cell-muted">{formatDateShort(item.createdAt)}</span>
                    {item.target?.takenDown && <span className="ws-badge rejected">Taken down</span>}
                  </div>
                  <span className="ws-mod-id">{item.id.slice(0, 8)}</span>
                </div>

                <div className="ws-mod-grid">
                  <div className="ws-mod-section">
                    <p className="ws-label">Reported content</p>
                    {item.target ? (
                      <>
                        <p className="ws-mod-target-label">{item.target.label}</p>
                        {item.target.text && <p className="ws-mod-target-text">{item.target.text}</p>}
                        {item.target.url && (
                          <a className="ws-feed-link" href={item.target.url} target="_blank" rel="noreferrer noopener">
                            Open link ↗
                          </a>
                        )}
                        <p className="ws-mod-sub">
                          Author: {item.target.authorName ?? 'Unknown'}
                          {item.target.authorAccountScore !== null &&
                            ` · Account score: ${item.target.authorAccountScore}`}
                        </p>
                      </>
                    ) : (
                      <p className="ws-cell-muted">Target content is no longer available.</p>
                    )}
                    {item.details && (
                      <p className="ws-mod-details"><strong>Reporter details:</strong> {item.details}</p>
                    )}
                  </div>

                  <div className="ws-mod-section">
                    <p className="ws-label">Reporter</p>
                    <p className="ws-mod-target-label">{item.reporterName}</p>
                    <p className="ws-mod-sub">{item.reporterEmail}</p>
                    <p className="ws-mod-sub">Current account score: <strong>{item.reporterAccountScore}</strong></p>
                    {item.verifiedAt && (
                      <p className="ws-mod-sub">
                        Verified {formatDateShort(item.verifiedAt)}
                        {item.scoreEvents.length > 0 &&
                          ` · ${item.scoreEvents.map((e) => `${e.delta > 0 ? '+' : ''}${e.delta} ${SCORE_EVENT_LABELS[e.reason]}`).join(', ')}`}
                      </p>
                    )}
                  </div>
                </div>

                <div className="ws-mod-previous">
                  <p className="ws-label">
                    Previous reports for this {item.targetType} ({item.previousReports.length})
                  </p>
                  {item.previousReports.length === 0 ? (
                    <p className="ws-mod-sub">No other reports on this {item.targetType}.</p>
                  ) : (
                    <ul className="ws-mod-prev-list">
                      {item.previousReports.map((prev) => (
                        <li key={prev.id}>
                          <span className={badgeClass(prev.status)}>{REPORT_STATUS_LABELS[prev.status]}</span>
                          <strong>{prev.reporterName}</strong>
                          <span>{REPORT_REASON_LABELS[prev.reason]}</span>
                          <span className="ws-cell-muted">{formatDateShort(prev.createdAt)}</span>
                          {prev.details && <span className="ws-mod-prev-details">{prev.details}</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {canReview && (
                  <div className="ws-mod-actions">
                    <textarea
                      className="ws-textarea"
                      rows={2}
                      placeholder="Admin notes (optional)..."
                      value={notes[item.id] ?? ''}
                      onChange={(e) => setNotes((prev) => ({ ...prev, [item.id]: e.target.value }))}
                    />
                    <div className="ws-mod-buttons">
                      <button
                        type="button"
                        className="ws-btn ws-btn-primary ws-btn-sm"
                        onClick={() => void verify(item, 'valid')}
                        disabled={busyId === item.id}
                      >
                        Mark valid
                      </button>
                      <button
                        type="button"
                        className="ws-btn ws-btn-ghost ws-btn-sm"
                        onClick={() => void verify(item, 'invalid')}
                        disabled={busyId === item.id}
                      >
                        Mark invalid
                      </button>
                      <button
                        type="button"
                        className="ws-btn ws-btn-danger ws-btn-sm"
                        onClick={() => void takedown(item)}
                        disabled={busyId === item.id || !item.canTakedown}
                        title={item.canTakedown ? 'Soft delete now; permanently delete 30 days after the valid report' : 'Verify as valid first'}
                      >
                        Takedown {item.targetType}
                      </button>
                    </div>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
