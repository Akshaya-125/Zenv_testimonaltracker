import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { SUBMISSION_TYPE_LABELS, type SubmissionType } from '@zenv/shared';
import { FaqSection } from '../components/FaqSection';

const FEATURE_CARDS: Array<{
  type: SubmissionType;
  title: string;
  description: string;
  icon: ReactNode;
}> = [
  {
    type: 'testimonial_video',
    title: 'Testimonial videos',
    description: 'Share a real experience with ZenV through a link or a directly uploaded video.',
    icon: (
      <path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h7A2.5 2.5 0 0 1 16 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 4 17.5v-11Zm12 4 4-2.5v8L16 13.5" />
    ),
  },
  {
    type: 'linkedin_post',
    title: 'LinkedIn posts',
    description: 'Add the URL to a ZenV post you published and let the team verify it.',
    icon: (
      <>
        <rect x="3" y="4" width="18" height="16" rx="3" />
        <path d="M7 10v7M7 7.2v.1M11 17v-4a2 2 0 0 1 4 0v4M18 10v7" />
      </>
    ),
  },
  {
    type: 'referral',
    title: 'Referrals',
    description: 'Refer a peer and we email them a 7-day invite so they can sign up themselves.',
    icon: (
      <>
        <circle cx="9" cy="8" r="3.2" />
        <path d="M3.5 20a5.5 5.5 0 0 1 11 0M16 8.5a3 3 0 0 1 0 5.8M18 13a4.8 4.8 0 0 1 2.5 4.2" />
      </>
    ),
  },
  {
    type: 'campus_ambassador',
    title: 'Campus ambassadors',
    description: 'Apply to represent ZenV on campus if you are in your 1st, 2nd, or 3rd year.',
    icon: (
      <>
        <path d="M3 9.5 12 4l9 5.5-9 5.5-9-5.5Z" />
        <path d="M7 12v4.2c0 1.3 2.2 2.3 5 2.3s5-1 5-2.3V12" />
      </>
    ),
  },
];

export function HomePage() {
  return (
    <div className="landing">
      <section className="landing-hero">
        <div className="container landing-hero-inner">
          <div className="landing-hero-copy">
            <span className="landing-eyebrow">ZenV Pilot Tracker</span>
            <h1 className="landing-title">
              Measure the pilot.
              <br />
              <span>Learn what works.</span>
            </h1>
            <p className="landing-lead">
              One place for students to submit testimonial videos, LinkedIn posts,
              referrals, and campus ambassador applications — with consent recorded
              on every submission and a clear review status for the ZenV team.
            </p>
            <div className="landing-hero-actions">
              <Link to="/signup" className="btn btn-primary btn-lg">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M19 8v6M22 11h-6" />
                </svg>
                Create account
              </Link>
              <Link to="/login" className="btn btn-secondary btn-lg">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
                  <path d="m10 17 5-5-5-5" />
                  <path d="M15 12H3" />
                </svg>
                Sign in / Log in
              </Link>
            </div>
            <p className="landing-hero-note">
              No account yet? Start with a candidate account. Admins sign in from the same page.{' '}
              <a href="https://zenv.ai/" target="_blank" rel="noreferrer">About ZenV</a>
            </p>
          </div>

          <div className="landing-hero-panel" aria-label="Dashboard preview">
            <div className="landing-preview-top">
              <div>
                <span className="landing-preview-kicker">Live overview</span>
                <strong>Pilot at a glance</strong>
              </div>
              <span className="landing-preview-pill"> ZenV</span>
            </div>
            <div className="landing-preview-stats">
              <div>
                <span>Submissions</span>
                <strong>4</strong>
                <small>tracked types</small>
              </div>
              <div>
                <span>Consent</span>
                <strong>100%</strong>
                <small>recorded per entry</small>
              </div>
              <div>
                <span>Review</span>
                <strong>Clear</strong>
                <small>pending / approved</small>
              </div>
            </div>
            <div className="landing-preview-list">
              {FEATURE_CARDS.map((card) => (
                <div className="landing-preview-row" key={card.type}>
                  <span className="landing-preview-icon">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      {card.icon}
                    </svg>
                  </span>
                  <span className="landing-preview-name">{SUBMISSION_TYPE_LABELS[card.type]}</span>
                  <span className="landing-preview-status">Ready</span>
                </div>
              ))}
            </div>
            <div className="landing-preview-footer">
              <span className="landing-preview-dot" /> Built to measure the pilot, not guess it.
            </div>
          </div>
        </div>
      </section>

      <section className="landing-section">
        <div className="container">
          <div className="landing-section-head">
            <span className="landing-eyebrow">What you can do</span>
            <h2 className="landing-section-title">Everything the pilot needs, in one workflow</h2>
            <p className="landing-section-lead">
              Submit with confidence, track your status, and give the ZenV team a reliable
              view of outcomes. Based on the pilot tracker&apos;s documented scope.
            </p>
          </div>
          <div className="landing-feature-grid">
            {FEATURE_CARDS.map((card) => (
              <article className="landing-feature-card" key={card.type}>
                <span className="landing-feature-icon" aria-hidden="true">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                    {card.icon}
                  </svg>
                </span>
                <h3>{card.title}</h3>
                <p>{card.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="landing-section landing-section-alt">
        <div className="container">
          <div className="landing-section-head">
            <span className="landing-eyebrow">How it works</span>
            <h2 className="landing-section-title">From submission to a verified outcome</h2>
          </div>
          <div className="landing-steps">
            <div className="landing-step">
              <span className="landing-step-num">1</span>
              <h3>Create or sign in</h3>
              <p>Use a candidate account to submit and track your own records.</p>
            </div>
            <div className="landing-step">
              <span className="landing-step-num">2</span>
              <h3>Submit with consent</h3>
              <p>Every contribution stores explicit consent and the required proof.</p>
            </div>
            <div className="landing-step">
              <span className="landing-step-num">3</span>
              <h3>Follow the status</h3>
              <p>See pending, approved, or rejected outcomes from your dashboard.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="landing-section">
        <div className="container">
          <div className="landing-section-head">
            <span className="landing-eyebrow">Common questions</span>
            <h2 className="landing-section-title">Frequently asked questions</h2>
            <p className="landing-section-lead">
              Answers about submissions, referrals, consent, and your account before you sign up or log in.
            </p>
          </div>
          <FaqSection showHeader={false} />
        </div>
      </section>

      <section className="landing-cta-wrap">
        <div className="container">
          <div className="landing-cta">
            <div>
              <h2>Ready to take part in the pilot?</h2>
              <p>Create your account or sign in to continue.</p>
            </div>
            <div className="landing-cta-actions">
              <Link to="/signup" className="btn btn-primary">Create account</Link>
              <Link to="/login" className="btn btn-secondary">Log in</Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
