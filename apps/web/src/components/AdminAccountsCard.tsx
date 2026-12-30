import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ADMIN_ROLE_LABELS,
  USER_ROLES,
  type AdminRole,
  type AdminUserRecord,
  type UserRole,
} from '@zenv/shared';
import { apiFetch, adminFetch, getAuthUser, getToken } from '../lib/api';
import { apiCacheKey, peekClientCache } from '../lib/clientCache';
import { formatDateShort } from '../lib/format';
import { Skeleton, SkeletonTableRows } from './Skeleton';

type CreateForm = {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  adminRole: AdminRole;
  phone: string;
  university: string;
  program: string;
  sendVerificationEmail: boolean;
};

const INITIAL_FORM: CreateForm = {
  name: '',
  email: '',
  password: '',
  role: 'admin',
  adminRole: 'reviewer',
  phone: '',
  university: '',
  program: '',
  sendVerificationEmail: true,
};

function roleBadge(role: UserRole, adminRole: AdminRole | null) {
  if (role === 'candidate') return <span className="ws-badge neutral">Candidate</span>;
  const cls = adminRole === 'super_admin' ? 'approved' : adminRole === 'reviewer' ? 'qualified' : 'pending';
  return <span className={`ws-badge ${cls}`}>{adminRole ? ADMIN_ROLE_LABELS[adminRole] : 'Admin'}</span>;
}

export function AdminAccountsCard({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const currentUser = getAuthUser();
  const canManage = currentUser?.role === 'admin' &&
    (currentUser.adminRole ?? 'super_admin') === 'super_admin';

  const [accounts, setAccounts] = useState<AdminUserRecord[]>(
    () =>
      peekClientCache<{ items: AdminUserRecord[] }>(
        apiCacheKey('/api/admin/users', getToken()),
      )?.items ?? [],
  );
  const [loading, setLoading] = useState(
    () =>
      !peekClientCache<{ items: AdminUserRecord[] }>(
        apiCacheKey('/api/admin/users', getToken()),
      ),
  );
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<CreateForm>(INITIAL_FORM);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [verificationEmail, setVerificationEmail] = useState<string | null>(null);
  const [verificationCode, setVerificationCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verificationComplete, setVerificationComplete] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminFetch<{ items: AdminUserRecord[] }>('/api/admin/users');
      setAccounts(data.items);
    } catch (err: any) {
      setError(err?.message || 'Failed to load accounts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function closeModal() {
    onOpenChange(false);
    setMessage(null);
    setError(null);
    setVerificationEmail(null);
    setVerificationCode('');
    setVerificationComplete(false);
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    if (form.name.trim().length < 2) {
      setError('Enter the person’s full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    if (form.password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setSaving(true);
    try {
      const res = await adminFetch<{ message: string; emailSent: boolean; verifyUrl?: string }>(
        '/api/admin/users',
        {
          method: 'POST',
          body: JSON.stringify({
            name: form.name.trim(),
            email: form.email.trim().toLowerCase(),
            password: form.password,
            role: form.role,
            adminRole: form.role === 'admin' ? form.adminRole : null,
            adminFeatures: [],
            phone: form.phone.trim() || null,
            university: form.university.trim() || null,
            program: form.program.trim() || null,
            sendVerificationEmail: form.sendVerificationEmail,
          }),
        },
      );
      setMessage(res.message);
      const createdEmail = form.email.trim().toLowerCase();
      setForm(INITIAL_FORM);
      if (form.sendVerificationEmail) {
        setVerificationEmail(createdEmail);
        setVerificationCode('');
        setVerificationComplete(false);
      }
      await load();
    } catch (err: any) {
      setError(err?.message || 'Could not create the account.');
    } finally {
      setSaving(false);
    }
  }

  async function handleVerifyCode(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const code = verificationCode.replace(/\D/g, '');
    if (!verificationEmail || code.length !== 6) {
      setError('Enter the 6-digit verification code.');
      return;
    }

    setVerifying(true);
    try {
      await apiFetch<{ message: string }>('/api/auth/verify-code', {
        method: 'POST',
        body: JSON.stringify({ email: verificationEmail, code }),
      });
      setVerificationComplete(true);
      setVerificationCode('');
      setMessage('Email verified successfully.');
      await load();
    } catch (err: any) {
      setError(err?.message || 'Could not verify the code.');
    } finally {
      setVerifying(false);
    }
  }

  return (
    <>
      <section className="ws-panel">
        <div className="ws-panel-head">
          <div>
            <h2 className="ws-panel-title">Account directory</h2>
            <p className="ws-panel-desc">Create accounts and control what each person can do in the console.</p>
          </div>
          <div className="ws-panel-actions">
            <button type="button" className="ws-btn ws-btn-sm" onClick={() => void load()}>Refresh</button>
            {canManage && (
              <button type="button" className="ws-btn ws-btn-primary ws-btn-sm" onClick={() => onOpenChange(true)}>
                Create account
              </button>
            )}
          </div>
        </div>

        {error && <div className="ws-alert-wrap"><div className="ws-alert error">{error}</div></div>}
        {message && !open && <div className="ws-alert-wrap"><div className="ws-alert">{message}</div></div>}

        <div className="ws-table-wrap">
          <table className="ws-table">
            <thead>
              <tr>
                <th>Person</th>
                <th>Role</th>
                <th>Account score</th>
                <th>Email verification</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody aria-busy={loading}>
              {loading && accounts.length === 0 ? (
                <SkeletonTableRows
                  rows={5}
                  columns={[
                    { kind: 'pair', label: 'Person' },
                    { kind: 'badge', label: 'Role', width: 98 },
                    { kind: 'badge', label: 'Account score', width: 52 },
                    { kind: 'badge', label: 'Email verification', width: 80 },
                    { kind: 'text', label: 'Created', width: 86 },
                  ]}
                />
              ) : accounts.length === 0 ? (
                <tr><td colSpan={5} className="ws-empty">No accounts found.</td></tr>
              ) : (
                accounts.map((account) => {
                  return (
                    <tr key={account.id}>
                      <td data-label="Person">
                        <div className="ws-cell-primary">{account.name}</div>
                        <div className="ws-cell-sub">{account.email}</div>
                      </td>
                      <td data-label="Role">{roleBadge(account.role, account.adminRole)}</td>
                      <td data-label="Account score">
                        <span className={`ws-badge ${account.accountScore < 100 ? 'rejected' : account.accountScore > 100 ? 'approved' : 'type'}`}>
                          {account.accountScore}
                        </span>
                      </td>
                      <td data-label="Email verification">
                        {account.emailVerifiedAt
                          ? <span className="ws-badge approved">Verified</span>
                          : <span className="ws-badge pending">Pending</span>}
                      </td>
                      <td data-label="Created" className="ws-cell-muted" style={{ whiteSpace: 'nowrap' }}>{formatDateShort(account.createdAt)}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="ws-table-footer">
          {loading && accounts.length === 0 ? (
            <Skeleton height={13} width={138} />
          ) : (
            <span>Showing {accounts.length} account{accounts.length === 1 ? '' : 's'}</span>
          )}
          <span>Viewer: read-only · Reviewer: verify submissions · Super Admin: manage roles.</span>
        </div>
      </section>

      {open && canManage && (
        <div className="ws-overlay ws-create-overlay" role="dialog" aria-modal="true" aria-label="Create account" onClick={(e) => { if (e.target === e.currentTarget) closeModal(); }}>
            <div className="ws-drawer ws-create-modal">
            <div className="ws-drawer-head">
              <div>
                <p className="ws-drawer-kicker">Access control</p>
                <h2 className="ws-drawer-title">
                  {verificationEmail ? 'Verify account email' : 'Create account'}
                </h2>
                <p className="ws-drawer-id">
                  {verificationEmail
                    ? 'Enter the verification code sent to the new account.'
                    : 'Choose the exact role this person should have.'}
                </p>
              </div>
              <button type="button" className="ws-drawer-close" onClick={closeModal} aria-label="Close">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
            </div>

            <div className="ws-drawer-body">
              {error && <div className="ws-alert error">{error}</div>}
              {message && <div className="ws-alert">{message}</div>}

              {verificationEmail && !verificationComplete ? (
                <form onSubmit={handleVerifyCode} noValidate>
                  <section className="ws-section">
                    <div className="ws-section-head">
                      <span className="ws-section-index">02</span>
                      <h3 className="ws-section-title">Enter verification code</h3>
                    </div>
                    <p className="ws-note" style={{ marginBottom: 14 }}>
                      We sent a 6-digit code to <strong>{verificationEmail}</strong>. Enter it below.
                    </p>
                    <div className="ws-field">
                      <label className="ws-label" htmlFor="admin-verification-code">Verification code</label>
                      <input
                        id="admin-verification-code"
                        className="ws-input"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        placeholder="000000"
                        value={verificationCode}
                        onChange={(e) =>
                          setVerificationCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                        }
                        style={{ letterSpacing: '0.35em', textAlign: 'center', fontWeight: 700 }}
                      />
                    </div>
                    <div className="ws-action-bar" style={{ margin: '16px 0 0' }}>
                      <button
                        type="submit"
                        className="ws-btn ws-btn-primary"
                        disabled={verifying || verificationCode.length !== 6}
                      >
                        {verifying ? 'Verifying...' : 'Verify email'}
                      </button>
                      <button type="button" className="ws-btn ws-btn-ghost" onClick={closeModal}>
                        Close
                      </button>
                    </div>
                  </section>
                </form>
              ) : verificationComplete ? (
                <section className="ws-section">
                  <div className="ws-section-head">
                    <span className="ws-section-index">02</span>
                    <h3 className="ws-section-title">Email verified</h3>
                  </div>
                  <p className="ws-note">The account email has been verified successfully.</p>
                  <div className="ws-action-bar" style={{ margin: '16px 0 0' }}>
                    <button type="button" className="ws-btn ws-btn-primary" onClick={closeModal}>
                      Done
                    </button>
                  </div>
                </section>
              ) : (
              <form onSubmit={handleCreate} noValidate>
                <div style={{ display: 'grid', gap: 14 }}>
                  <section className="ws-section">
                    <div className="ws-section-head">
                      <span className="ws-section-index">01</span>
                      <h3 className="ws-section-title">Role</h3>
                    </div>
                    <div className="ws-role-grid">
                      {USER_ROLES.map((role) => (
                        <button
                          key={role}
                          type="button"
                          className={'ws-role-card' + (form.role === role ? ' selected' : '')}
                          aria-pressed={form.role === role}
                          onClick={() => setForm((prev) => ({
                            ...prev,
                            role,
                            adminRole: role === 'admin' ? prev.adminRole : 'reviewer',
                          }))}
                        >
                          <span className="ws-role-title">
                            <span className={'ws-role-dot' + (role === 'admin' ? ' admin' : '')} aria-hidden="true" />
                            {role === 'admin' ? 'Admin' : 'Candidate'}
                          </span>
                          <span className="ws-role-copy">
                            {role === 'admin'
                              ? 'Access to this console with a specific admin role.'
                              : 'Submits contributions and sees only their own records.'}
                          </span>
                        </button>
                      ))}
                    </div>

                  </section>

                  <section className="ws-section">
                    <div className="ws-section-head">
                      <span className="ws-section-index">02</span>
                      <h3 className="ws-section-title">Account details</h3>
                    </div>
                    <div className="ws-detail-grid">
                      <div className="ws-field full">
                        <label className="ws-label" htmlFor="new-account-name">Full name</label>
                        <input
                          id="new-account-name"
                          className="ws-input"
                          value={form.name}
                          onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                          placeholder="Full name"
                        />
                      </div>
                      <div className="ws-field">
                        <label className="ws-label" htmlFor="new-account-email">Email address</label>
                        <input
                          id="new-account-email"
                          className="ws-input"
                          type="email"
                          value={form.email}
                          onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                          placeholder="name@example.com"
                        />
                      </div>
                      <div className="ws-field">
                        <label className="ws-label" htmlFor="new-account-password">Initial password</label>
                        <input
                          id="new-account-password"
                          className="ws-input"
                          type="password"
                          value={form.password}
                          onChange={(e) => setForm((prev) => ({ ...prev, password: e.target.value }))}
                          placeholder="At least 6 characters"
                        />
                      </div>
                      <div className="ws-field">
                        <label className="ws-label" htmlFor="new-account-phone">Phone</label>
                        <input
                          id="new-account-phone"
                          className="ws-input"
                          value={form.phone}
                          onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                        />
                      </div>
                      <div className="ws-field">
                        <label className="ws-label" htmlFor="new-account-university">University</label>
                        <input
                          id="new-account-university"
                          className="ws-input"
                          value={form.university}
                          onChange={(e) => setForm((prev) => ({ ...prev, university: e.target.value }))}
                        />
                      </div>
                      <div className="ws-field full">
                        <label className="ws-label" htmlFor="new-account-program">Program</label>
                        <input
                          id="new-account-program"
                          className="ws-input"
                          value={form.program}
                          onChange={(e) => setForm((prev) => ({ ...prev, program: e.target.value }))}
                        />
                      </div>
                    </div>

                    <label className="ws-check" style={{ marginTop: 16 }}>
                      <input
                        type="checkbox"
                        checked={form.sendVerificationEmail}
                        onChange={(e) => setForm((prev) => ({ ...prev, sendVerificationEmail: e.target.checked }))}
                      />
                      Send an email verification link/code
                    </label>
                  </section>

                  <div className="ws-action-bar" style={{ margin: 0 }}>
                    <button type="submit" className="ws-btn ws-btn-primary" disabled={saving}>
                      {saving ? 'Creating account...' : 'Create account'}
                    </button>
                    <button type="button" className="ws-btn ws-btn-ghost" onClick={closeModal}>Cancel</button>
                  </div>
                </div>
              </form>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
