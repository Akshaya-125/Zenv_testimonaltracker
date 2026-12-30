import { AdminRolesCard } from '../components/AdminRolesCard';

export function AdminRolesPage() {
  return (
    <div>
      <div className="ws-page-head">
        <div className="ws-page-head-copy">
          <p className="ws-kicker">Access control</p>
          <h2 className="ws-page-title">Roles</h2>
          <p className="ws-page-lead">
            Super Admins can change admin roles and assign the workflows each admin can manage.
          </p>
        </div>
      </div>
      <AdminRolesCard />
    </div>
  );
}
