import { useEffect, useMemo, useState } from 'react';
import {
  SUBMISSION_TYPE_LABELS,
  type SubmissionRecord,
  type SubmissionType,
} from '@zenv/shared';
import { adminFetch, getToken } from '../lib/api';
import { apiCacheKey, peekClientCache } from '../lib/clientCache';
import { formatDateShort } from '../lib/format';
import { ReportModal } from '../components/ReportModal';
import { Skeleton } from '../components/Skeleton';
import { AdminFeedListSkeleton } from '../components/Skeletons';

type FeedFilter = 'all' | 'testimonial_video' | 'linkedin_post';

type FeedResponse = {
  items: SubmissionRecord[];
  total: number;
};

const FEED_FILTERS: Array<{ value: FeedFilter; label: string }> = [
  { value: 'all', label: 'All posts' },
  { value: 'testimonial_video', label: 'Testimonial videos' },
  { value: 'linkedin_post', label: 'LinkedIn posts' },
];

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('') || 'U';
}

function postUrl(item: SubmissionRecord) {
  if (item.type === 'testimonial_video') {
    return item.videoUrl || item.uploadedVideoUrl || null;
  }
  return item.linkedInPostUrl || null;
}

function postDetails(item: SubmissionRecord) {
  if (item.type === 'testimonial_video') {
    return [
      item.companyName,
      item.university,
      item.program,
    ].filter(Boolean).join(' · ');
  }

  return [
    item.university,
    item.program,
  ].filter(Boolean).join(' · ');
}

const ADMIN_FEED_PATH = '/api/admin/submissions?approvalStatus=approved&limit=200';

function filterFeedItems(data: FeedResponse | undefined): SubmissionRecord[] {
  return (data?.items ?? []).filter(
    (item) => item.type === 'testimonial_video' || item.type === 'linkedin_post',
  );
}

export function AdminFeedPage() {
  const [items, setItems] = useState<SubmissionRecord[]>(() =>
    filterFeedItems(
      peekClientCache<FeedResponse>(apiCacheKey(ADMIN_FEED_PATH, getToken())),
    ),
  );
  const [filter, setFilter] = useState<FeedFilter>('all');
  const [loading, setLoading] = useState(
    () => !peekClientCache<FeedResponse>(apiCacheKey(ADMIN_FEED_PATH, getToken())),
  );
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<{ id: string; label: string } | null>(null);

  async function loadFeed() {
    setLoading(true);
    setError(null);
    try {
      const data = await adminFetch<FeedResponse>(ADMIN_FEED_PATH);
      setItems(
        data.items.filter(
          (item) =>
            item.type === 'testimonial_video' || item.type === 'linkedin_post',
        ),
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load the feed.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadFeed();
  }, []);

  const visibleItems = useMemo(
    () =>
      filter === 'all'
        ? items
        : items.filter((item) => item.type === filter),
    [filter, items],
  );

  return (
    <div>
      <div className="ws-page-head">
        <div className="ws-page-head-copy">
          <p className="ws-kicker">Published activity</p>
          <h2 className="ws-page-title">Feed</h2>
          <p className="ws-page-lead">
            Approved posts shared by students in the pilot.
          </p>
        </div>
        <button type="button" className="ws-btn" onClick={() => void loadFeed()} disabled={loading}>
          Refresh
        </button>
      </div>

      <section className="ws-panel">
        <div className="ws-tabs" role="tablist" aria-label="Feed post type">
          {FEED_FILTERS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="tab"
              aria-selected={filter === option.value}
              className={'ws-tab' + (filter === option.value ? ' active' : '')}
              onClick={() => setFilter(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>

        <div className="ws-feed-meta" aria-busy={loading && items.length === 0}>
          {loading && items.length === 0 ? (
            <Skeleton height={13} width={190} />
          ) : (
            `Showing ${visibleItems.length} of ${items.length} approved post${items.length === 1 ? '' : 's'}`
          )}
        </div>

        {error && <div className="ws-feed-error">{error}</div>}
        {notice && <div className="ws-alert success" style={{ marginBottom: 12 }}>{notice}</div>}
        {loading && items.length === 0 && <AdminFeedListSkeleton />}

        {!loading && !error && visibleItems.length === 0 && (
          <div className="ws-empty">
            <p className="ws-empty-title">No approved posts found</p>
            <p className="ws-empty-text">
              Approved testimonial videos and LinkedIn posts will appear here.
            </p>
          </div>
        )}

        {visibleItems.length > 0 && (
          <div className="ws-feed-list" aria-busy={loading}>
            {visibleItems.map((item) => {
              const url = postUrl(item);
              const type = item.type as SubmissionType;
              return (
                <article className="ws-feed-card" key={item.id}>
                  <div className="ws-feed-avatar" aria-hidden="true">
                    {initials(item.studentName)}
                  </div>
                  <div className="ws-feed-copy">
                    <div className="ws-feed-title-row">
                      <div>
                        <h3>{item.studentName}</h3>
                        <p>{postDetails(item) || item.studentEmail}</p>
                      </div>
                      <span className="ws-badge type">
                        {SUBMISSION_TYPE_LABELS[type]}
                      </span>
                    </div>
                    {item.testimonialText && (
                      <p className="ws-feed-text">{item.testimonialText}</p>
                    )}
                    <div className="ws-feed-footer">
                      <span>Approved post · {formatDateShort(item.createdAt)}</span>
                      {url ? (
                        <a
                          href={url}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="ws-feed-link"
                        >
                          {item.type === 'testimonial_video'
                            ? 'View testimonial'
                            : 'View LinkedIn post'}
                        </a>
                      ) : (
                        <span className="ws-cell-muted">Post link unavailable</span>
                      )}
                      <button
                        type="button"
                        className="report-trigger-btn"
                        onClick={() =>
                          setReportTarget({
                            id: item.id,
                            label: `${item.studentName} · ${SUBMISSION_TYPE_LABELS[type]}`,
                          })
                        }
                      >
                        Report post
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {reportTarget && (
        <ReportModal
          targetType="post"
          targetId={reportTarget.id}
          targetLabel={reportTarget.label}
          onClose={() => setReportTarget(null)}
          onSubmitted={(res) => {
            setNotice(res.message);
            setError(null);
          }}
        />
      )}
    </div>
  );
}
