type FaqItem = {
  q: string;
  a: string;
};

const FAQS: FaqItem[] = [
  {
    q: 'What contributions can be submitted?',
    a: 'The pilot tracks four types: testimonial videos, LinkedIn posts, referrals, and campus ambassador sign-ups. Use “New submission” (or “Create post”) from the app to submit one.',
  },
  {
    q: 'What do the submission statuses mean?',
    a: '“Pending” means the submission is waiting for review. After review it becomes “Approved” or “Rejected”. Candidates can follow the decision in their dashboard timeline and submission history; admins manage decisions in the review queue.',
  },
  {
    q: 'How do referrals work?',
    a: 'A referral creates a 7-day invite and emails the referred person a signup link. They sign up themselves with their own consent. Statuses show whether the invite is pending, email sent, signed up, or expired (expired invites can be resent).',
  },
  {
    q: 'Is consent required?',
    a: 'Yes. Every submission records explicit consent. Testimonial videos and campus ambassador sign-ups also require a consent proof screenshot; LinkedIn posts and referrals do not.',
  },
  {
    q: 'How do I complete or review my profile?',
    a: 'Open “Profile” from the header to view or edit your photo, contact details, education, and social links. A complete profile helps the ZenV team know you better.',
  },
];

export function FaqSection({ showHeader = true }: { showHeader?: boolean }) {
  return (
    <div className="card faq-card">
      {showHeader && (
        <div className="card-header">
          <div>
            <h2 className="card-title">Frequently asked questions</h2>
            <p className="card-desc">Quick answers about submissions, referrals, consent, and accounts.</p>
          </div>
        </div>
      )}
      <div className="faq-list">
        {FAQS.map((item) => (
          <details className="faq-item" key={item.q}>
            <summary className="faq-question">
              <span>{item.q}</span>
              <span className="faq-chevron" aria-hidden="true" />
            </summary>
            <div className="faq-answer">
              <p>{item.a}</p>
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}
