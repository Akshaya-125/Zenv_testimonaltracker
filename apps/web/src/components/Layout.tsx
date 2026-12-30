import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { getAuthUser } from '../lib/api';

// getAuthUser is stable but we listen for auth changes via storage/event.
export function Layout() {
  const [user, setUser] = useState(() => getAuthUser());
  const location = useLocation();
  const isAdminWorkspace = location.pathname.startsWith('/admin/');

  useEffect(() => {
    const sync = () => setUser(getAuthUser());
    window.addEventListener('storage', sync);
    window.addEventListener('zenv-auth-changed', sync as EventListener);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('zenv-auth-changed', sync as EventListener);
    };
  }, []);

  return (
    <div className={`app${isAdminWorkspace ? ' admin-app' : ''}`}>
      <header className="site-header">
        <div className="container header-inner">
          <NavLink to="/" className="brand" aria-label="ZenV Pilot home">
            <span className="brand-mark" aria-hidden="true">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
                <path d="M12 2L20.5 7V17L12 22L3.5 17V7L12 2Z" fill="#fff" fillOpacity="0.18" stroke="#fff" strokeWidth="1.2"/>
                <path d="M8 8.5L16 8.5L8.5 15.5H16" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </span>
            <span className="brand-name">ZenV <span className="brand-sub">Pilot Tracker</span></span>
          </NavLink>

          <nav className="site-nav" aria-label="Primary">
            <NavLink
              to="/submit"
              className={({ isActive }) => 'nav-link nav-create-post' + (isActive ? ' active' : '')}
              aria-label="Create post"
              title="Create post"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 5v14" />
                <path d="M5 12h14" />
                <rect x="3" y="3" width="18" height="18" rx="5" />
              </svg>
              <span className="nav-create-label">Create post</span>
            </NavLink>
            {!user && (
              <>
                <NavLink
                  to="/login"
                  className={({ isActive }) => 'nav-link nav-auth-link' + (isActive ? ' active' : '')}
                  aria-label="Log in"
                  title="Log in"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
                    <path d="m10 17 5-5-5-5" />
                    <path d="M15 12H3" />
                  </svg>
                  <span className="nav-auth-label">Log in</span>
                </NavLink>
                <NavLink
                  to="/signup"
                  className={({ isActive }) => 'nav-link nav-signup nav-auth-link' + (isActive ? ' active' : '')}
                  aria-label="Sign up"
                  title="Sign up"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M19 8v6M22 11h-6" />
                  </svg>
                  <span className="nav-auth-label">Sign up</span>
                </NavLink>
              </>
            )}
            {user && (
              <>
                {user.role === 'candidate' && (
                  <NavLink
                    to="/feed"
                    className={({ isActive }) => 'nav-link nav-reviews-link' + (isActive ? ' active' : '')}
                    aria-label="Approved posts feed"
                    title="Approved posts"
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect x="3" y="4" width="18" height="16" rx="3" />
                      <path d="M7 9h10M7 13h10M7 17h6" />
                    </svg>
                    <span className="nav-reviews-label">Feed</span>
                  </NavLink>
                )}
                <NavLink
                  to="/reviews"
                  className={({ isActive }) => 'nav-link nav-reviews-link' + (isActive ? ' active' : '')}
                  aria-label="Profile reviews"
                  title="Profile reviews"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21.3l7.7-7.8 1.1-1.1a5.5 5.5 0 0 0 0-7.8Z" />
                  </svg>
                  <span className="nav-reviews-label">Reviews</span>
                </NavLink>
                <NavLink
                  to="/profile"
                  className={({ isActive }) => 'nav-user-pill nav-profile-link' + (isActive ? ' active' : '')}
                  title={user.email}
                >
                  {user.profilePhotoUrl ? (
                    <img src={user.profilePhotoUrl} alt="" className="nav-user-avatar" />
                  ) : (
                    <span className="nav-user-avatar nav-user-avatar-fallback" aria-hidden="true">
                      {(user.name || user.email || 'U').trim().charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className="nav-user-pill-name">{user.name || user.email}</span>
                </NavLink>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="main">
        <Outlet />
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <p className="footer-left">© {new Date().getFullYear()} ZenV. Built to measure the pilot, not guess it.</p>
          <p className="footer-right">Questions? <span className="footer-note">Contact your ZenV program lead.</span></p>
        </div>
      </footer>
    </div>
  );
}