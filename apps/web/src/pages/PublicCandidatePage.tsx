import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { PublicCandidateProfile, ReportTargetType } from '@zenv/shared';
import { apiFetch, getAuthUser, getToken } from '../lib/api';
import { apiCacheKey, peekClientCache } from '../lib/clientCache';
import { formatDateShort } from '../lib/format';
import { ReportModal } from '../components/ReportModal';
import { PublicCandidateSkeleton } from '../components/Skeletons';

function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || 'U';
}

function publicProfileKey(id?: string): string {
  return apiCacheKey(`/api/auth/public/candidates/${id ?? ''}`, getToken());
}

export function PublicCandidatePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<PublicCandidateProfile | null>(
    () => peekClientCache<PublicCandidateProfile>(publicProfileKey(id)) ?? null,
  );
  const [loading, setLoading] = useState(
    () => !peekClientCache<PublicCandidateProfile>(publicProfileKey(id)),
  );
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    targetType: ReportTargetType;
    targetId: string;
    targetLabel: string;
  } | null>(null);
  const [reportNotice, setReportNotice] = useState<string | null>(null);
  const viewer = getAuthUser();

  useEffect(() => {
    if (!id) {
      navigate('/', { replace: true });
      return;
    }
    const cached = peekClientCache<PublicCandidateProfile>(publicProfileKey(id));
    if (cached) {
      setProfile(cached);
      setLoading(false);
      setError(null);
      return;
    }
    let cancelled = false;
    setProfile(null);
    setError(null);
    setLoading(true);
    apiFetch<PublicCandidateProfile>(`/api/auth/public/candidates/${id}`)
      .then((res) => {
        if (cancelled) return;
        setProfile(res);
      })
      .catch((err: any) => {
        if (cancelled) return;
        setError(err?.message || 'Candidate profile not found.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id, navigate]);

  async function copyLink() {
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopyError('Could not copy the profile link. Copy the address from your browser.');
    }
  }

  if (loading) return <PublicCandidateSkeleton />;
  if (error || !profile) return <div className="container"><div className="card"><div className="empty-state"><p className="empty-title">Profile unavailable</p><p className="empty-text">{error}</p></div></div></div>;

  return (
    <div className="container public-candidate-page">
      <div className="card public-candidate-card">
        {copyError && <div className="alert alert-error" role="alert">{copyError}</div>}
        {reportNotice && <div className="alert alert-success" role="status">{reportNotice}</div>}
        <div className="public-candidate-header">
          <div className="public-candidate-identity">
            {profile.profilePhotoUrl ? (
              <img src={profile.profilePhotoUrl} alt="" className="public-candidate-avatar" />
            ) : (
              <span className="public-candidate-avatar public-candidate-avatar-fallback">{initials(profile.name)}</span>
            )}
            <div>
              <p className="page-kicker">ZenV Candidate</p>
              <h1 className="public-candidate-name">{profile.name}</h1>
              <div className="public-candidate-badges">
                <span className="badge badge-type">Candidate</span>
                {profile.isCampusAmbassador && (
                  <span className="badge badge-ambassador" title="Verified campus ambassador">
                    <span className="badge-dot" aria-hidden="true" />Campus Ambassador
                  </span>
                )}
                <span className="badge badge-pending">Score: {profile.reactionScore}</span>
                <span className="badge badge-pending" title="Trust score from verified reports; affects profile reach">
                  Account score: {profile.accountScore}
                </span>
              </div>
            </div>
          </div>
          <div className="action-row">
            <button type="button" className="btn btn-secondary btn-sm" onClick={copyLink}>
              {copied ? 'Link copied' : 'Copy profile link'}
            </button>
            {viewer && viewer.id !== profile.id && (
              <button
                type="button"
                className="report-trigger-btn outline"
                onClick={() =>
                  setReportTarget({
                    targetType: 'profile',
                    targetId: profile.id,
                    targetLabel: profile.name,
                  })
                }
              >
                Report profile
              </button>
            )}
          </div>
        </div>

        <div className="public-candidate-body">
          <div className="public-candidate-details">
            {profile.location && <span>Location: {profile.location}</span>}
            {profile.university && <span>University: {profile.university}</span>}
            {profile.program && <span>Program: {profile.program}</span>}
            {profile.branch && <span>Branch: {profile.branch}</span>}
            <span>Member since {formatDateShort(profile.createdAt)}</span>
            {(profile.linkedinUrl || profile.githubUrl) && (
              <span className="public-candidate-links">
                {profile.linkedinUrl && <a href={profile.linkedinUrl} target="_blank" rel="noreferrer">LinkedIn ↗</a>}
                {profile.githubUrl && <a href={profile.githubUrl} target="_blank" rel="noreferrer">GitHub ↗</a>}
              </span>
            )}
          </div>

          <div className="public-candidate-stats">
            <div><strong>{profile.likeCount}</strong><span>Likes</span></div>
            <div><strong>{profile.dislikeCount}</strong><span>Dislikes</span></div>
            <div><strong>{profile.reviewCount}</strong><span>Reviews</span></div>
          </div>

          <div className="public-candidate-reviews">
            <h2>Community reviews</h2>
            {profile.reviews.length === 0 ? (
              <p>No reviews yet.</p>
            ) : profile.reviews.map((review) => (
              <article key={review.id}>
                <div>
                  {review.reviewerPhotoUrl ? (
                    <img src={review.reviewerPhotoUrl} alt="" />
                  ) : (
                    <span>{initials(review.reviewerName)}</span>
                  )}
                  <strong>{review.reviewerName}</strong>
                  <time dateTime={review.createdAt}>{formatDateShort(review.createdAt)}</time>
                  {viewer && viewer.id !== review.reviewerUserId && (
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
                  )}
                </div>
                <p>{review.comment}</p>
              </article>
            ))}
          </div>
        </div>
      </div>
      {reportTarget && (
        <ReportModal
          targetType={reportTarget.targetType}
          targetId={reportTarget.targetId}
          targetLabel={reportTarget.targetLabel}
          onClose={() => setReportTarget(null)}
          onSubmitted={(res) => {
            setReportNotice(res.message);
            setCopyError(null);
          }}
        />
      )}
    </div>
  );
}
