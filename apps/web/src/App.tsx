import { Suspense, lazy, type ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AdminPageLayout } from './components/AdminPageLayout';
import { HomePage } from './pages/HomePage';
import {
  AuthRouteSkeleton,
  FormRouteSkeleton,
  PageRouteSkeleton,
  PublicCandidateSkeleton,
} from './components/Skeletons';

const SubmitPage = lazy(() =>
  import('./pages/SubmitPage').then((m) => ({ default: m.SubmitPage })),
);
const AuthPage = lazy(() =>
  import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })),
);
const VerifyEmailPage = lazy(() =>
  import('./pages/VerifyEmailPage').then((m) => ({ default: m.VerifyEmailPage })),
);
const AuthCallbackPage = lazy(() =>
  import('./pages/AuthCallbackPage').then((m) => ({ default: m.AuthCallbackPage })),
);
const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage })),
);
const AdminAccountsPage = lazy(() =>
  import('./pages/AdminAccountsPage').then((m) => ({ default: m.AdminAccountsPage })),
);
const AdminReferralVerificationPage = lazy(() =>
  import('./pages/AdminReferralVerificationPage').then((m) => ({ default: m.AdminReferralVerificationPage })),
);
const AdminFeedPage = lazy(() =>
  import('./pages/AdminFeedPage').then((m) => ({ default: m.AdminFeedPage })),
);
const FeedPage = lazy(() =>
  import('./pages/FeedPage').then((m) => ({ default: m.FeedPage })),
);
const AdminRolesPage = lazy(() =>
  import('./pages/AdminRolesPage').then((m) => ({ default: m.AdminRolesPage })),
);
const AdminReportsPage = lazy(() =>
  import('./pages/AdminReportsPage').then((m) => ({ default: m.AdminReportsPage })),
);
const AdminModerationPage = lazy(() =>
  import('./pages/AdminModerationPage').then((m) => ({ default: m.AdminModerationPage })),
);
const AdminLimitsPage = lazy(() =>
  import('./pages/AdminLimitsPage').then((m) => ({ default: m.AdminLimitsPage })),
);
const CandidateDashboardPage = lazy(() =>
  import('./pages/CandidateDashboardPage').then((m) => ({ default: m.CandidateDashboardPage })),
);
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })),
);
const ReviewsPage = lazy(() =>
  import('./pages/ReviewsPage').then((m) => ({ default: m.ReviewsPage })),
);
const PublicCandidatePage = lazy(() =>
  import('./pages/PublicCandidatePage').then((m) => ({ default: m.PublicCandidatePage })),
);

function withSuspense(node: ReactNode, fallback: ReactNode) {
  return <Suspense fallback={fallback}>{node}</Suspense>;
}

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/submit" element={withSuspense(<SubmitPage />, <FormRouteSkeleton />)} />
        <Route path="/login" element={withSuspense(<AuthPage />, <AuthRouteSkeleton />)} />
        <Route path="/signup" element={withSuspense(<AuthPage />, <AuthRouteSkeleton />)} />
        <Route path="/verify-email" element={withSuspense(<VerifyEmailPage />, <AuthRouteSkeleton />)} />
        <Route path="/auth/callback" element={withSuspense(<AuthCallbackPage />, <AuthRouteSkeleton />)} />
        <Route path="/profile" element={withSuspense(<ProfilePage />, <FormRouteSkeleton />)} />
        <Route path="/reviews" element={withSuspense(<ReviewsPage />, <PageRouteSkeleton />)} />
        <Route path="/feed" element={withSuspense(<FeedPage />, <PageRouteSkeleton />)} />
        <Route path="/candidate" element={withSuspense(<CandidateDashboardPage />, <PageRouteSkeleton />)} />
        <Route path="/candidate/:id" element={withSuspense(<PublicCandidatePage />, <PublicCandidateSkeleton />)} />
        <Route path="/admin" element={<AdminPageLayout />}>
          <Route index element={<Navigate to="submissions" replace />} />
          <Route path="submissions" element={<AdminDashboardPage />} />
          <Route path="feed" element={<AdminFeedPage />} />
          <Route path="roles" element={<AdminRolesPage />} />
          <Route path="reports" element={<AdminReportsPage />} />
          <Route path="moderation" element={<AdminModerationPage />} />
          <Route path="limits" element={<AdminLimitsPage />} />
          <Route path="accounts" element={<AdminAccountsPage />} />
          <Route path="referrals" element={<AdminReferralVerificationPage />} />
        </Route>
        <Route path="/admin/login" element={<Navigate to="/login" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
