import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { AuthStatusSkeleton } from '../components/Skeletons';

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('Verifying your email...');

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('Missing verification token.');
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const res = await apiFetch<{ message?: string }>('/api/auth/verify-email', {
          method: 'POST',
          body: JSON.stringify({ token }),
        });
        if (cancelled) return;
        setStatus('success');
        setMessage(res.message || 'Email verified. You can now sign in.');
      } catch (err: any) {
        if (cancelled) return;
        setStatus('error');
        setMessage(err?.message || 'Verification failed.');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <div className="container">
      <div className="login-wrap">
        <div className="card login-card">
          <div className="card-body" style={{ textAlign: 'center' }}>
            <p className="page-kicker">ZenV Pilot Program</p>
            <h1 className="page-title" style={{ fontSize: '2rem', marginBottom: 12 }}>Email verification</h1>
            {status === 'loading' ? (
              <AuthStatusSkeleton label="Verifying your email..." />
            ) : (
              <>
                <div className={`alert ${status === 'error' ? 'alert-error' : 'alert-success'}`} role="status">
                  {message}
                </div>
                <Link className="btn btn-primary" to="/login">
                  Go to sign in
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
