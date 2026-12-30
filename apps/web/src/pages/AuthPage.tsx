import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  USER_ROLES,
  type AuthResponse,
  type ReferralLookupResponse,
  type SignupResponse,
  type UserRole,
} from '@zenv/shared';
import { apiFetch, clearAuth, getToken, setAuth, API_URL } from '../lib/api';
import { Skeleton } from '../components/Skeleton';

type Mode = 'login' | 'signup';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ROLE_LABELS: Record<UserRole, string> = {
  candidate: 'Candidate',
  admin: 'Admin',
};

const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  candidate: 'Submit testimony, referrals, LinkedIn posts and ambassador sign-ups, and view your own records.',
  admin: 'Review submissions, manage approvals and referral status, and export data for Zoho CRM.',
};

export function AuthPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryEmail = searchParams.get('email') || '';
  const queryRef = searchParams.get('ref') || '';
  const shouldStartSignup = !!(queryEmail || queryRef) || searchParams.get('signup') === '1';

  const [mode, setMode] = useState<Mode>(shouldStartSignup ? 'signup' : 'login');
  const [role, setRole] = useState<UserRole>('candidate');
  const [name, setName] = useState('');
  const [email, setEmail] = useState(queryEmail);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [adminCode, setAdminCode] = useState('');
  const [phone, setPhone] = useState('');
  const [university, setUniversity] = useState('');
  const [program, setProgram] = useState('');
  const [referralCode, setReferralCode] = useState(queryRef);
  const [referralInfo, setReferralInfo] = useState<ReferralLookupResponse | null>(null);
  const [referralChecking, setReferralChecking] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(searchParams.get('error'));
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [verifyUrl, setVerifyUrl] = useState<string | null>(null);
  const [awaitingCode, setAwaitingCode] = useState(false);
  const [verifyCode, setVerifyCode] = useState('');
  const [codeLoading, setCodeLoading] = useState(false);
  const [forgotPasswordOpen, setForgotPasswordOpen] = useState(false);
  const [resetCodeSent, setResetCodeSent] = useState(false);
  const [resetCode, setResetCode] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [loggedIn, setLoggedIn] = useState(() => !!getToken());

  // Referral lookup after the user enters a valid email format.
  useEffect(() => {
    if (mode !== 'signup') return;

    const normalized = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(normalized)) {
      setEmailError(email.trim() ? 'Enter a valid email address.' : null);
      setReferralInfo(null);
      if (!queryRef) {
        setReferralCode('');
      }
      return;
    }

    setEmailError(null);
    setReferralChecking(true);

    const timer = window.setTimeout(async () => {
      try {
        const data = await apiFetch<ReferralLookupResponse>(
          `/api/referrals/lookup?email=${encodeURIComponent(normalized)}`,
        );
        if (data.referred && data.referralCode) {
          setReferralCode((current) => current || data.referralCode || '');
          setReferralInfo(data);
          setRole('candidate');
        } else {
          setReferralInfo(null);
          if (!queryRef) {
            setReferralCode('');
          }
        }
      } catch (err: any) {
        setError(err?.message || 'Could not check referral status.');
      } finally {
        setReferralChecking(false);
      }
    }, 400);

    return () => window.clearTimeout(timer);
  }, [email, mode, queryRef]);

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setInfo(null);
    setVerifyUrl(null);
    setAwaitingCode(false);
    setVerifyCode('');
    setConfirmPassword('');
    setForgotPasswordOpen(false);
    setResetCodeSent(false);
    setResetCode('');
    setResetPassword('');
    setResetConfirmPassword('');
    if (next === 'signup' && referralInfo) setRole('candidate');
  }

  function handleSignOut() {
    clearAuth();
    setLoggedIn(false);
    setError(null);
    setInfo('Signed out. You can sign in or create an account.');
    setVerifyUrl(null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setVerifyUrl(null);

    const normalizedEmail = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(normalizedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password.trim()) {
      setError('Please enter your password.');
      return;
    }
    if (mode === 'signup' && name.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (mode === 'signup' && password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (mode === 'signup' && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (mode === 'signup' && referralInfo && !referralCode) {
      setError('A referral code is required for this email.');
      return;
    }

    setLoading(true);
    try {
      const body: Record<string, unknown> = {
        role,
        email: normalizedEmail,
        password,
      };
      if (mode === 'signup') {
        Object.assign(body, {
          name: name.trim(),
          phone: phone.trim() || undefined,
          university: university.trim() || undefined,
          program: program.trim() || undefined,
          adminCode: adminCode.trim() || undefined,
          referralCode: referralCode || undefined,
        });
      }

      if (mode === 'signup') {
        const res = await apiFetch<SignupResponse>('/api/auth/signup', {
          method: 'POST',
          body: JSON.stringify(body),
        });
        setInfo(res.message || 'Account created. Please verify your email before signing in.');
        if (res.verifyUrl) setVerifyUrl(res.verifyUrl);
        setAwaitingCode(true);
        setVerifyCode('');
        setMode('login');
        setPassword('');
        return;
      }

      const res = await apiFetch<AuthResponse>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(body),
      });

      setAuth(res.token, res.user);
      navigate(res.user.role === 'admin' ? '/admin' : '/candidate', { replace: true });
    } catch (err: any) {
      const msg = err?.message || 'Authentication failed.';
      setError(msg);
      // Top-level fields come back on err.data (apiFetch); keep err.details fallback for safety.
      const details = ((err?.data && typeof err.data === 'object' ? err.data : err?.details) || {}) as {
        requiresEmailVerification?: boolean;
        verifyUrl?: string;
        message?: string;
        oauthAccount?: boolean;
      };
      if (details.requiresEmailVerification || msg.toLowerCase().includes('verify your email')) {
        setInfo(
          details.message ||
            'Your account exists but email is not verified yet. Enter the 6-digit code from your email, or resend it.',
        );
        if (details.verifyUrl) setVerifyUrl(details.verifyUrl);
        setAwaitingCode(true);
      } else if (details.oauthAccount) {
        setInfo('Tip: use the Google/GitHub button below to sign in to this account.');
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleRequestPasswordReset() {
    const normalizedEmail = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(normalizedEmail)) {
      setError('Enter a valid email address first.');
      return;
    }

    setResetLoading(true);
    setError(null);
    setInfo(null);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/request-password-reset', {
        method: 'POST',
        body: JSON.stringify({ email: normalizedEmail }),
      });
      setInfo(res.message);
      setResetCodeSent(true);
      setResetCode('');
    } catch (err: any) {
      setError(err?.message || 'Could not send a password reset code.');
    } finally {
      setResetLoading(false);
    }
  }

  async function handleResetPassword(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    const normalizedEmail = email.trim().toLowerCase();
    const code = resetCode.replace(/\D/g, '');
    if (!EMAIL_REGEX.test(normalizedEmail)) {
      setError('Enter a valid email address.');
      return;
    }
    if (code.length !== 6) {
      setError('Enter the 6-digit reset code.');
      return;
    }
    if (resetPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (resetPassword !== resetConfirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setResetLoading(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          email: normalizedEmail,
          code,
          password: resetPassword,
        }),
      });
      setInfo(res.message);
      setForgotPasswordOpen(false);
      setResetCodeSent(false);
      setResetCode('');
      setResetPassword('');
      setResetConfirmPassword('');
    } catch (err: any) {
      setError(err?.message || 'Could not reset your password.');
    } finally {
      setResetLoading(false);
    }
  }

  async function handleResendVerification() {
    const normalizedEmail = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(normalizedEmail)) {
      setError('Enter a valid email address first.');
      return;
    }
    setResendLoading(true);
    setError(null);
    setVerifyUrl(null);
    try {
      const res = await apiFetch<{ message: string; verifyUrl?: string; emailSent?: boolean }>('/api/auth/resend-verification', {
        method: 'POST',
        body: JSON.stringify({ email: normalizedEmail }),
      });
      setInfo(res.message);
      if (res.verifyUrl) setVerifyUrl(res.verifyUrl);
      if (res.emailSent !== false) {
        setAwaitingCode(true);
        setVerifyCode('');
      }
    } catch (err: any) {
      setError(err?.message || 'Could not resend verification email.');
    } finally {
      setResendLoading(false);
    }
  }

  async function handleVerifyCode(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const normalizedEmail = email.trim().toLowerCase();
    const code = verifyCode.replace(/\D/g, '');
    if (!EMAIL_REGEX.test(normalizedEmail)) {
      setError('Enter the email address you signed up with.');
      return;
    }
    if (code.length !== 6) {
      setError('Enter the 6-digit code from your email.');
      return;
    }
    setCodeLoading(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/verify-code', {
        method: 'POST',
        body: JSON.stringify({ email: normalizedEmail, code }),
      });
      setInfo(res.message || 'Email verified. You can now sign in.');
      setAwaitingCode(false);
      setVerifyCode('');
      setVerifyUrl(null);
    } catch (err: any) {
      setError(err?.message || 'Could not verify the code. Please try again.');
    } finally {
      setCodeLoading(false);
    }
  }

  function handleSocialAuth(provider: 'google' | 'github') {
    setError(null);
    setInfo(null);
    // Uses backend OAuth endpoints when configured. Falls back to a clear message.
    const configured =
      provider === 'google'
        ? import.meta.env.VITE_GOOGLE_AUTH_URL
        : import.meta.env.VITE_GITHUB_AUTH_URL;
    const url = configured || `${API_URL}/api/auth/${provider}?mode=${mode}&role=${role}`;
    if (!configured) {
      // Navigate to backend endpoint; if not configured server responds with a helpful error page/json.
      window.location.href = url;
      return;
    }
    window.location.href = url;
  }

  const referralLocked = !!(referralCode && referralInfo);

  return (
    <div className="container">
      <div className="login-wrap">
        <div className="page-header" style={{ marginBottom: 24 }}>
          <p className="page-kicker">ZenV Pilot Program</p>
          <h1 className="page-title" style={{ fontSize: '2.2rem' }}>
            {mode === 'login' ? 'Sign in' : 'Create your account'}
          </h1>
          <p className="page-lead">
            Choose whether you are joining as a candidate or an admin. Your access and dashboard will match your role.
          </p>
        </div>

        <div className="card login-card">
          <div className="card-body">
            <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                className={'auth-tab' + (mode === 'login' ? ' active' : '')}
                onClick={() => switchMode('login')}
              >
                Log in
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                className={'auth-tab' + (mode === 'signup' ? ' active' : '')}
                onClick={() => switchMode('signup')}
              >
                Sign up
              </button>
            </div>

            {loggedIn && (
              <div className="alert" role="status" style={{ marginBottom: 8 }}>
                You are already signed in. You can still use these forms; sign out first if you want to switch accounts.{' '}
                <button type="button" className="btn btn-ghost btn-sm" onClick={handleSignOut}>
                  Sign out
                </button>
              </div>
            )}
            {error && <div className="alert alert-error" role="alert">{error}</div>}
            {info && <div className="alert alert-success" role="status">{info}</div>}
            {verifyUrl && (
              <div className="alert" role="status" style={{ marginTop: 8 }}>
                Email delivery is unavailable for this address. Complete verification here:{' '}
                <a href={verifyUrl} target="_blank" rel="noreferrer noopener">
                  Verify my email
                </a>
              </div>
            )}

            {awaitingCode && (
              <form onSubmit={handleVerifyCode} noValidate className="alert" style={{ marginTop: 8, marginBottom: 16 }}>
                <label className="label" htmlFor="verify-code">
                  Enter the 6-digit code we emailed to {email.trim() || 'your address'}
                </label>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <input
                    id="verify-code"
                    className="input"
                    style={{ flex: '1 1 160px', letterSpacing: '0.4em', fontSize: '1.25rem', textAlign: 'center', fontWeight: 700 }}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="000000"
                    value={verifyCode}
                    onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  />
                  <button type="submit" className="btn btn-primary" disabled={codeLoading || verifyCode.length !== 6}>
                    {codeLoading ? 'Verifying...' : 'Verify email'}
                  </button>
                </div>
                <p className="field-hint" style={{ marginTop: 8 }}>
                  Open the email on any device and type the code here. Didn&apos;t get it? Check spam, or use &quot;Resend verification email&quot; below.
                </p>
              </form>
            )}

            {mode === 'signup' && referralInfo && (
              <div className="alert alert-success" role="status">
                You were referred by <strong>{referralInfo.referredBy}</strong>. Your auto-generated Referral ID has been added automatically and is locked.
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate>
              <div className="field" style={{ marginBottom: 20 }}>
                <span className="label">I am a <span style={{ color: 'var(--danger)' }}>*</span></span>
                <div className="role-grid">
                  {USER_ROLES.map((r) => (
                    <button
                      key={r}
                      type="button"
                      className={'role-card' + (role === r ? ' selected' : '')}
                      onClick={() => {
                        if (referralLocked && r !== 'candidate') {
                          setError('Referred signups must join as candidates.');
                          return;
                        }
                        setRole(r);
                      }}
                      aria-pressed={role === r}
                      disabled={referralLocked && r !== 'candidate'}
                    >
                      <span className="role-card-title">
                        <span className={'role-dot role-' + r} aria-hidden="true" />
                        {ROLE_LABELS[r]}
                      </span>
                      <span className="role-card-desc">{ROLE_DESCRIPTIONS[r]}</span>
                    </button>
                  ))}
                </div>
              </div>

              {mode === 'signup' && (
                <div className="field" style={{ marginBottom: 18 }}>
                  <label className="label" htmlFor="name">Full name <span style={{ color: 'var(--danger)' }}>*</span></label>
                  <input
                    id="name"
                    className="input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                    placeholder="Your full name"
                  />
                </div>
              )}

              <div className="field" style={{ marginBottom: 18 }}>
                <label className="label" htmlFor="email">Email address <span style={{ color: 'var(--danger)' }}>*</span></label>
                <input
                  id="email"
                  className="input"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  placeholder="you@example.com"
                />
                {emailError && <p className="field-error">{emailError}</p>}
                {mode === 'signup' && referralChecking && (
                  <p className="field-hint" aria-busy="true">
                    <Skeleton height={12} width={210} style={{ display: 'inline-block', verticalAlign: 'middle' }} />
                    <span className="sr-only">Checking if you were referred...</span>
                  </p>
                )}
                {mode === 'signup' && !referralInfo && !referralChecking && !emailError && email.trim() && (
                  <p className="field-hint">No referral invite found for this email. You can still sign up normally.</p>
                )}
              </div>

              {mode === 'signup' && (
                <div className="field" style={{ marginBottom: 18 }}>
                  <label className="label" htmlFor="referralCode">
                    Referral ID <span className="label-optional">(optional)</span>
                  </label>
                  <input
                    id="referralCode"
                    className="input mono"
                    value={referralCode}
                    onChange={(e) => setReferralCode(e.target.value.trim())}
                    placeholder="Enter the Referral ID you received"
                  />
                  <p className="field-hint">
                    {referralLocked
                      ? 'This Referral ID was found for your email and will be verified by the server.'
                      : 'If someone referred you, enter the Referral ID from their invite email.'}
                  </p>
                </div>
              )}

              <div className="field" style={{ marginBottom: 18 }}>
                <label className="label" htmlFor="password">Password <span style={{ color: 'var(--danger)' }}>*</span></label>
                <input
                  id="password"
                  className="input"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  placeholder={mode === 'signup' ? 'At least 6 characters' : 'Your password'}
                />
              </div>

              {mode === 'signup' && (
                <div className="field" style={{ marginBottom: 18 }}>
                  <label className="label" htmlFor="confirm-password">Confirm password <span style={{ color: 'var(--danger)' }}>*</span></label>
                  <input
                    id="confirm-password"
                    className="input"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    autoComplete="new-password"
                    placeholder="Re-enter your password"
                  />
                </div>
              )}

              {mode === 'login' && (
                <div style={{ margin: '-8px 0 18px', textAlign: 'right' }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setForgotPasswordOpen((open) => !open);
                      setResetCodeSent(false);
                      setError(null);
                      setInfo(null);
                    }}
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              {mode === 'login' && forgotPasswordOpen && (
                <div className="auth-reset-panel">
                  <h3>Reset your password</h3>
                  <p>We will send a 6-digit code to the email address above.</p>
                  {!resetCodeSent ? (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={resetLoading}
                      onClick={handleRequestPasswordReset}
                    >
                      {resetLoading ? 'Sending...' : 'Send reset code'}
                    </button>
                  ) : (
                    <form onSubmit={handleResetPassword} noValidate>
                      <div className="field">
                        <label className="label" htmlFor="reset-code">6-digit reset code</label>
                        <input
                          id="reset-code"
                          className="input"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={6}
                          value={resetCode}
                          onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="000000"
                        />
                      </div>
                      <div className="field">
                        <label className="label" htmlFor="reset-password">New password</label>
                        <input
                          id="reset-password"
                          className="input"
                          type="password"
                          value={resetPassword}
                          onChange={(e) => setResetPassword(e.target.value)}
                          autoComplete="new-password"
                          placeholder="At least 6 characters"
                        />
                      </div>
                      <div className="field">
                        <label className="label" htmlFor="reset-confirm-password">Confirm new password</label>
                        <input
                          id="reset-confirm-password"
                          className="input"
                          type="password"
                          value={resetConfirmPassword}
                          onChange={(e) => setResetConfirmPassword(e.target.value)}
                          autoComplete="new-password"
                          placeholder="Re-enter your new password"
                        />
                      </div>
                      <button type="submit" className="btn btn-primary" disabled={resetLoading}>
                        {resetLoading ? 'Updating...' : 'Update password'}
                      </button>
                    </form>
                  )}
                </div>
              )}

              {mode === 'signup' && role === 'admin' && !referralLocked && (
                <div className="field" style={{ marginBottom: 18 }}>
                  <label className="label" htmlFor="adminCode">Admin signup code <span style={{ color: 'var(--danger)' }}>*</span></label>
                  <input
                    id="adminCode"
                    className="input"
                    type="password"
                    value={adminCode}
                    onChange={(e) => setAdminCode(e.target.value)}
                    placeholder="Enter the admin code from your ZenV lead"
                  />
                  <p className="field-hint">Ask your ZenV lead for the code. It is set in the server's <span className="mono">ADMIN_SIGNUP_CODE</span> variable.</p>
                </div>
              )}

              {mode === 'signup' && (
                <>
                  <div className="field-grid" style={{ marginBottom: 18 }}>
                    <div className="field">
                      <label className="label" htmlFor="phone">Phone <span className="label-optional">(optional)</span></label>
                      <input id="phone" className="input" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91..." />
                    </div>
                    <div className="field">
                      <label className="label" htmlFor="university">University <span className="label-optional">(optional)</span></label>
                      <input id="university" className="input" value={university} onChange={(e) => setUniversity(e.target.value)} placeholder="Your institution" />
                    </div>
                    <div className="field full">
                      <label className="label" htmlFor="program">Program <span className="label-optional">(optional)</span></label>
                      <input id="program" className="input" value={program} onChange={(e) => setProgram(e.target.value)} placeholder="Your program or course" />
                    </div>
                  </div>
                </>
              )}

              <button type="submit" className="btn btn-primary" disabled={loading} style={{ width: '100%' }}>
                {loading
                  ? (mode === 'login' ? 'Signing in...' : 'Creating account...')
                  : (mode === 'login' ? 'Sign in' : 'Create account')}
              </button>

              <div className="auth-divider" aria-hidden="true">
                <span>or continue with</span>
              </div>

              <div className="social-auth-grid">
                <button type="button" className="btn btn-secondary social-auth-btn" onClick={() => handleSocialAuth('google')} disabled={loading}>
                  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                    <path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.2-.9 2.2-1.9 2.9l3.1 2.4c1.8-1.7 2.9-4.2 2.9-7.2 0-.7-.1-1.4-.2-2H12z"/>
                    <path fill="#34A853" d="M12 22c2.6 0 4.8-.9 6.4-2.4l-3.1-2.4c-.9.6-2 .9-3.3.9-2.5 0-4.7-1.7-5.5-4H3.3v2.5C4.9 19.8 8.2 22 12 22z"/>
                    <path fill="#4A90E2" d="M6.5 14.1c-.2-.6-.3-1.3-.3-2.1s.1-1.5.3-2.1V7.4H3.3A10 10 0 0 0 2.2 12c0 1.6.4 3.2 1.1 4.6l3.2-2.5z"/>
                    <path fill="#FBBC05" d="M12 5.9c1.4 0 2.7.5 3.7 1.4l2.8-2.8C16.8 2.9 14.6 2 12 2 8.2 2 4.9 4.2 3.3 7.4l3.2 2.5c.8-2.3 3-4 5.5-4z"/>
                  </svg>
                  <span>Continue with Google</span>
                </button>
                <button type="button" className="btn btn-secondary social-auth-btn" onClick={() => handleSocialAuth('github')} disabled={loading}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
                    <path d="M12 2C6.48 2 2 6.58 2 12.23c0 4.52 2.87 8.35 6.84 9.7.5.1.68-.22.68-.49 0-.24-.01-1.04-.01-1.89-2.78.61-3.37-1.21-3.37-1.21-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.9 1.57 2.36 1.12 2.94.86.09-.67.35-1.12.64-1.38-2.22-.26-4.56-1.14-4.56-5.06 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.31.1-2.73 0 0 .84-.27 2.75 1.05A9.3 9.3 0 0 1 12 6.95c.85 0 1.71.12 2.51.35 1.9-1.32 2.74-1.05 2.74-1.05.55 1.42.2 2.47.1 2.73.64.72 1.03 1.63 1.03 2.75 0 3.93-2.34 4.79-4.57 5.05.36.32.68.94.68 1.9 0 1.37-.01 2.47-.01 2.81 0 .27.18.59.69.49A10.02 10.02 0 0 0 22 12.23C22 6.58 17.52 2 12 2Z"/>
                  </svg>
                  <span>Continue with GitHub</span>
                </button>
              </div>
              <p className="field-hint" style={{ marginTop: 10, textAlign: 'center' }}>
                You will pick your Google or GitHub account on the next screen. New accounts joining this way are created as candidates.
              </p>

              {mode === 'login' && (
                <div style={{ marginTop: 12, textAlign: 'center' }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={handleResendVerification}
                    disabled={resendLoading}
                  >
                    {resendLoading ? 'Sending verification...' : 'Resend verification email'}
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}