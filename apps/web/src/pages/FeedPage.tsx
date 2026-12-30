import { useEffect, useMemo, useState } from 'react';
import {
  SUBMISSION_TYPE_LABELS,
  type FeedPostItem,
  type FeedResponse,
} from '@zenv/shared';
import { apiFetch, getAuthUser, getToken } from '../lib/api';
import { apiCacheKey, invalidateClientCache, peekClientCache } from '../lib/clientCache';
import { formatDateShort } from '../lib/format';
import { ReportModal } from '../components/ReportModal';
import { Skeleton } from '../components/Skeleton';
import { FeedCardsSkeleton } from '../components/Skeletons';
import './feedPage.css';

type FeedFilter = 'all' | 'testimonial_video' | 'linkedin_post';

const FILTERS: Array<{ value: FeedFilter; label: string }> = [
  { value: 'all', label: 'All posts' },
  { value: 'testimonial_video', label: 'Testimonial videos' },
  { value: 'linkedin_post', label: 'LinkedIn posts' },
];

const FEED_PATH = '/api/feed';

function feedCacheKey(): string {
  return apiCacheKey(FEED_PATH, getToken());
}

function postUrl(item: FeedPostItem): string | null {
  if (item.type === 'testimonial_video') {
    return item.videoUrl || item.uploadedVideoUrl || null;
  }
  return item.linkedInPostUrl || null;
}

export function FeedPage() {
  const viewer = getAuthUser();
  const [items, setItems] = useState<FeedPostItem[]>(
    () => peekClientCache<FeedResponse>(feedCacheKey())?.items ?? [],
  );
  const [filter, setFilter] = useState<FeedFilter>('all');
  const [loading, setLoading] = useState(() => !peekClientCache<FeedResponse>(feedCacheKey()));
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<{ id: string; label: string } | null>(null);

  async function load(force = false) {
    const key = feedCacheKey();
    if (force) invalidateClientCache(key);
    const cached = peekClientCache<FeedResponse>(key);
    if (cached) {
      setItems(cached.items);
      setLoading(false);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<FeedResponse>(FEED_PATH);
      setItems(data.items);
    } catch (err: any) {
      setError(err?.message || 'Failed to load approved posts.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const visibleItems = useMemo(
    () => (filter === 'all' ? items : items.filter((item) => item.type === filter)),
    [items, filter],
  );

  return (
    <div className="container member-feed-page">
      <div className="page-header page-header-row">
        <div>
          <p className="page-kicker">Community</p>
          <h1 className="page-title">Approved posts</h1>
          <p className="page-lead">
            Testimonial videos and LinkedIn posts shared by the ZenV community. Report anything that
            breaks our guidelines — admins review every report before taking action.
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void load(true)} disabled={loading}>
            Refresh
          </button>
        </div>
      </div>

      <div className="member-feed-tabs" role="tablist" aria-label="Post type">
        {FILTERS.map((option) => (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={filter === option.value}
            className={`member-feed-tab${filter === option.value ? ' active' : ''}`}
            onClick={() => setFilter(option.value)}
          >
            {option.label}
          </button>
        ))}
        <span className="member-feed-count">
          {loading && items.length === 0 ? (
            <>
              <Skeleton height={13} width={92} />
              <span className="sr-only">Loading approved posts</span>
            </>
          ) : (
            `Showing ${visibleItems.length} of ${items.length}`
          )}
        </span>
      </div>

      {error && <div className="alert alert-error" role="alert">{error}</div>}
      {notice && <div className="alert alert-success" role="status">{notice}</div>}

      {loading && items.length === 0 ? (
        <FeedCardsSkeleton />
      ) : visibleItems.length === 0 ? (
        <div className="card"><div className="empty-state">
          <p className="empty-title">No approved posts yet</p>
          <p className="empty-text">Posts will appear here once an admin approves them.</p>
        </div></div>
      ) : (
        <div className="member-feed-grid">
          {visibleItems.map((item) => {
            const url = postUrl(item);
            const isOwn = viewer?.id === item.authorUserId;
            return (
              <article className="card member-feed-card" key={item.id}>
                <div className="card-body">
                  <div className="member-feed-card-head">
                    <div>
                      <strong>{item.studentName}</strong>
                      <div className="member-feed-meta">{formatDateShort(item.createdAt)}</div>
                    </div>
                    <span className="badge badge-pending">{SUBMISSION_TYPE_LABELS[item.type]}</span>
                  </div>

                  {item.testimonialText && <p className="member-feed-text">{item.testimonialText}</p>}

                  {(item.companyName || item.university || item.program) && (
                    <p className="member-feed-sub">
                      {[item.companyName, item.university, item.program].filter(Boolean).join(' • ')}
                    </p>
                  )}

                  <div className="member-feed-actions">
                    {url ? (
                      <a className="btn btn-secondary btn-sm" href={url} target="_blank" rel="noreferrer noopener">
                        {item.type === 'testimonial_video' ? 'Watch video ↗' : 'View LinkedIn post ↗'}
                      </a>
                    ) : (
                      <span className="member-feed-sub">Link unavailable</span>
                    )}
                    {item.reportedByMe ? (
                      <span className="badge badge-pending" title="You have reported this post">Reported</span>
                    ) : !isOwn ? (
                      <button
                        type="button"
                        className="report-trigger-btn outline"
                        onClick={() =>
                          setReportTarget({
                            id: item.id,
                            label: `${item.studentName} • ${SUBMISSION_TYPE_LABELS[item.type]}`,
                          })
                        }
                      >
                        Report post
                      </button>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {reportTarget && (
        <ReportModal
          targetType="post"
          targetId={reportTarget.id}
          targetLabel={reportTarget.label}
          onClose={() => setReportTarget(null)}
          onSubmitted={(res) => {
            setNotice(res.message);
            setError(null);
            void load(true);
          }}
        />
      )}
    </div>
  );
}
