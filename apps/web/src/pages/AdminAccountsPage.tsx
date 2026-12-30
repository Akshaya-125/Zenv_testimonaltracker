import { useState } from 'react';
import { AdminAccountsCard } from '../components/AdminAccountsCard';

export function AdminAccountsPage() {
  const [createOpen, setCreateOpen] = useState(false);

  return (
    <div>
      <div className="ws-page-head">
        <div className="ws-page-head-copy">
          <p className="ws-kicker">Access control</p>
          <h2 className="ws-page-title">Accounts</h2>
          <p className="ws-page-lead">
            Create candidate or admin accounts. Manage admin access levels in the Roles tab.
          </p>
        </div>
      </div>
      <AdminAccountsCard open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  );
}
