import { AdminReferralsCard } from '../components/AdminReferralsCard';

export function AdminReferralVerificationPage() {
  return (
    <div>
      <div className="ws-page-head">
        <div className="ws-page-head-copy">
          <p className="ws-kicker">Invite approvals</p>
          <h2 className="ws-page-title">Referral verification</h2>
          <p className="ws-page-lead">
            Confirm used referral invites and approve the referred candidate account before it enters the pilot.
          </p>
        </div>
      </div>
      <AdminReferralsCard />
    </div>
  );
}
