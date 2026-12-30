import { useCallback, useEffect, useState } from 'react';
import {
  ADMIN_FEATURES,
  ADMIN_FEATURE_LABELS,
  ADMIN_ROLE_LABELS,
  type AdminFeature,
  type AdminRole,
  type AdminUserRecord,
} from '@zenv/shared';
import { adminFetch, getAuthUser, getToken } from '../lib/api';
import { apiCacheKey, peekClientCache } from '../lib/clientCache';
import { SkeletonTableRows } from './Skeleton';

export function AdminRolesCard() {
  const currentUser = getAuthUser();
  const canManage = currentUser?.role === 'admin'
    && (currentUser.adminRole ?? 'super_admin') === 'super_admin';
  const [accounts, setAccounts] = useState<AdminUserRecord[]>(
    () =>
      peekClientCache<{ items: AdminUserRecord[] }>(
        apiCacheKey('/api/admin/users?role=admin', getToken()),
      )?.items ?? [],
  );
  const [loading, setLoading] = useState(
    () =>
      !peekClientCache<{ items: AdminUserRecord[] }>(
        apiCacheKey('/api/admin/users?role=admin', getToken()),
      ),
  );
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminFetch<{ items: AdminUserRecord[] }>('/api/admin/users?role=admin');
      setAccounts(data.items);
    } catch (err: any) {
      setError(err?.message || 'Failed to load admin roles.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function updateRole(account: AdminUserRecord, adminRole: AdminRole) {
    setSavingId(account.id);
    setError(null);
    try {
      const updated = await adminFetch<AdminUserRecord>(`/api/admin/users/${account.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ adminRole }),
      });
      setAccounts((prev) => prev.map((item) => item.id === updated.id ? updated : item));
    } catch (err: any) {
      setError(err?.message || 'Could not update this admin role.');
    } finally {
      setSavingId(null);
    }
  }

  async function updateFeatures(account: AdminUserRecord, adminFeatures: AdminFeature[]) {
    setSavingId(account.id);
    setError(null);
    try {
      const updated = await adminFetch<AdminUserRecord>(`/api/admin/users/${account.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ adminFeatures }),
      });
      setAccounts((prev) => prev.map((item) => item.id === updated.id ? updated : item));
    } catch (err: any) {
      setError(err?.message || 'Could not update feature access.');
    } finally {
      setSavingId(null);
    }
  }

  if (!canManage) {
    return <div className="ws-alert info">Only a Super Admin can manage admin roles.</div>;
  }

  return (
    <section className="ws-panel">
      <div className="ws-panel-head">
        <div>
          <h2 className="ws-panel-title">Admin roles</h2>
          <p className="ws-panel-desc">Choose each admin's access level and assigned workflows.</p>
        </div>
        <button type="button" className="ws-btn ws-btn-sm" onClick={() => void load()}>Refresh</button>
      </div>

      {error && <div className="ws-alert-wrap"><div className="ws-alert error">{error}</div></div>}

      <div className="ws-table-wrap">
        <table className="ws-table">
          <thead>
            <tr>
              <th>Admin</th>
              <th>Role</th>
              <th>Assigned features</th>
            </tr>
          </thead>
          <tbody aria-busy={loading}>
            {loading && accounts.length === 0 ? (
              <SkeletonTableRows
                rows={4}
                columns={[
                  { kind: 'pair', label: 'Admin' },
                  { kind: 'select', label: 'Role', width: 180 },
                  { kind: 'checks', label: 'Assigned features' },
                ]}
              />
            ) : accounts.length === 0 ? (
              <tr><td colSpan={3} className="ws-empty">No admin accounts found.</td></tr>
            ) : (
              accounts.map((account) => {
                const isSelf = account.id === currentUser?.id;
                const features = account.adminFeatures ?? [];
                const isSuperAdmin = account.adminRole === 'super_admin';
                return (
                  <tr key={account.id}>
                    <td data-label="Admin">
                      <div className="ws-cell-primary">{account.name}</div>
                      <div className="ws-cell-sub">{account.email}</div>
                    </td>
                    <td data-label="Role">
                      <select
                        className="ws-select"
                        value={account.adminRole ?? 'reviewer'}
                        disabled={savingId === account.id || isSelf}
                        aria-label={`Role for ${account.name}`}
                        onChange={(e) => void updateRole(account, e.target.value as AdminRole)}
                      >
                        {(['super_admin', 'reviewer', 'viewer'] as AdminRole[]).map((role) => (
                          <option key={role} value={role}>{ADMIN_ROLE_LABELS[role]}</option>
                        ))}
                      </select>
                      {isSelf && <div className="ws-cell-muted">You</div>}
                    </td>
                    <td data-label="Assigned features">
                      {isSuperAdmin ? (
                        <span className="ws-cell-muted">All features</span>
                      ) : (
                        <div className="ws-feature-checks">
                          {ADMIN_FEATURES.map((feature) => {
                            const checked = features.includes(feature);
                            const isLastFeature = checked && features.length === 1;
                            return (
                              <label key={feature}>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={savingId === account.id || isSelf || isLastFeature}
                                  onChange={(e) => {
                                    const next = e.target.checked
                                      ? [...features, feature]
                                      : features.filter((item) => item !== feature);
                                    void updateFeatures(account, next);
                                  }}
                                />
                                {ADMIN_FEATURE_LABELS[feature]}
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
