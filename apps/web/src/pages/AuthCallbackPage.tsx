import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { AuthUser } from '@zenv/shared';
import { apiFetch, setAuth } from '../lib/api';
import { AuthStatusSkeleton } from '../components/Skeletons';

/**
 * Landing page after Google / GitHub sign-in.
 * The API redirects here with the session token in the URL fragment (#token=...).
 */
export function AuthCallbackPage() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const token = params.get('token');
    if (!token) {
      setError('Sign-in did not complete. Please try again.');
      return;
    }

    (async () => {
      try {
        const me = await apiFetch<AuthUser>('/api/auth/me', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (cancelled) return;
        setAuth(token, me);
        // Remove the token from the address bar / history.
        window.history.replaceState(null, '', window.location.pathname);
        navigate(me.role === 'admin' ? '/admin' : '/candidate', { replace: true });
      } catch (err: any) {
        if (cancelled) return;
        setError(err?.message || 'Could not finish signing in. Please try again.');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [navigate]);

  return (
    <div className="container">
      <div className="login-wrap">
        <div className="card login-card">
          <div className="card-body" style={{ textAlign: 'center' }}>
            <p className="page-kicker">ZenV Pilot Program</p>
            <h1 className="page-title" style={{ fontSize: '2rem', marginBottom: 12 }}>
              {error ? 'Sign-in problem' : 'Signing you in...'}
            </h1>
            {error ? (
              <>
                <div className="alert alert-error" role="alert">{error}</div>
                <Link className="btn btn-primary" to="/login">Back to sign in</Link>
              </>
            ) : (
              <AuthStatusSkeleton label="One moment while we finish signing you in." />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}