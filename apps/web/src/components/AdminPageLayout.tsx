import { Suspense, useEffect } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ADMIN_ROLE_LABELS } from '@zenv/shared';
import { clearAuth, getAuthUser, getToken } from '../lib/api';
import { AdminRouteSkeleton } from './Skeletons';
import './admin.css';

type NavItem = {
  to: string;
  label: string;
  hint: string;
  icon: JSX.Element;
  requiresSuperAdmin?: boolean;
};

const INBOX_ICON = (
  <svg className="ws-rail-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 5h16v14H4z" />
    <path d="M4 13h4l2 3h4l2-3h4" />
  </svg>
);

const USERS_ICON = (
  <svg className="ws-rail-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M16 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M22 20v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" />
  </svg>
);

const REFERRAL_ICON = (
  <svg className="ws-rail-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="18" cy="5" r="3" />
    <circle cx="6" cy="12" r="3" />
    <circle cx="18" cy="19" r="3" />
    <path d="m8.6 10.7 6.8-4.3M8.6 13.3l6.8 4.3" />
  </svg>
);

const FEED_ICON = (
  <svg className="ws-rail-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 5h16v14H4z" />
    <path d="M8 9h8M8 13h5" />
  </svg>
);

const ROLES_ICON = (
  <svg className="ws-rail-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3 4 7v5c0 5 3.4 8.2 8 9 4.6-.8 8-4 8-9V7l-8-4Z" />
    <path d="M9 12l2 2 4-4" />
  </svg>
);

const REPORTS_ICON = (
  <svg className="ws-rail-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
  </svg>
);

const MODERATION_ICON = (
  <svg className="ws-rail-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3 4 7v5c0 5 3.4 8.2 8 9 4.6-.8 8-4 8-9V7l-8-4Z" />
    <path d="M12 8v5M12 16h.01" />
  </svg>
);

const LIMITS_ICON = (
  <svg className="ws-rail-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 7h16M7 4v6M17 14v6M4 17h16" />
    <circle cx="7" cy="7" r="2" />
    <circle cx="17" cy="17" r="2" />
  </svg>
);

const PROFILE_ICON = (
  <svg className="ws-rail-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21a8 8 0 0 1 16 0" />
  </svg>
);

const EXTERNAL_ICON = (
  <svg className="ws-rail-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M14 4h6v6" />
    <path d="M20 4 10 14" />
    <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
  </svg>
);

const WORKSPACE_NAV: NavItem[] = [
  { to: '/admin/submissions', label: 'Submissions', hint: 'Review queue', icon: INBOX_ICON },
  { to: '/admin/feed', label: 'Feed', hint: 'Approved posts', icon: FEED_ICON },
  { to: '/admin/roles', label: 'Roles', hint: 'Admin access', icon: ROLES_ICON, requiresSuperAdmin: true },
  { to: '/admin/reports', label: 'Reports', hint: 'Submission analytics', icon: REPORTS_ICON },
  { to: '/admin/moderation', label: 'Content reports', hint: 'Trust & safety', icon: MODERATION_ICON },
  { to: '/admin/limits', label: 'Feature limits', hint: 'Candidate quotas', icon: LIMITS_ICON, requiresSuperAdmin: true },
  { to: '/admin/accounts', label: 'Accounts', hint: 'Account directory', icon: USERS_ICON },
  { to: '/admin/referrals', label: 'Referral verification', hint: 'Invite approvals', icon: REFERRAL_ICON },
];

function sectionFor(pathname: string) {
  if (pathname.startsWith('/admin/feed')) return 'Feed';
  if (pathname.startsWith('/admin/roles')) return 'Roles';
  if (pathname.startsWith('/admin/reports')) return 'Reports';
  if (pathname.startsWith('/admin/moderation')) return 'Content reports';
  if (pathname.startsWith('/admin/limits')) return 'Feature limits';
  if (pathname.startsWith('/admin/accounts')) return 'Accounts';
  if (pathname.startsWith('/admin/referrals')) return 'Referral verification';
  return 'Submissions';
}

export function AdminPageLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = getAuthUser();

  useEffect(() => {
    if (!getToken()) {
      navigate('/login', { replace: true });
      return;
    }
    if (user && user.role !== 'admin') {
      navigate(user.role === 'candidate' ? '/candidate' : '/login', { replace: true });
    }
  }, [navigate, user]);

  function handleLogout() {
    clearAuth();
    navigate('/login');
  }

  if (!getToken() || !user || user.role !== 'admin') {
    return (
      <div className="ws-workspace">
        <main className="ws-content">
          <AdminRouteSkeleton />
        </main>
      </div>
    );
  }

  const initials = (user?.name || user?.email || 'A').trim().charAt(0).toUpperCase();
  const roleLabel = user?.role === 'admin'
    ? ADMIN_ROLE_LABELS[user.adminRole ?? 'super_admin']
    : 'Admin';

  return (
    <div className="ws-workspace">
      <aside className="ws-rail">
        <div className="ws-rail-brand">
          <span className="ws-rail-mark" aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <path d="M12 2.5 20.5 7v10L12 21.5 3.5 17V7L12 2.5Z" fill="none" stroke="currentColor" strokeWidth="1.4" />
              <path d="M8 8.5h8L8.5 15.5H16" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="ws-rail-brand-text">
            <span>ZenV Quantum</span>
            <strong>Pilot console</strong>
          </span>
        </div>

        <div className="ws-rail-groups">
          <div className="ws-rail-group">
            <p className="ws-rail-group-label">Workspace</p>
            <nav className="ws-rail-links" aria-label="Admin features">
              {WORKSPACE_NAV
                .filter((item) => !item.requiresSuperAdmin || (user?.adminRole ?? 'super_admin') === 'super_admin')
                .map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) => 'ws-rail-link' + (isActive ? ' active' : '')}
                >
                  {item.icon}
                  <span className="ws-rail-link-copy">
                    {item.label}
                    <small>{item.hint}</small>
                  </span>
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="ws-rail-group">
            <p className="ws-rail-group-label">Links</p>
            <nav className="ws-rail-links" aria-label="Admin shortcuts">
              <NavLink to="/profile" className="ws-rail-link">
                {PROFILE_ICON}
                <span className="ws-rail-link-copy">My profile<small>Personal details</small></span>
              </NavLink>
              <a href="https://zenv.ai/" target="_blank" rel="noreferrer noopener" className="ws-rail-link">
                {EXTERNAL_ICON}
                <span className="ws-rail-link-copy">Official site<small>zenv.ai</small></span>
              </a>
            </nav>
          </div>
        </div>

        <div className="ws-rail-footer">
          <div className="ws-rail-user">
            <span className="ws-rail-avatar" aria-hidden="true">{initials}</span>
            <span className="ws-rail-user-copy">
              <strong>{user?.name || 'Admin'}</strong>
              <span>{user?.email || 'No email on file'}</span>
            </span>
          </div>
          <button type="button" className="ws-rail-signout" onClick={handleLogout}>Sign out</button>
          <p className="ws-rail-slogan">THINK. ADAPT. EVOLVE.</p>
        </div>
      </aside>

      <div className="ws-main">
        <header className="ws-topbar">
          <div>
            <p className="ws-topbar-kicker">Pilot operations / {sectionFor(location.pathname)}</p>
            <h1 className="ws-topbar-title">Control room</h1>
          </div>
          <div className="ws-topbar-side">
            <span className="ws-topbar-chip">{roleLabel}</span>
            <NavLink to="/" className="ws-topbar-link">Back to app</NavLink>
          </div>
        </header>
        <main className="ws-content">
          <Suspense fallback={<AdminRouteSkeleton />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
}
