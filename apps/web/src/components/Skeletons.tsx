import type { ReactNode } from 'react';
import { Skeleton, SkeletonLines, SkeletonStatus, SkeletonTableRows } from './Skeleton';

/* ------------------------------------------------------------------ */
/* Candidate dashboard                                                 */
/* ------------------------------------------------------------------ */

export function CandidateNotificationsSkeleton() {
  return (
    <div aria-busy="true">
      <SkeletonStatus label="Loading notifications" />
      {Array.from({ length: 4 }, (_, i) => (
        <div className="candidate-notification skel-no-hover" key={i} aria-hidden="true">
          <Skeleton height={14} width={`${34 + (i % 3) * 11}%`} />
          <Skeleton height={12} width="88%" />
          <Skeleton height={11} width={88} />
        </div>
      ))}
    </div>
  );
}

export function CandidateReferralsSkeleton() {
  return (
    <div className="table-wrap" aria-busy="true">
      <SkeletonStatus label="Loading referrals" />
      <table className="table" style={{ minWidth: 760 }} aria-busy="true">
        <thead>
          <tr>
            <th>Person</th>
            <th>Referral ID</th>
            <th>Status</th>
            <th>Created</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          <SkeletonTableRows
            rows={3}
            columns={[
              { kind: 'pair' },
              { kind: 'text', width: 110 },
              { kind: 'badge', width: 90 },
              { kind: 'text', width: 80 },
              { kind: 'button', width: 72 },
            ]}
          />
        </tbody>
      </table>
    </div>
  );
}

export function CandidateTimelineSkeleton() {
  return (
    <div className="candidate-timeline" aria-busy="true">
      <SkeletonStatus label="Loading submission timeline" />
      {Array.from({ length: 4 }, (_, i) => (
        <div className="candidate-timeline-step" key={i} aria-hidden="true">
          <Skeleton circle width={31} height={31} style={{ zIndex: 1 }} />
          <div className="skel-stack" style={{ width: '100%' }}>
            <Skeleton height={13} width="62%" />
            <Skeleton height={11} width="94%" />
            <Skeleton height={11} width="76%" />
          </div>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Member feed                                                         */
/* ------------------------------------------------------------------ */

export function FeedCardsSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="member-feed-grid" aria-busy="true">
      <SkeletonStatus label="Loading approved posts" />
      {Array.from({ length: count }, (_, i) => (
        <article className="card member-feed-card" key={i} aria-hidden="true">
          <div className="card-body">
            <div className="member-feed-card-head">
              <div className="skel-stack" style={{ flex: 1 }}>
                <Skeleton height={15} width="52%" />
                <Skeleton height={11} width={96} />
              </div>
              <Skeleton pill height={25} width={118} />
            </div>
            <div style={{ marginTop: 14 }}>
              <SkeletonLines lines={3} widths={['100%', '96%', '62%']} gap={8} />
            </div>
            <Skeleton height={12} width="58%" style={{ marginTop: 10 }} />
            <div
              className="member-feed-actions"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}
            >
              <Skeleton radius={8} height={32} width={124} />
              <Skeleton height={14} width={72} />
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Reviews directory                                                   */
/* ------------------------------------------------------------------ */

export function ReviewsCardsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <section className="reviews-results" aria-busy="true">
      <SkeletonStatus label="Loading profiles and reviews" />
      <div className="reviews-results-head">
        <div>
          <h2>Candidate profiles</h2>
          <p>Review a profile, react to it, or leave a short review for the community.</p>
        </div>
        <Skeleton height={14} width={64} />
      </div>
      <div className="reviews-grid">
        {Array.from({ length: count }, (_, i) => (
          <article className="card review-profile-card" key={i} aria-hidden="true">
            <div className="review-profile-head">
              <div className="review-profile-identity">
                <Skeleton circle width={52} height={52} />
                <div className="skel-stack" style={{ flex: 1, maxWidth: 240 }}>
                  <Skeleton height={16} width="68%" />
                  <div style={{ display: 'flex', gap: 6 }}>
                    <Skeleton pill height={22} width={76} />
                    <Skeleton pill height={22} width={96} />
                  </div>
                </div>
              </div>
              <div className="skel-checks">
                <Skeleton pill height={38} width={82} />
                <Skeleton pill height={38} width={82} />
              </div>
            </div>
            <div className="review-profile-body">
              <div className="review-profile-meta">
                <Skeleton height={12} width="58%" />
                <Skeleton height={12} width="72%" />
                <Skeleton height={12} width="48%" />
              </div>
              <div className="review-section-title">
                <Skeleton height={12} width={84} />
                <Skeleton pill height={20} width={24} />
              </div>
              <div className="review-list">
                {[0, 1].map((item) => (
                  <div className="review-item" key={item}>
                    <Skeleton circle width={32} height={32} />
                    <div className="review-item-content">
                      <div className="review-item-head">
                        <Skeleton height={12} width={110} />
                        <Skeleton height={11} width={64} />
                      </div>
                      <Skeleton height={12} width="92%" style={{ marginTop: 8 }} />
                      <Skeleton height={12} width="64%" style={{ marginTop: 6 }} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="review-compose">
                <Skeleton height={12} width={96} style={{ marginBottom: 8 }} />
                <Skeleton radius={10} height={88} width="100%" />
                <div className="review-compose-actions">
                  <Skeleton height={12} width={48} />
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Skeleton radius={8} height={34} width={78} />
                    <Skeleton radius={8} height={34} width={64} />
                  </div>
                </div>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Profile (own)                                                       */
/* ------------------------------------------------------------------ */

export function ProfileSummarySkeleton() {
  return (
    <div className="card-body" style={{ textAlign: 'center' }} aria-busy="true">
      <SkeletonStatus label="Loading profile summary" />
      <div className="profile-avatar-wrap">
        <Skeleton circle width="100%" height="100%" />
      </div>
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <Skeleton height={20} width="62%" />
      </div>
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: 8 }}>
        <Skeleton height={14} width="80%" />
      </div>
      <div style={{ marginTop: 12, display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
        <Skeleton pill height={26} width={90} />
        <Skeleton pill height={26} width={134} />
      </div>
      <div className="profile-photo-actions">
        <Skeleton radius={8} height={34} width={116} />
      </div>
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: 12 }}>
        <Skeleton height={11} width="76%" />
      </div>
      <div className="profile-summary-meta">
        <div className="profile-summary-meta-row">
          <Skeleton height={12} width={92} />
          <Skeleton height={12} width={34} />
        </div>
        <div className="profile-summary-meta-row">
          <Skeleton height={12} width={92} />
          <Skeleton height={12} width={84} />
        </div>
      </div>
    </div>
  );
}

export function ProfileDetailsSkeleton() {
  return (
    <div className="profile-overview" aria-hidden="true">
      <div className="profile-overview-header">
        <div className="skel-stack" style={{ flex: 1, maxWidth: 360 }}>
          <Skeleton height={17} width="48%" />
          <Skeleton height={12} width="88%" />
        </div>
        <Skeleton radius={8} height={34} width={104} />
      </div>
      <div className="profile-overview-grid">
        {Array.from({ length: 8 }, (_, i) => (
          <div className="profile-overview-item" key={i}>
            <Skeleton height={11} width="38%" />
            <Skeleton height={14} width="74%" />
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Public candidate profile                                            */
/* ------------------------------------------------------------------ */

export function PublicCandidateSkeleton() {
  return (
    <div className="container public-candidate-page" aria-busy="true">
      <SkeletonStatus label="Loading candidate profile" />
      <div className="card public-candidate-card" aria-hidden="true">
        <div className="public-candidate-header">
          <div className="public-candidate-identity">
            <Skeleton circle width={72} height={72} style={{ flexShrink: 0 }} />
            <div className="skel-stack" style={{ flex: 1, minWidth: 0 }}>
              <Skeleton pill height={20} width={112} />
              <Skeleton height={26} width="min(260px, 70%)" />
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
                <Skeleton pill height={25} width={86} />
                <Skeleton pill height={25} width={108} />
                <Skeleton pill height={25} width={122} />
              </div>
            </div>
          </div>
          <div className="action-row">
            <Skeleton radius={8} height={34} width={132} />
            <Skeleton radius={8} height={32} width={112} />
          </div>
        </div>

        <div className="public-candidate-body">
          <div className="public-candidate-details">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} height={13} width={i % 2 === 0 ? '82%' : '68%'} />
            ))}
          </div>

          <div className="public-candidate-stats">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} style={{ justifyItems: 'center' }}>
                <Skeleton height={22} width={44} />
                <Skeleton height={12} width={64} />
              </div>
            ))}
          </div>

          <div className="public-candidate-reviews">
            <Skeleton height={18} width={168} style={{ marginBottom: 14 }} />
            {Array.from({ length: 2 }, (_, i) => (
              <article key={i}>
                <div>
                  <Skeleton circle width={30} height={30} />
                  <Skeleton height={13} width={128} />
                  <Skeleton height={11} width={74} style={{ marginLeft: 'auto' }} />
                </div>
                <Skeleton height={12} width="90%" style={{ marginTop: 10 }} />
                <Skeleton height={12} width="58%" style={{ marginTop: 6 }} />
              </article>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Auth status & route fallbacks                                       */
/* ------------------------------------------------------------------ */

export function AuthStatusSkeleton({ label }: { label: string }) {
  return (
    <div aria-busy="true">
      <SkeletonStatus label={label} />
      <div className="skel-status-box" aria-hidden="true">
        <SkeletonLines lines={2} widths={['62%', '88%']} gap={8} />
      </div>
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: 20 }}>
        <Skeleton radius={10} height={44} width={150} />
      </div>
    </div>
  );
}

export function AuthRouteSkeleton() {
  return (
    <div className="container" aria-busy="true">
      <SkeletonStatus label="Loading sign-in" />
      <div className="login-wrap">
        <div className="skel-center" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: 20 }}>
          <Skeleton pill height={22} width={136} style={{ marginBottom: 12 }} />
          <Skeleton height={34} width={240} style={{ marginBottom: 12 }} />
          <Skeleton height={14} width="min(420px, 84vw)" />
        </div>
        <div className="card login-card">
          <div className="card-body" aria-hidden="true">
            <Skeleton radius={10} height={42} width="100%" style={{ marginBottom: 22 }} />
            <div className="skel-checks" style={{ marginBottom: 22 }}>
              <Skeleton radius={10} height={54} width="48%" style={{ flex: 1 }} />
              <Skeleton radius={10} height={54} width="48%" style={{ flex: 1 }} />
            </div>
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} style={{ marginBottom: 18 }}>
                <Skeleton height={12} width={104} style={{ marginBottom: 8 }} />
                <Skeleton radius={8} height={46} width="100%" />
              </div>
            ))}
            <Skeleton radius={10} height={46} width="100%" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function PageRouteSkeleton() {
  return (
    <div className="container" aria-busy="true">
      <SkeletonStatus label="Loading page" />
      <div className="page-header">
        <Skeleton pill height={22} width={132} style={{ marginBottom: 12 }} />
        <Skeleton height={34} width={290} style={{ marginBottom: 12 }} />
        <Skeleton height={14} width="min(520px, 90%)" />
      </div>
      <div className="stats-grid">
        {Array.from({ length: 4 }, (_, i) => (
          <div className={'stat-card' + (i === 0 ? ' accent' : '')} key={i} aria-hidden="true">
            <Skeleton height={11} width={104} />
            <Skeleton height={32} width={62} style={{ marginTop: 12 }} />
            <Skeleton height={12} width={132} style={{ marginTop: 12 }} />
          </div>
        ))}
      </div>
      <div className="card">
        <div className="card-header">
          <Skeleton height={18} width={180} />
        </div>
        <div className="table-wrap">
          <table className="table" aria-hidden="true">
            <tbody>
              <SkeletonTableRows
                rows={4}
                columns={[
                  { kind: 'text', width: 100 },
                  { kind: 'badge', width: 110 },
                  { kind: 'pair' },
                  { kind: 'badge', width: 90 },
                  { kind: 'text', width: 80 },
                ]}
              />
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function FormRouteSkeleton() {
  return (
    <div className="container" aria-busy="true">
      <SkeletonStatus label="Loading form" />
      <div className="page-header" aria-hidden="true">
        <Skeleton pill height={22} width={136} style={{ marginBottom: 12 }} />
        <Skeleton height={34} width="min(340px, 80vw)" style={{ marginBottom: 12 }} />
        <Skeleton height={14} width="min(540px, 90%)" />
      </div>
      <div className="card" aria-hidden="true">
        <div className="card-header">
          <div className="skel-stack" style={{ flex: 1, maxWidth: 420 }}>
            <Skeleton height={18} width={180} />
            <Skeleton height={12} width="90%" />
          </div>
        </div>
        <div className="card-body">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} style={{ marginBottom: 20 }}>
              <Skeleton height={12} width={110 + (i % 3) * 28} style={{ marginBottom: 8 }} />
              <Skeleton radius={8} height={44} width="100%" />
            </div>
          ))}
          <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
            <Skeleton radius={8} height={40} width={104} />
            <Skeleton radius={8} height={40} width={172} />
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdminRouteSkeleton() {
  return (
    <div aria-busy="true">
      <SkeletonStatus label="Loading workspace" />
      <div className="ws-page-head">
        <div className="ws-page-head-copy">
          <Skeleton height={12} width={124} style={{ marginBottom: 10 }} />
          <Skeleton height={28} width={230} style={{ marginBottom: 10 }} />
          <Skeleton height={13} width="min(480px, 80vw)" />
        </div>
      </div>
      <div className="ws-stat-grid">
        {Array.from({ length: 3 }, (_, i) => (
          <div className={'ws-stat' + (i === 0 ? ' ws-stat-lead' : '')} key={i} aria-hidden="true">
            <div className="ws-stat-head">
              <Skeleton height={11} width={100} />
              <Skeleton radius={9} width={30} height={30} />
            </div>
            <div className="ws-stat-value">
              <Skeleton height={28} width={64} />
            </div>
            <div className="ws-stat-meta">
              <Skeleton height={12} width="78%" />
            </div>
          </div>
        ))}
      </div>
      <section className="ws-panel" aria-hidden="true">
        <div className="ws-panel-head">
          <Skeleton height={18} width={180} />
        </div>
        <div className="ws-table-wrap">
          <table className="ws-table">
            <tbody>
              <SkeletonTableRows
                rows={5}
                columns={[
                  { kind: 'text', width: 90 },
                  { kind: 'badge', width: 112 },
                  { kind: 'pair' },
                  { kind: 'text', width: 130 },
                  { kind: 'badge', width: 88 },
                  { kind: 'badge', width: 88 },
                  { kind: 'button', alignRight: true },
                ]}
              />
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Admin feed                                                          */
/* ------------------------------------------------------------------ */

export function AdminFeedListSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="ws-feed-list" aria-busy="true">
      <SkeletonStatus label="Loading approved posts" />
      {Array.from({ length: count }, (_, i) => (
        <article className="ws-feed-card" key={i} aria-hidden="true">
          <Skeleton width={46} height={46} radius={13} />
          <div className="ws-feed-copy">
            <div className="ws-feed-title-row">
              <div className="skel-stack" style={{ flex: 1, maxWidth: 360 }}>
                <Skeleton height={14} width="45%" />
                <Skeleton height={11} width="78%" />
              </div>
              <Skeleton pill height={24} width={118} />
            </div>
            <div style={{ marginTop: 12 }}>
              <Skeleton radius={10} height={54} width="100%" />
            </div>
            <div className="ws-feed-footer">
              <Skeleton height={11} width={130} />
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <Skeleton height={12} width={90} />
                <Skeleton height={12} width={70} />
              </div>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Admin moderation                                                    */
/* ------------------------------------------------------------------ */

export function AdminModerationCardsSkeleton({
  count = 3,
  canReview = true,
}: {
  count?: number;
  canReview?: boolean;
}) {
  return (
    <div className="ws-mod-list" aria-busy="true">
      <SkeletonStatus label="Loading content reports" />
      {Array.from({ length: count }, (_, i) => (
        <article className="ws-mod-card" key={i} aria-hidden="true">
          <div className="ws-mod-head">
            <div className="ws-mod-head-left">
              <Skeleton pill height={24} width={78} />
              <Skeleton pill height={24} width={96} />
              <Skeleton pill height={24} width={104} />
              <Skeleton height={12} width={72} />
            </div>
            <Skeleton height={12} width={64} />
          </div>
          <div className="ws-mod-grid">
            <div className="ws-mod-section">
              <Skeleton height={11} width={104} style={{ marginBottom: 10 }} />
              <Skeleton height={14} width="62%" style={{ marginBottom: 10 }} />
              <SkeletonLines lines={2} widths={['96%', '72%']} gap={7} />
              <Skeleton height={11} width="52%" style={{ marginTop: 12 }} />
            </div>
            <div className="ws-mod-section">
              <Skeleton height={11} width={76} style={{ marginBottom: 10 }} />
              <Skeleton height={14} width="58%" style={{ marginBottom: 10 }} />
              <Skeleton height={12} width="84%" style={{ marginBottom: 8 }} />
              <Skeleton height={12} width="64%" />
            </div>
          </div>
          <div className="ws-mod-previous">
            <Skeleton height={11} width={220} style={{ marginBottom: 10 }} />
            <Skeleton height={12} width="48%" />
          </div>
          {canReview && (
            <div className="ws-mod-actions">
              <Skeleton radius={8} height={62} width="100%" />
              <div className="ws-mod-buttons">
                <Skeleton radius={8} height={32} width={96} />
                <Skeleton radius={8} height={32} width={102} />
                <Skeleton radius={8} height={32} width={124} />
              </div>
            </div>
          )}
        </article>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Admin limits                                                        */
/* ------------------------------------------------------------------ */

export function AdminLimitsRowsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="feature-limit-grid" aria-busy="true">
      <SkeletonStatus label="Loading feature limits" />
      {Array.from({ length: count }, (_, i) => (
        <div className="feature-limit-row" key={i} aria-hidden="true">
          <div className="skel-stack">
            <Skeleton height={14} width="62%" />
            <Skeleton height={12} width="88%" />
          </div>
          <label>
            <Skeleton height={12} width={44} />
            <Skeleton height={38} width="100%" radius={8} />
          </label>
          <label>
            <Skeleton height={12} width={78} />
            <Skeleton height={38} width="100%" radius={8} />
          </label>
          <label>
            <Skeleton height={12} width={70} />
            <Skeleton height={38} width="100%" radius={8} />
          </label>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Admin reports                                                       */
/* ------------------------------------------------------------------ */

export function AdminReportsSkeleton() {
  return (
    <div className="ws-report-dashboard" aria-busy="true">
      <SkeletonStatus label="Loading report" />
      <div className="ws-report-kpis" aria-hidden="true">
        {Array.from({ length: 4 }, (_, i) => (
          <div className={'ws-report-kpi' + (i === 0 ? ' lead' : '')} key={i}>
            <Skeleton height={10} width="56%" />
            <Skeleton height={30} width="44%" style={{ marginTop: 12 }} />
            <Skeleton height={12} width="72%" style={{ marginTop: 12 }} />
          </div>
        ))}
      </div>

      <div className="ws-report-charts" aria-hidden="true">
        <div className="ws-report-chart-card">
          <div className="ws-report-chart-head">
            <div className="skel-stack" style={{ flex: 1, maxWidth: 320 }}>
              <Skeleton height={10} width={110} />
              <Skeleton height={17} width={210} />
              <Skeleton height={12} width={250} />
            </div>
            <Skeleton pill height={26} width={92} />
          </div>
          <div className="report-chart skel-chart-bars" style={{ height: 340 }}>
            <Skeleton width="100%" height="100%" radius={12} />
          </div>
        </div>
        <div className="ws-report-chart-card">
          <div className="ws-report-chart-head">
            <div className="skel-stack" style={{ flex: 1, maxWidth: 260 }}>
              <Skeleton height={10} width={86} />
              <Skeleton height={17} width={170} />
              <Skeleton height={12} width={210} />
            </div>
          </div>
          <div className="report-chart skel-donut-wrap" style={{ height: 340 }}>
            <Skeleton circle width={210} height={210} />
          </div>
        </div>
      </div>

      <div className="ws-report-feature-section" aria-hidden="true">
        <div className="ws-report-section-head">
          <div className="skel-stack">
            <Skeleton height={10} width={136} />
            <Skeleton height={18} width={260} />
          </div>
          <Skeleton height={12} width={210} />
        </div>
        <div className="ws-report-feature-grid">
          {Array.from({ length: 4 }, (_, i) => (
            <article className="ws-report-feature-card" key={i}>
              <div className="ws-report-feature-top">
                <Skeleton radius={11} width={38} height={38} />
                <div className="ws-report-feature-heading skel-stack">
                  <Skeleton height={14} width="62%" />
                  <Skeleton height={11} width="78%" />
                </div>
                <Skeleton pill height={26} width={68} />
              </div>
              <div className="ws-report-feature-values">
                {Array.from({ length: 3 }, (_, j) => (
                  <div className="skel-stack" key={j}>
                    <Skeleton height={10} width="58%" />
                    <Skeleton height={20} width="42%" />
                  </div>
                ))}
              </div>
              <div className="ws-report-feature-chart">
                <Skeleton radius={8} height={110} width="100%" />
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Admin submission review drawer                                      */
/* ------------------------------------------------------------------ */

function DrawerSectionSkeleton({
  index,
  fields = 4,
  children,
}: {
  index: string;
  fields?: number;
  children?: ReactNode;
}) {
  return (
    <section className="ws-section" aria-hidden="true">
      <div className="ws-section-head">
        <Skeleton width={26} height={26} radius={8} />
        <Skeleton height={11} width={112} />
        {index === '01' && (
          <div className="ws-section-badges" style={{ marginLeft: 'auto' }}>
            <Skeleton pill height={24} width={104} />
            <Skeleton pill height={24} width={86} />
          </div>
        )}
      </div>
      {children ?? (
        <div className="ws-detail-grid">
          {Array.from({ length: fields }, (_, i) => (
            <div className={'ws-detail-field' + (i === fields - 1 && fields % 2 === 1 ? ' full' : '')} key={i}>
              <Skeleton height={9} width="36%" style={{ marginBottom: 7 }} />
              <Skeleton height={14} width="80%" />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function AdminDrawerDetailSkeleton() {
  return (
    <div className="skel-drawer-sections" aria-busy="true" aria-label="Loading submission details">
      <SkeletonStatus label="Loading submission details" />
      <DrawerSectionSkeleton index="01">
        <Skeleton height={13} width={210} />
      </DrawerSectionSkeleton>
      <DrawerSectionSkeleton index="02" fields={5} />
      <DrawerSectionSkeleton index="03">
        <div className="ws-detail-grid">
          <div className="ws-detail-field">
            <Skeleton height={9} width="44%" style={{ marginBottom: 7 }} />
            <Skeleton height={14} width="68%" />
          </div>
          <div className="ws-detail-field">
            <Skeleton height={9} width="40%" style={{ marginBottom: 7 }} />
            <Skeleton height={14} width="74%" />
          </div>
          <div className="ws-detail-field full">
            <Skeleton height={9} width="30%" style={{ marginBottom: 7 }} />
            <Skeleton height={14} width="86%" />
            <Skeleton height="auto" style={{ aspectRatio: '16 / 9', marginTop: 10 }} radius={10} />
          </div>
        </div>
      </DrawerSectionSkeleton>
      <DrawerSectionSkeleton index="04" fields={6} />
      <DrawerSectionSkeleton index="05">
        <div className="skel-stack" style={{ gap: 12 }}>
          <Skeleton height={38} width="100%" radius={8} />
          <Skeleton height={86} width="100%" radius={8} />
          <div className="skel-checks">
            <Skeleton radius={8} height={34} width={138} />
            <Skeleton radius={8} height={34} width={118} />
            <Skeleton radius={8} height={34} width={128} />
          </div>
        </div>
      </DrawerSectionSkeleton>
    </div>
  );
}
