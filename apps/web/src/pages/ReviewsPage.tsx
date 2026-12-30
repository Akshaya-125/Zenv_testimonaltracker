import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  PROFILE_DIRECTORY_SORT_LABELS,
  PROFILE_DIRECTORY_SORTS,
  PROFILE_REVIEW_ORDER_LABELS,
  PROFILE_REVIEW_ORDERS,
  type ProfileDirectorySort,
  type ProfileLikeResponse,
  type ProfileReviewDirectoryItem,
  type ProfileReviewDirectoryResponse,
  type ProfileReviewOrder,
} from '@zenv/shared';
import { apiFetch, clearAuth, getToken } from '../lib/api';
import { apiCacheKey, invalidateClientCache, peekClientCache } from '../lib/clientCache';
import { ReportModal } from '../components/ReportModal';
import { ReviewsCardsSkeleton } from '../components/Skeletons';

type DirectoryFilters = {
  q: string;
  university: string;
  program: string;
  branch: string;
  location: string;
  role: string;
};

function directoryParams(
  reviewOrder: ProfileReviewOrder,
  profileSort: ProfileDirectorySort,
  filters: DirectoryFilters,
): URLSearchParams {
  const params = new URLSearchParams({ reviewOrder, profileSort });
  for (const [key, value] of Object.entries(filters)) {
    if (value.trim()) params.set(key, value.trim());
  }
  return params;
}

function directoryCacheKey(
  reviewOrder: ProfileReviewOrder,
  profileSort: ProfileDirectorySort,
  filters: DirectoryFilters,
): string {
  return apiCacheKey(
    `/api/reviews/profiles?${directoryParams(reviewOrder, profileSort, filters).toString()}`,
    getToken(),
  );
}

const DEFAULT_FILTERS: DirectoryFilters = {
  q: '',
  university: '',
  program: '',
  branch: '',
  location: '',
  role: '',
};

function initials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'U'
  );
}

function formatDate(value: string): string {
  return new Date(value).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function ReviewsPage() {
  const navigate = useNavigate();
  const [reviewOrder, setReviewOrder] = useState<ProfileReviewOrder>('asc');
  const [profileSort, setProfileSort] = useState<ProfileDirectorySort>('score');
  const [searchDraft, setSearchDraft] = useState('');
  const [universityDraft, setUniversityDraft] = useState('');
  const [programDraft, setProgramDraft] = useState('');
  const [branchDraft, setBranchDraft] = useState('');
  const [locationDraft, setLocationDraft] = useState('');
  const [roleDraft, setRoleDraft] = useState('');
  const [filters, setFilters] = useState<DirectoryFilters>(DEFAULT_FILTERS);
  const [data, setData] = useState<ProfileReviewDirectoryResponse | null>(
    () => peekClientCache<ProfileReviewDirectoryResponse>(directoryCacheKey('asc', 'score', DEFAULT_FILTERS)) ?? null,
  );
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(
    () => !peekClientCache<ProfileReviewDirectoryResponse>(directoryCacheKey('asc', 'score', DEFAULT_FILTERS)),
  );
  const [busyProfileId, setBusyProfileId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    targetType: 'profile' | 'comment';
    targetId: string;
    targetLabel: string;
  } | null>(null);

  async function load(force = false) {
    const key = directoryCacheKey(reviewOrder, profileSort, filters);
    if (force) invalidateClientCache(key);
    const cached = peekClientCache<ProfileReviewDirectoryResponse>(key);
    if (cached) {
      setData(cached);
      setDrafts((prev) => {
        const next = { ...prev };
        for (const item of cached.items) {
          if (item.id in next) continue;
          const mine = item.reviews.find((r) => r.reviewerUserId === cached.viewerUserId);
          next[item.id] = mine?.comment ?? '';
        }
        return next;
      });
      setLoading(false);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const params = directoryParams(reviewOrder, profileSort, filters);
      const res = await apiFetch<ProfileReviewDirectoryResponse>(
        `/api/reviews/profiles?${params.toString()}`,
      );
      setData(res);
      setDrafts((prev) => {
        const next = { ...prev };
        for (const item of res.items) {
          if (item.id in next) continue;
          const mine = item.reviews.find((r) => r.reviewerUserId === res.viewerUserId);
          next[item.id] = mine?.comment ?? '';
        }
        return next;
      });
    } catch (err: any) {
      if (err?.status === 401) {
        clearAuth();
        navigate('/login', { replace: true });
        return;
      }
      setError(err?.message || 'Failed to load profile reviews.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!getToken()) {
      navigate('/login', { replace: true });
      return;
    }
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reviewOrder, profileSort, filters, navigate]);

  function applyFilters() {
    setFilters({
      q: searchDraft,
      university: universityDraft,
      program: programDraft,
      branch: branchDraft,
      location: locationDraft,
      role: roleDraft,
    });
  }

  function clearFilters() {
    setSearchDraft('');
    setUniversityDraft('');
    setProgramDraft('');
    setBranchDraft('');
    setLocationDraft('');
    setRoleDraft('');
    setFilters({ q: '', university: '', program: '', branch: '', location: '', role: '' });
  }

  async function setReaction(item: ProfileReviewDirectoryItem, reaction: 'like' | 'dislike') {
    setBusyProfileId(item.id);
    setError(null);
    setNotice(null);
    try {
      const removing = item.viewerReaction === reaction;
      const res = await apiFetch<ProfileLikeResponse>(
        `/api/reviews/profiles/${item.id}/reaction`,
        removing
          ? { method: 'DELETE' }
          : { method: 'POST', body: JSON.stringify({ reaction }) },
      );
      setData((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((p) =>
                p.id === item.id
                  ? {
                      ...p,
                      likeCount: res.likeCount,
                      dislikeCount: res.dislikeCount,
                      reactionScore: res.reactionScore,
                      isViewerLiked: res.reaction === 'like',
                      viewerReaction: res.reaction,
                      goodProfile: res.likeCount > 0,
                    }
                  : p,
              ),
            }
          : prev,
      );
      setNotice(
        res.reaction === 'like'
          ? 'Profile liked.'
          : res.reaction === 'dislike'
            ? 'Profile disliked.'
            : 'Reaction removed.',
      );
      await load(true);
    } catch (err: any) {
      setError(err?.message || 'Could not update reaction.');
    } finally {
      setBusyProfileId(null);
    }
  }

  async function saveReview(item: ProfileReviewDirectoryItem) {
    const comment = (drafts[item.id] ?? '').trim();
    if (!comment) {
      setError('Write a short review before saving.');
      return;
    }

    setBusyProfileId(item.id);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/reviews/profiles/${item.id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({ comment }),
      });
      setNotice('Review saved.');
      await load(true);
    } catch (err: any) {
      setError(err?.message || 'Could not save review.');
    } finally {
      setBusyProfileId(null);
    }
  }

  async function deleteReview(item: ProfileReviewDirectoryItem) {
    setBusyProfileId(item.id);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/reviews/profiles/${item.id}/reviews`, { method: 'DELETE' });
      setDrafts((prev) => ({ ...prev, [item.id]: '' }));
      setNotice('Review removed.');
      await load(true);
    } catch (err: any) {
      setError(err?.message || 'Could not remove review.');
    } finally {
      setBusyProfileId(null);
    }
  }

  return (
    <div className="container">
      <div className="page-header page-header-row">
        <div>
          <p className="page-kicker">Community reviews</p>
          <h1 className="page-title">Profile reviews</h1>
          <p className="page-lead">
            Like profiles you find useful and leave a short review telling others why the profile is good.
            Likes and reviews come from other signed-in members — you cannot like or review your own profile.
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate('/profile')}>
            My profile
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void load(true)} disabled={loading}>
            Refresh
          </button>
        </div>
      </div>

      <div className="card reviews-toolbar">
        <div className="card-header reviews-toolbar-header">
          <div>
            <h2 className="card-title">Find candidates</h2>
            <p className="card-desc">Filter the community directory, then sort profiles by the order that matters to you.</p>
          </div>
          {data && <span className="reviews-result-count">{data.total} profile{data.total === 1 ? '' : 's'}</span>}
        </div>
        <div className="card-body reviews-toolbar-body">
          <div className="reviews-control-group">
            <span className="reviews-control-label">Review order</span>
            <div className="reviews-segment" role="group" aria-label="Review order">
              {PROFILE_REVIEW_ORDERS.map((order) => (
                <button
                  key={order}
                  type="button"
                  className={'reviews-segment-btn' + (reviewOrder === order ? ' active' : '')}
                  onClick={() => setReviewOrder(order)}
                  aria-pressed={reviewOrder === order}
                >
                  {PROFILE_REVIEW_ORDER_LABELS[order]}
                </button>
              ))}
            </div>
            <span className="field-hint">Choose which reviews appear first.</span>
          </div>

          <div className="reviews-control-group">
            <label className="reviews-control-label" htmlFor="profileSort">Sort candidates</label>
            <select
              id="profileSort"
              className="select"
              value={profileSort}
              onChange={(e) => setProfileSort(e.target.value as ProfileDirectorySort)}
            >
              {PROFILE_DIRECTORY_SORTS.map((sort) => (
                <option key={sort} value={sort}>
                  {PROFILE_DIRECTORY_SORT_LABELS[sort]}
                </option>
              ))}
            </select>
            <span className="field-hint">Ranked by net reactions scaled by each account&apos;s trust score.</span>
          </div>
        </div>
        <div className="card-body reviews-filter-grid">
          <div className="reviews-filter-search">
            <label className="reviews-control-label" htmlFor="profileSearch">Search candidates</label>
            <input
              id="profileSearch"
              className="input"
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  applyFilters();
                }
              }}
              placeholder="Name or email..."
            />
          </div>
          <div>
            <label className="reviews-control-label" htmlFor="filterUniversity">University</label>
            <input id="filterUniversity" className="input" value={universityDraft} onChange={(e) => setUniversityDraft(e.target.value)} placeholder="Any university" />
          </div>
          <div>
            <label className="reviews-control-label" htmlFor="filterProgram">Program</label>
            <input id="filterProgram" className="input" value={programDraft} onChange={(e) => setProgramDraft(e.target.value)} placeholder="Any program" />
          </div>
          <div>
            <label className="reviews-control-label" htmlFor="filterBranch">Branch</label>
            <input id="filterBranch" className="input" value={branchDraft} onChange={(e) => setBranchDraft(e.target.value)} placeholder="Any branch" />
          </div>
          <div>
            <label className="reviews-control-label" htmlFor="filterLocation">Location</label>
            <input id="filterLocation" className="input" value={locationDraft} onChange={(e) => setLocationDraft(e.target.value)} placeholder="Any location" />
          </div>
          <div>
            <label className="reviews-control-label" htmlFor="filterRole">Role</label>
            <select id="filterRole" className="select" value={roleDraft} onChange={(e) => setRoleDraft(e.target.value)}>
              <option value="">All roles</option>
              <option value="candidate">Candidate</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div className="reviews-filter-actions">
            <button type="button" className="btn btn-primary btn-sm" onClick={applyFilters}>Apply filters</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>Clear</button>
          </div>
        </div>
      </div>

      {error && <div className="alert alert-error reviews-alert" role="alert">{error}</div>}
      {notice && <div className="alert alert-success reviews-alert" role="status">{notice}</div>}

      {!data && loading ? (
        <ReviewsCardsSkeleton />
      ) : !data ? (
        !error ? (
          <ReviewsCardsSkeleton />
        ) : null
      ) : data.items.length === 0 ? (
        <div className="card"><div className="empty-state">No profiles found yet.</div></div>
      ) : (
        <section className="reviews-results" aria-busy={loading}>
          <div className="reviews-results-head">
            <div>
              <h2>Candidate profiles</h2>
              <p>Review a profile, react to it, or leave a short review for the community.</p>
            </div>
            {data && <span>{data.items.length} shown</span>}
          </div>
          <div className="reviews-grid">
          {data?.items.map((item) => {
            const myReview = item.reviews.find((r) => r.reviewerUserId === data.viewerUserId);
            const busy = busyProfileId === item.id;
            return (
              <article className="card review-profile-card" key={item.id}>
                <div className="review-profile-head">
                  <div className="review-profile-identity">
                    <span className="review-profile-avatar-wrap">
                      {item.profilePhotoUrl ? (
                        <img src={item.profilePhotoUrl} alt="" className="review-profile-avatar" />
                      ) : (
                        <span className="review-profile-avatar review-profile-avatar-fallback">
                          {initials(item.name)}
                        </span>
                      )}
                    </span>
                    <div className="review-profile-names">
                      <h2 className="review-profile-name">{item.name}</h2>
                      <div className="review-profile-badges">
                        <span className="badge badge-type">
                          {item.role === 'admin' ? 'Admin' : 'Candidate'}
                        </span>
                        {item.isCampusAmbassador && (
                          <span className="badge badge-ambassador" title="Verified campus ambassador">
                            <span className="badge-dot" aria-hidden="true" />Campus Ambassador
                          </span>
                        )}
                        {item.isOwnProfile && <span className="badge badge-pending">Your profile</span>}
                        {item.goodProfile && (
                          <span className="badge badge-approved" title="Liked by at least one other member">
                            <span className="badge-dot" aria-hidden="true" />Good profile
                          </span>
                        )}
                        <span className="badge badge-pending">Score: {item.reactionScore}</span>
                        <span className="badge badge-pending" title="Trust score from verified reports; affects profile reach">
                          Account score: {item.accountScore}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="review-reaction-actions" aria-label="Candidate reaction">
                    <button
                      type="button"
                      className={'review-reaction-btn like' + (item.viewerReaction === 'like' ? ' active' : '')}
                      onClick={() => setReaction(item, 'like')}
                      disabled={item.isOwnProfile || busy}
                      aria-pressed={item.viewerReaction === 'like'}
                    >
                      <span>Like</span>
                      <strong>{item.likeCount}</strong>
                    </button>
                    <button
                      type="button"
                      className={'review-reaction-btn dislike' + (item.viewerReaction === 'dislike' ? ' active' : '')}
                      onClick={() => setReaction(item, 'dislike')}
                      disabled={item.isOwnProfile || busy}
                      aria-pressed={item.viewerReaction === 'dislike'}
                    >
                      <span>Dislike</span>
                      <strong>{item.dislikeCount}</strong>
                    </button>
                    {!item.isOwnProfile && (
                      <button
                        type="button"
                        className="report-trigger-btn outline"
                        onClick={() =>
                          setReportTarget({
                            targetType: 'profile',
                            targetId: item.id,
                            targetLabel: item.name,
                          })
                        }
                      >
                        Report
                      </button>
                    )}
                  </div>
                </div>

                <div className="review-profile-body">
                  <div className="review-profile-meta">
                    <span className="detail-value">{item.email}</span>
                    {item.location && <span className="detail-value muted">📍 {item.location}</span>}
                    {item.branch && <span className="detail-value muted">Branch: {item.branch}</span>}
                    {item.university && <span className="detail-value muted">{item.university}</span>}
                    {(item.linkedinUrl || item.githubUrl) && (
                      <span className="review-profile-links">
                        {item.linkedinUrl && (
                          <a href={item.linkedinUrl} target="_blank" rel="noreferrer">LinkedIn ↗</a>
                        )}
                        {item.githubUrl && (
                          <a href={item.githubUrl} target="_blank" rel="noreferrer">GitHub ↗</a>
                        )}
                      </span>
                    )}
                  </div>

                  <div className="review-section-title">
                    <span>Reviews</span>
                    <span className="review-count">{item.reviewCount}</span>
                  </div>

                  {item.reviews.length === 0 ? (
                    <p className="review-empty">No reviews yet. Be the first to say why this profile is good.</p>
                  ) : (
                    <div className="review-list">
                      {item.reviews.map((review) => (
                        <div className="review-item" key={review.id}>
                          <span className="review-item-avatar-wrap">
                            {review.reviewerPhotoUrl ? (
                              <img src={review.reviewerPhotoUrl} alt="" className="review-item-avatar" />
                            ) : (
                              <span className="review-item-avatar review-item-avatar-fallback">
                                {initials(review.reviewerName)}
                              </span>
                            )}
                          </span>
                          <div className="review-item-content">
                            <div className="review-item-head">
                              <strong>{review.reviewerName}</strong>
                              <span>
                                <time dateTime={review.createdAt}>{formatDate(review.createdAt)}</time>
                                {review.reviewerUserId !== data.viewerUserId && (
                                  <>
                                    {' · '}
                                    <button
                                      type="button"
                                      className="report-trigger-btn"
                                      onClick={() =>
                                        setReportTarget({
                                          targetType: 'comment',
                                          targetId: review.id,
                                          targetLabel: `Comment by ${review.reviewerName}: ${review.comment}`,
                                        })
                                      }
                                    >
                                      Report
                                    </button>
                                  </>
                                )}
                              </span>
                            </div>
                            <p>{review.comment}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {!item.isOwnProfile && (
                    <div className="review-compose">
                      <label className="label" htmlFor={`review-${item.id}`}>
                        {myReview ? 'Edit your review' : 'Add a short review'}
                      </label>
                      <textarea
                        id={`review-${item.id}`}
                        className="textarea"
                        placeholder="What makes this profile good or trustworthy?"
                        value={drafts[item.id] ?? ''}
                        maxLength={500}
                        onChange={(e) =>
                          setDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                      />
                      <div className="review-compose-actions">
                        <span className="field-hint">{(drafts[item.id] ?? '').length}/500</span>
                        <div>
                          {myReview && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => deleteReview(item)}
                              disabled={busy}
                            >
                              Remove
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => saveReview(item)}
                            disabled={busy}
                          >
                            {busy ? 'Saving...' : 'Save review'}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
          </div>
        </section>
      )}

      {reportTarget && (
        <ReportModal
          targetType={reportTarget.targetType}
          targetId={reportTarget.targetId}
          targetLabel={reportTarget.targetLabel}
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
