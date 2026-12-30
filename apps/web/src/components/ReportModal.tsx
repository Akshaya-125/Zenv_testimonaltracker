import { useState, type FormEvent } from 'react';
import {
  REPORT_REASONS,
  REPORT_REASON_LABELS,
  REPORT_TARGET_TYPE_LABELS,
  type ReportReason,
  type ReportSubmitResponse,
  type ReportTargetType,
} from '@zenv/shared';
import { apiFetch } from '../lib/api';
import './reportModal.css';

type ReportModalProps = {
  targetType: ReportTargetType;
  targetId: string;
  targetLabel: string;
  onClose: () => void;
  onSubmitted?: (response: ReportSubmitResponse) => void;
};

export function ReportModal({
  targetType,
  targetId,
  targetLabel,
  onClose,
  onSubmitted,
}: ReportModalProps) {
  const [reason, setReason] = useState<ReportReason>('spam');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ReportSubmitResponse | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const response = await apiFetch<ReportSubmitResponse>('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetType,
          targetId,
          reason,
          details: details.trim() || undefined,
        }),
      });
      setResult(response);
      onSubmitted?.(response);
    } catch (err: any) {
      setError(err?.message || 'Could not submit your report.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="rm-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`Report ${REPORT_TARGET_TYPE_LABELS[targetType].toLowerCase()}`}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="rm-card">
        <div className="rm-head">
          <div>
            <p className="rm-kicker">Content moderation</p>
            <h2 className="rm-title">Report {REPORT_TARGET_TYPE_LABELS[targetType].toLowerCase()}</h2>
            <p className="rm-target">{targetLabel}</p>
          </div>
          <button type="button" className="rm-close" onClick={onClose} aria-label="Close report dialog">
            ×
          </button>
        </div>

        {result ? (
          <div className="rm-body">
            <div className={result.registered ? 'rm-notice success' : 'rm-notice info'} role="status">
              {result.message}
            </div>
            <p className="rm-hint">
              You can report a {REPORT_TARGET_TYPE_LABELS[targetType].toLowerCase()} only once.
              Verified valid reports help build your account trust score.
            </p>
            <div className="rm-actions">
              <button type="button" className="rm-btn primary" onClick={onClose}>Done</button>
            </div>
          </div>
        ) : (
          <form className="rm-body" onSubmit={handleSubmit}>
            <label className="rm-label" htmlFor="report-reason">Reason</label>
            <select
              id="report-reason"
              className="rm-select"
              value={reason}
              onChange={(e) => setReason(e.target.value as ReportReason)}
            >
              {REPORT_REASONS.map((option) => (
                <option key={option} value={option}>{REPORT_REASON_LABELS[option]}</option>
              ))}
            </select>

            <label className="rm-label" htmlFor="report-details">Details (optional)</label>
            <textarea
              id="report-details"
              className="rm-textarea"
              rows={4}
              maxLength={1000}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Tell our admins what is wrong with this content..."
            />

            {error && <div className="rm-notice error" role="alert">{error}</div>}
            <p className="rm-hint">
              Reports are reviewed by an admin before any score or takedown action is applied.
            </p>

            <div className="rm-actions">
              <button type="button" className="rm-btn ghost" onClick={onClose} disabled={submitting}>
                Cancel
              </button>
              <button type="submit" className="rm-btn primary" disabled={submitting}>
                {submitting ? 'Submitting...' : 'Submit report'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
