import { Navigate } from 'react-router-dom';

/**
 * Legacy route kept for backwards compatibility.
 * The real login/signup page with Admin/Candidate selection is at /login.
 */
export function AdminLoginPage() {
  return <Navigate to="/login" replace />;
}
