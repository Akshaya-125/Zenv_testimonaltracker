import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import type { AuthUser } from '@zenv/shared';
import { apiFetch, clearAuth, getAuthUser, setAuth, getToken } from '../lib/api';
import { apiCacheKey, peekClientCache, setClientCache } from '../lib/clientCache';
import { ProfileDetailsSkeleton, ProfileSummarySkeleton } from '../components/Skeletons';

type ProfileForm = {
  name: string;
  phone: string;
  university: string;
  program: string;
  branch: string;
  location: string;
  linkedinUrl: string;
  githubUrl: string;
  profilePhotoUrl: string;
  profilePhotoFileName: string;
};

function toForm(user: AuthUser | null): ProfileForm {
  return {
    name: user?.name ?? '',
    phone: user?.phone ?? '',
    university: user?.university ?? '',
    program: user?.program ?? '',
    branch: user?.branch ?? '',
    location: user?.location ?? '',
    linkedinUrl: user?.linkedinUrl ?? '',
    githubUrl: user?.githubUrl ?? '',
    profilePhotoUrl: user?.profilePhotoUrl ?? '',
    profilePhotoFileName: '',
  };
}

function profileSavedKey(userId: string) {
  return `zenv-profile-saved:${userId}`;
}

function hasSavedProfile(user: AuthUser | null): boolean {
  if (!user) return false;
  return localStorage.getItem(profileSavedKey(user.id)) === 'true'
    || Boolean(
      user.phone
      || user.university
      || user.program
      || user.branch
      || user.location
      || user.linkedinUrl
      || user.githubUrl
      || user.profilePhotoUrl,
    );
}

export function ProfilePage() {
  const navigate = useNavigate();
  const [user, setUser] = useState<AuthUser | null>(
    () => peekClientCache<AuthUser>(apiCacheKey('/api/auth/me', getToken())) ?? getAuthUser(),
  );
  const [form, setForm] = useState<ProfileForm>(() =>
    toForm(peekClientCache<AuthUser>(apiCacheKey('/api/auth/me', getToken())) ?? getAuthUser()),
  );
  const [loading, setLoading] = useState(
    () => !peekClientCache<AuthUser>(apiCacheKey('/api/auth/me', getToken())),
  );
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [showSavedProfile, setShowSavedProfile] = useState(
    () => hasSavedProfile(peekClientCache<AuthUser>(apiCacheKey('/api/auth/me', getToken())) ?? getAuthUser()),
  );

  useEffect(() => {
    const token = getToken();
    if (!token) {
      navigate('/login', { replace: true });
      return;
    }
    const cached = peekClientCache<AuthUser>(apiCacheKey('/api/auth/me', token));
    if (cached) {
      setUser(cached);
      setForm(toForm(cached));
      setShowSavedProfile(hasSavedProfile(cached));
      setLoading(false);
      return;
    }
    (async () => {
      try {
        const me = await apiFetch<AuthUser>('/api/auth/me');
        setUser(me);
        setForm(toForm(me));
        setShowSavedProfile(hasSavedProfile(me));
        // Keep local session in sync with latest profile.
        setAuth(token, me);
      } catch (err: any) {
        if (err?.status === 401) {
          clearAuth();
          navigate('/login', { replace: true });
          return;
        }
        setError(err?.message || 'Failed to load profile.');
      } finally {
        setLoading(false);
      }
    })();
  }, [navigate]);

  function updateField<K extends keyof ProfileForm>(key: K, value: ProfileForm[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setSuccess(null);
  }

  async function handlePhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setSuccess(null);
    setUploadingPhoto(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await apiFetch<{ url: string; fileName: string }>('/api/uploads/avatar', {
        method: 'POST',
        body: fd,
      });
      setForm((prev) => ({ ...prev, profilePhotoUrl: res.url, profilePhotoFileName: res.fileName || file.name }));
    } catch (err: any) {
      setError(err?.message || 'Photo upload failed.');
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const name = form.name.trim();
    if (!name) {
      setError('Name is required.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name,
        phone: form.phone.trim() || undefined,
        university: form.university.trim() || undefined,
        program: form.program.trim() || undefined,
        branch: form.branch.trim() || undefined,
        location: form.location.trim() || undefined,
        linkedinUrl: form.linkedinUrl.trim() || undefined,
        githubUrl: form.githubUrl.trim() || undefined,
        profilePhotoUrl: form.profilePhotoUrl.trim() || undefined,
        profilePhotoFileName: form.profilePhotoFileName.trim() || undefined,
      };

      const updated = await apiFetch<AuthUser>('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });

      const token = getToken();
      if (token) {
        setAuth(token, updated);
        setClientCache(apiCacheKey('/api/auth/me', token), updated);
      }
      setUser(updated);
      setForm(toForm(updated));
      localStorage.setItem(profileSavedKey(updated.id), 'true');
      setSuccess('Profile saved.');
      setShowSavedProfile(true);
    } catch (err: any) {
      const details = err?.details?.fieldErrors
        ? Object.values(err.details.fieldErrors).flat().filter(Boolean).join(' ')
        : null;
      setError(details || err?.message || 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  }

  function handleLogout() {
    clearAuth();
    navigate('/login', { replace: true });
  }

  const initials = (form.name || user?.name || user?.email || 'U')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'U';

  return (
    <div className="container">
      <div className="page-header page-header-row">
        <div>
          <p className="page-kicker">Account</p>
          <h1 className="page-title">My profile</h1>
          <p className="page-lead">
            Keep your details up to date so the ZenV team can identify you and reach out when needed.
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate(user?.role === 'admin' ? '/admin' : '/candidate')}>
            Back to dashboard
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleLogout}>Sign out</button>
        </div>
      </div>

      <div className="profile-layout">
        <div className="card profile-summary-card">
          {loading ? (
            <ProfileSummarySkeleton />
          ) : (
          <div className="card-body" style={{ textAlign: 'center' }}>
            <div className="profile-avatar-wrap">
              {form.profilePhotoUrl ? (
                <img src={form.profilePhotoUrl} alt="Profile" className="profile-avatar" />
              ) : (
                <div className="profile-avatar profile-avatar-fallback" aria-label="Profile placeholder">
                  <span>{initials}</span>
                </div>
              )}
            </div>
            <h2 className="profile-summary-name">{form.name || user?.name || 'Your name'}</h2>
            <p className="profile-summary-email">{user?.email || ''}</p>
            <div style={{ marginTop: 10, display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
              <span className={`badge ${user?.role === 'admin' ? 'badge-approved' : 'badge-type'}`}>
                {user?.role === 'admin' ? (user.adminRole ? `Admin (${user.adminRole.replace('_', ' ')})` : 'Admin') : 'Candidate'}
              </span>
              {user?.isCampusAmbassador && (
                <span className="badge badge-ambassador" title="You are a verified campus ambassador">
                  <span className="badge-dot" aria-hidden="true" />Campus Ambassador
                </span>
              )}
              <span className="badge badge-pending" title="Trust score from verified reports; affects profile reach">
                Account score: {user?.accountScore ?? 100}
              </span>
            </div>

            <div className="profile-photo-actions">
              <label className={`btn btn-secondary btn-sm ${uploadingPhoto ? 'disabled' : ''}`} style={{ cursor: uploadingPhoto ? 'wait' : 'pointer' }}>
                {uploadingPhoto ? 'Uploading...' : (form.profilePhotoUrl ? 'Change photo' : 'Upload photo')}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handlePhotoChange}
                  disabled={uploadingPhoto}
                  style={{ display: 'none' }}
                />
              </label>
              {form.profilePhotoUrl && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => { setForm((p) => ({ ...p, profilePhotoUrl: '', profilePhotoFileName: '' })); setSuccess(null); }}
                  disabled={uploadingPhoto}
                >
                  Remove
                </button>
              )}
            </div>
            <p className="field-hint" style={{ marginTop: 10 }}>PNG, JPG, WEBP or GIF. Max 5 MB.</p>

            <div className="profile-summary-meta">
              <div className="profile-summary-meta-row">
                <span className="detail-label">Email verified</span>
                <span className="detail-value">{user?.emailVerifiedAt ? 'Yes' : 'No'}</span>
              </div>
              <div className="profile-summary-meta-row">
                <span className="detail-label">Member since</span>
                <span className="detail-value">{user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : '—'}</span>
              </div>
            </div>
          </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Profile details</h2>
              <p className="card-desc">This information is visible to you and can be used by admins for program coordination.</p>
            </div>
          </div>

          <div className="card-body" aria-busy={loading}>
            {loading ? (
              <ProfileDetailsSkeleton />
            ) : showSavedProfile ? (
              <>
                {success && (
                  <div className="alert alert-success profile-save-success" role="status">
                    <span className="profile-save-check" aria-hidden="true">✓</span>
                    <span>
                      <strong>Profile saved</strong>
                      <small>Your profile information has been updated.</small>
                    </span>
                  </div>
                )}

                <div className="profile-overview">
                  <div className="profile-overview-header">
                    <div>
                      <h2 className="card-title">Profile overview</h2>
                      <p className="card-desc">Your saved information is ready for the ZenV team.</p>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setShowSavedProfile(false);
                        setSuccess(null);
                      }}
                    >
                      Edit profile
                    </button>
                  </div>

                  <div className="profile-overview-grid">
                    <div className="profile-overview-item">
                      <span className="detail-label">Full name</span>
                      <strong>{user?.name || '—'}</strong>
                    </div>
                    <div className="profile-overview-item">
                      <span className="detail-label">Email</span>
                      <strong>{user?.email || '—'}</strong>
                    </div>
                    <div className="profile-overview-item">
                      <span className="detail-label">Phone</span>
                      <strong>{user?.phone || '—'}</strong>
                    </div>
                    <div className="profile-overview-item">
                      <span className="detail-label">Location</span>
                      <strong>{user?.location || '—'}</strong>
                    </div>
                    <div className="profile-overview-item">
                      <span className="detail-label">University / college</span>
                      <strong>{user?.university || '—'}</strong>
                    </div>
                    <div className="profile-overview-item">
                      <span className="detail-label">Program / degree</span>
                      <strong>{user?.program || '—'}</strong>
                    </div>
                    <div className="profile-overview-item profile-overview-item-full">
                      <span className="detail-label">Branch / specialization</span>
                      <strong>{user?.branch || '—'}</strong>
                    </div>
                    <div className="profile-overview-item">
                      <span className="detail-label">LinkedIn</span>
                      {user?.linkedinUrl ? (
                        <a href={user.linkedinUrl} target="_blank" rel="noreferrer noopener">
                          View LinkedIn profile
                        </a>
                      ) : (
                        <strong>—</strong>
                      )}
                    </div>
                    <div className="profile-overview-item">
                      <span className="detail-label">GitHub</span>
                      {user?.githubUrl ? (
                        <a href={user.githubUrl} target="_blank" rel="noreferrer noopener">
                          View GitHub profile
                        </a>
                      ) : (
                        <strong>—</strong>
                      )}
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <form onSubmit={handleSubmit}>
                {error && <div className="alert alert-error" role="alert">{error}</div>}
                {success && <div className="alert alert-success" role="status">{success}</div>}

                <div className="form-section" style={{ paddingTop: 0 }}>
                  <h3 className="form-section-title">Basic info</h3>
                  <p className="form-section-desc">Your name and contact details.</p>
                  <div className="field-grid">
                    <label className="field">
                      <span className="label">Full name <span className="req">*</span></span>
                      <input className="input" value={form.name} onChange={(e) => updateField('name', e.target.value)} placeholder="Your full name" maxLength={200} required />
                    </label>
                    <label className="field">
                      <span className="label">Email</span>
                      <input className="input" value={user?.email || ''} disabled readOnly />
                      <span className="field-hint">Email is used for sign-in and cannot be changed here.</span>
                    </label>
                    <label className="field">
                      <span className="label">Phone number</span>
                      <input className="input" value={form.phone} onChange={(e) => updateField('phone', e.target.value)} placeholder="+91 ..." maxLength={50} />
                    </label>
                    <label className="field">
                      <span className="label">Location</span>
                      <input className="input" value={form.location} onChange={(e) => updateField('location', e.target.value)} placeholder="City, Country" maxLength={200} />
                    </label>
                  </div>
                </div>

                <div className="form-section">
                  <h3 className="form-section-title">Education</h3>
                  <p className="form-section-desc">Your academic background.</p>
                  <div className="field-grid">
                    <label className="field">
                      <span className="label">University / College</span>
                      <input className="input" value={form.university} onChange={(e) => updateField('university', e.target.value)} placeholder="Your university" maxLength={200} />
                    </label>
                    <label className="field">
                      <span className="label">Program / Degree</span>
                      <input className="input" value={form.program} onChange={(e) => updateField('program', e.target.value)} placeholder="e.g. B.Tech, MBA" maxLength={200} />
                    </label>
                    <label className="field full">
                      <span className="label">Branch / Specialization</span>
                      <input className="input" value={form.branch} onChange={(e) => updateField('branch', e.target.value)} placeholder="e.g. Computer Science, Marketing" maxLength={200} />
                    </label>
                  </div>
                </div>

                <div className="form-section">
                  <h3 className="form-section-title">Social links</h3>
                  <p className="form-section-desc">Links help the team verify your work and connect with you.</p>
                  <div className="field-grid">
                    <label className="field">
                      <span className="label">LinkedIn profile</span>
                      <input className="input" type="url" value={form.linkedinUrl} onChange={(e) => updateField('linkedinUrl', e.target.value)} placeholder="https://www.linkedin.com/in/..." maxLength={1000} />
                    </label>
                    <label className="field">
                      <span className="label">GitHub profile</span>
                      <input className="input" type="url" value={form.githubUrl} onChange={(e) => updateField('githubUrl', e.target.value)} placeholder="https://github.com/..." maxLength={1000} />
                    </label>
                  </div>
                </div>

                <div className="form-actions" style={{ justifyContent: 'flex-start' }}>
                  <button type="submit" className="btn btn-primary" disabled={saving || uploadingPhoto}>
                    {saving ? 'Saving...' : 'Save profile'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
