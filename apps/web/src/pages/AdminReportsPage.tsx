import { AdminReportsCard } from '../components/AdminReportsCard';

export function AdminReportsPage() {
  return (
    <div>
      <div className="ws-page-head">
        <div className="ws-page-head-copy">
          <p className="ws-kicker">Pilot operations</p>
          <h2 className="ws-page-title">Reports</h2>
          <p className="ws-page-lead">
            Review submission totals, activity breakdowns, and comparisons over time.
          </p>
        </div>
      </div>
      <AdminReportsCard mode="embedded" />
    </div>
  );
}
