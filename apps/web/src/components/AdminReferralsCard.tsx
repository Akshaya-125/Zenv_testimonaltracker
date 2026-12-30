import { useCallback, useEffect, useState } from 'react';
import { adminFetch, downloadAdminCsv, getAuthUser, getToken } from '../lib/api';
import { apiCacheKey, peekClientCache } from '../lib/clientCache';
import { formatDateShort } from '../lib/format';
import { Skeleton, SkeletonTableRows } from './Skeleton';

type Candidate = {
  id: string;
  name: string;
  email: string;
  role: 'candidate';
  adminApprovedAt: string | null;
};

type ReferralRecord = {
  id: string;
  code: string;
  referredTo: string;
  referredBy: string;
  referredByEmail: string;
  referredName: string;
  expiresAt: string;
  usedAt: string | null;
  usedByUserId: string | null;
  adminVerifiedAt: string | null;
  createdAt: string;
  candidate: Candidate | null;
};

type ExportScope = 'all' | 'verified' | 'signed_up' | 'pending';

const EXPORT_SCOPE_LABELS: Record<ExportScope, string> = {
  all: 'All referral invites',
  verified: 'Verified referrals only',
  signed_up: 'Signed up, awaiting verification',
  pending: 'Invited, not signed up yet',
};

export function AdminReferralsCard() {
  const currentUser = getAuthUser();
  const canVerify = currentUser?.role === 'admin'
    && (currentUser.adminRole ?? 'super_admin') !== 'viewer';

  const [items, setItems] = useState<ReferralRecord[]>(
    () =>
      peekClientCache<{ items: ReferralRecord[] }>(
        apiCacheKey('/api/admin/referrals', getToken()),
      )?.items ?? [],
  );
  const [loading, setLoading] = useState(
    () =>
      !peekClientCache<{ items: ReferralRecord[] }>(
        apiCacheKey('/api/admin/referrals', getToken()),
      ),
  );
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [exportScope, setExportScope] = useState<ExportScope>('all');
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportedFile, setExportedFile] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminFetch<{ items: ReferralRecord[] }>('/api/admin/referrals');
      setItems(data.items);
    } catch (err: any) {
      setError(err?.message || 'Failed to load referrals.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function verify(id: string) {
    setVerifyingId(id);
    setError(null);
    setMessage(null);
    try {
      const data = await adminFetch<{ message: string }>(
        `/api/admin/referrals/${id}/verify`,
        { method: 'PATCH' },
      );
      setMessage(data.message);
      await load();
    } catch (err: any) {
      setError(err?.message || 'Could not verify this referral.');
    } finally {
      setVerifyingId(null);
    }
  }

  async function handleExportCsv() {
    setExporting(true);
    setExportError(null);
    try {
      const filename = `zenv-referral-invites-${exportScope}-${new Date().toISOString().slice(0, 10)}.csv`;
      await downloadAdminCsv(`/api/admin/export/referral-invites.csv?scope=${exportScope}`, filename);
      setExportedFile(filename);
    } catch (err: any) {
      setExportedFile(null);
      setExportError(err?.message || 'Could not export referrals to CSV.');
    } finally {
      setExporting(false);
    }
  }

  const pendingCount = items.filter((item) => item.usedByUserId && !item.adminVerifiedAt).length;

  return (
    <section className="ws-panel">
      <div className="ws-panel-head">
        <div>
          <h2 className="ws-panel-title">Verification queue</h2>
          <p className="ws-panel-desc">
            Used invites are reviewed here. Approving a referral also approves the referred candidate account.
          </p>
        </div>
        <div className="ws-panel-actions">
          {loading && items.length === 0 ? (
            <Skeleton pill height={26} width={178} />
          ) : (
            <span className="ws-badge pending">{pendingCount} awaiting verification</span>
          )}
          <button type="button" className="ws-btn ws-btn-sm" onClick={() => void load()} disabled={loading}>Refresh</button>
        </div>
      </div>

      {error && <div className="ws-alert-wrap"><div className="ws-alert error">{error}</div></div>}
      {message && <div className="ws-alert-wrap"><div className="ws-alert">{message}</div></div>}
      {exportError && <div className="ws-alert-wrap"><div className="ws-alert error">{exportError}</div></div>}

      <div className="ws-export-bar">
        <div className="ws-export-bar-copy">
          <strong>Export for Zoho CRM</strong>
          <span>Downloads a Zoho CRM Leads-ready CSV (UTF-8) with name, email, phone, university, and referrer details.</span>
        </div>
        <div className="ws-export-controls">
          <select
            className="ws-select ws-export-scope"
            aria-label="CSV export scope"
            value={exportScope}
            disabled={exporting}
            onChange={(event) => {
              setExportScope(event.target.value as ExportScope);
              setExportedFile(null);
            }}
          >
            {(Object.keys(EXPORT_SCOPE_LABELS) as ExportScope[]).map((scope) => (
              <option key={scope} value={scope}>
                {EXPORT_SCOPE_LABELS[scope]}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="ws-btn ws-btn-primary ws-btn-sm"
            onClick={() => void handleExportCsv()}
            disabled={exporting}
          >
            {exporting ? 'Exporting...' : 'Export CSV'}
          </button>
        </div>
      </div>

      {exportedFile && (
        <div className="ws-export-guide" role="status">
          <div className="ws-export-guide-head">
            <strong>CSV downloaded — import into Zoho CRM Leads</strong>
            <button
              type="button"
              className="ws-btn ws-btn-sm"
              onClick={() => setExportedFile(null)}
            >
              Dismiss
            </button>
          </div>
          <p><span className="ws-mono">{exportedFile}</span> ({EXPORT_SCOPE_LABELS[exportScope].toLowerCase()})</p>
          <ol>
            <li>In Zoho CRM, open <strong>Leads</strong> → <strong>⋯ More</strong> → <strong>Import Leads</strong> → <strong>Import from CSV</strong>, choose this file, and click Next.</li>
            <li>Confirm standard fields mapped automatically: <strong>Last Name</strong>, <strong>First Name</strong>, <strong>Email</strong>, <strong>Phone</strong>, <strong>Company</strong> (university), <strong>Lead Source</strong>, and <strong>Description</strong>.</li>
            <li>For columns starting with <strong>ZenV</strong>, pick <strong>Do not import</strong> unless you have created matching custom fields in Zoho (referrer details are already inside Description too).</li>
            <li>Choose <strong>Skip</strong> on duplicates by Email, review any warnings, and click Finish. New leads default to Lead Status = Not Contacted.</li>
          </ol>
        </div>
      )}

      <div className="ws-table-wrap">
        <table className="ws-table" style={{ minWidth: 960 }}>
          <thead>
            <tr>
              <th>Referral ID</th>
              <th>Referred candidate</th>
              <th>Referrer</th>
              <th>Signup</th>
              <th>Admin verification</th>
              <th aria-label="Action" />
            </tr>
          </thead>
          <tbody aria-busy={loading}>
            {loading && items.length === 0 ? (
              <SkeletonTableRows
                rows={5}
                columns={[
                  { kind: 'text', label: 'Referral ID', width: 92 },
                  { kind: 'pair', label: 'Candidate' },
                  { kind: 'pair', label: 'Referrer' },
                  { kind: 'badge', label: 'Signup', width: 138 },
                  { kind: 'badge', label: 'Admin verification', width: 88 },
                  { kind: 'button', label: 'Action', width: 68, alignRight: true },
                ]}
              />
            ) : items.length === 0 ? (
              <tr><td colSpan={6} className="ws-empty">No referral invites yet.</td></tr>
            ) : items.map((item) => (
              <tr key={item.id}>
                <td data-label="Referral ID" className="ws-mono ws-cell-muted">{item.code}</td>
                <td data-label="Candidate">
                  <div className="ws-cell-primary">{item.candidate?.name || item.referredName}</div>
                  <div className="ws-cell-sub">{item.candidate?.email || item.referredTo}</div>
                </td>
                <td data-label="Referrer">
                  <div className="ws-cell-primary">{item.referredBy}</div>
                  <div className="ws-cell-sub">{item.referredByEmail}</div>
                </td>
                <td data-label="Signup">
                  {item.usedAt
                    ? <span className="ws-badge approved">Signed up · {formatDateShort(item.usedAt)}</span>
                    : <span className="ws-badge pending">Awaiting signup</span>}
                </td>
                <td data-label="Admin verification">
                  {item.adminVerifiedAt
                    ? <span className="ws-badge approved">Verified · {formatDateShort(item.adminVerifiedAt)}</span>
                    : <span className="ws-badge pending">Pending</span>}
                  {item.candidate?.adminApprovedAt && (
                    <div className="ws-cell-sub" style={{ marginTop: 5 }}>Candidate approved</div>
                  )}
                </td>
                <td data-label="Action" style={{ textAlign: 'right' }}>
                  {item.adminVerifiedAt ? (
                    <span className="ws-cell-muted">Complete</span>
                  ) : (
                    <button
                      type="button"
                      className="ws-btn ws-btn-primary ws-btn-sm"
                      disabled={!canVerify || !item.usedByUserId || verifyingId === item.id}
                      onClick={() => void verify(item.id)}
                    >
                      {verifyingId === item.id ? 'Verifying...' : 'Verify'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="ws-table-footer">
        {loading && items.length === 0 ? (
          <Skeleton height={13} width={168} />
        ) : (
          <span>Showing {items.length} referral invite{items.length === 1 ? '' : 's'}</span>
        )}
        <span>Only used invites can be verified. Invites expire automatically. CSV export includes consent and referrer fields.</span>
      </div>
    </section>
  );
}
