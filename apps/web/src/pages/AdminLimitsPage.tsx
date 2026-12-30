import { useEffect, useState } from 'react';
import {
  FEATURE_LIMIT_PERIOD_LABELS,
  SUBMISSION_TYPES,
  SUBMISSION_TYPE_LABELS,
  type FeatureLimitPeriod,
  type FeatureLimitSetting,
  type SubmissionType,
} from '@zenv/shared';
import { adminFetch, getToken } from '../lib/api';
import { apiCacheKey, peekClientCache } from '../lib/clientCache';
import { AdminLimitsRowsSkeleton } from '../components/Skeletons';

type LimitDraft = FeatureLimitSetting & { limitText: string };

function defaultDrafts(): LimitDraft[] {
  return SUBMISSION_TYPES.map((feature) => ({
    feature,
    limitCount: null,
    limitText: '',
    period: 'month',
    periodCount: 1,
  }));
}

function toDrafts(items: FeatureLimitSetting[]): LimitDraft[] {
  return SUBMISSION_TYPES.map((feature) => {
    const setting = items.find((item) => item.feature === feature);
    return {
      feature,
      limitCount: setting?.limitCount ?? null,
      limitText: setting?.limitCount == null ? '' : String(setting.limitCount),
      period: setting?.period ?? 'month',
      periodCount: setting?.periodCount ?? 1,
    };
  });
}

function peekLimitsCache(): { items: FeatureLimitSetting[] } | undefined {
  return peekClientCache<{ items: FeatureLimitSetting[] }>(
    apiCacheKey('/api/admin/feature-limits', getToken()),
  );
}

export function AdminLimitsPage() {
  const [drafts, setDrafts] = useState<LimitDraft[]>(
    () => {
      const cached = peekLimitsCache();
      return cached ? toDrafts(cached.items) : defaultDrafts();
    },
  );
  const [loading, setLoading] = useState(() => !peekLimitsCache());
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void adminFetch<{ items: FeatureLimitSetting[] }>('/api/admin/feature-limits')
      .then((data) => {
        setDrafts(toDrafts(data.items));
      })
      .catch((err: any) => setError(err?.message || 'Failed to load feature limits.'))
      .finally(() => setLoading(false));
  }, []);

  function updateDraft(feature: SubmissionType, patch: Partial<LimitDraft>) {
    setDrafts((current) =>
      current.map((item) => (item.feature === feature ? { ...item, ...patch } : item)),
    );
  }

  async function save() {
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const items = drafts.map((item) => {
        const parsed = item.limitText.trim() === '' ? null : Number(item.limitText);
        if (parsed !== null && (!Number.isInteger(parsed) || parsed < 1 || parsed > 100000)) {
          throw new Error(`Enter a whole number from 1 to 100000 for ${SUBMISSION_TYPE_LABELS[item.feature]}.`);
        }
        if (!item.periodCount || item.periodCount < 1 || item.periodCount > 3650) {
          throw new Error(`Enter a period count from 1 to 3650 for ${SUBMISSION_TYPE_LABELS[item.feature]}.`);
        }
        return {
          feature: item.feature,
          limitCount: parsed,
          period: item.period,
          periodCount: item.periodCount,
        };
      });
      await adminFetch('/api/admin/feature-limits', {
        method: 'PATCH',
        body: JSON.stringify({ items }),
      });
      setMessage('Feature limits saved.');
    } catch (err: any) {
      setError(err?.message || 'Failed to save feature limits.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <div className="ws-page-head">
        <div className="ws-page-head-copy">
          <p className="ws-kicker">Candidate controls</p>
          <h2 className="ws-page-title">Feature limits</h2>
          <p className="ws-page-lead">
            Set how many times each candidate can submit a feature within a period. Leave a limit blank for unlimited.
          </p>
        </div>
      </div>

      <section className="ws-panel">
        <div className="ws-panel-head">
          <div>
            <h3 className="ws-panel-title">Per-candidate limits</h3>
            <p className="ws-panel-desc">Periods are rolling: 1 month means the previous month, 2 years means the previous two years.</p>
          </div>
        </div>
        {loading ? (
          <AdminLimitsRowsSkeleton count={SUBMISSION_TYPES.length} />
        ) : (
        <div className="feature-limit-grid">
          {drafts.map((item) => (
            <div className="feature-limit-row" key={item.feature}>
              <div>
                <strong>{SUBMISSION_TYPE_LABELS[item.feature]}</strong>
                <span>{item.feature === 'referral' ? 'Referral invites created' : 'Submissions created'}</span>
              </div>
              <label>
                <span>Limit</span>
                <input
                  type="number"
                  min="1"
                  max="100000"
                  placeholder="Unlimited"
                  value={item.limitText}
                  onChange={(event) => updateDraft(item.feature, { limitText: event.target.value })}
                />
              </label>
              <label>
                <span>Period unit</span>
                <select
                  value={item.period}
                  onChange={(event) =>
                    updateDraft(item.feature, {
                      period: event.target.value as FeatureLimitPeriod,
                    })
                  }
                >
                  {Object.entries(FEATURE_LIMIT_PERIOD_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>How many</span>
                <input
                  type="number"
                  min="1"
                  max="3650"
                  value={item.periodCount}
                  onChange={(event) =>
                    updateDraft(item.feature, {
                      periodCount: event.target.value === '' ? 1 : Number(event.target.value),
                    })
                  }
                />
              </label>
            </div>
          ))}
        </div>
        )}
        <div className="feature-limit-actions">
          {error && <p className="ws-error">{error}</p>}
          {message && <p className="ws-success">{message}</p>}
          <button type="button" className="btn btn-primary" disabled={loading || saving} onClick={() => void save()}>
            {saving ? 'Saving...' : 'Save limits'}
          </button>
        </div>
      </section>
    </div>
  );
}
