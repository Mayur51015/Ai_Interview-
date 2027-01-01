import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import ProtectedRoute, { CANONICAL_ROLES, normalizeRole } from './components/common/ProtectedRoute';
import ApplicationLayout from './components/layout/ApplicationLayout';
import PublicLayout from './components/layout/PublicLayout';

// Route-level code splitting with lazy loading
const LandingPage = lazy(() => import('./pages/LandingPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'));
const EmailVerificationPage = lazy(() => import('./pages/EmailVerificationPage'));
const UnauthorizedPage = lazy(() => import('./pages/UnauthorizedPage'));
const SuspendedPage = lazy(() => import('./pages/SuspendedPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const FresherDashboardPage = lazy(() => import('./pages/FresherDashboardPage'));
const RecruiterDashboardPage = lazy(() => import('./pages/RecruiterDashboardPage'));
const RecruiterCandidatePage = lazy(() => import('./pages/RecruiterCandidatePage'));
const RecruiterPendingPage = lazy(() => import('./pages/RecruiterPendingPage'));
const AdminDashboardPage = lazy(() => import('./pages/AdminDashboardPage'));
const AdminUsersPage = lazy(() => import('./pages/AdminUsersPage'));
const AdminRecruiterPage = lazy(() => import('./pages/AdminRecruiterPage'));
const AdminInterviewsPage = lazy(() => import('./pages/AdminInterviewsPage'));
const AdminAnalyticsPage = lazy(() => import('./pages/AdminAnalyticsPage'));
const AdminAuditLogsPage = lazy(() => import('./pages/AdminAuditLogsPage'));
const AdminSystemHealthPage = lazy(() => import('./pages/AdminSystemHealthPage'));
const AdminSettingsPage = lazy(() => import('./pages/AdminSettingsPage'));
const InterviewPage = lazy(() => import('./pages/InterviewPage'));
const LiveInterviewPage = lazy(() => import('./pages/LiveInterviewPage'));
const HrSimulatorPage = lazy(() => import('./pages/HrSimulatorPage'));
const ProjectDefensePage = lazy(() => import('./pages/ProjectDefensePage'));
const JobBlueprintPage = lazy(() => import('./pages/JobBlueprintPage'));
const CommunityPage = lazy(() => import('./pages/CommunityPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const ResumePage = lazy(() => import('./pages/ResumePage'));
const CandidateOnboardingPage = lazy(() => import('./pages/CandidateOnboardingPage'));
const RecruiterOnboardingPage = lazy(() => import('./pages/RecruiterOnboardingPage'));
const EvaluationReportPage = lazy(() => import('./pages/EvaluationReportPage'));
const CandidateInterviewersPage = lazy(() => import('./pages/CandidateInterviewersPage'));
const InterviewerDashboardPage = lazy(() => import('./pages/InterviewerDashboardPage'));
const AdminExpertInterviewersPage = lazy(() => import('./pages/AdminExpertInterviewersPage'));
const AdminReviewQueuePage = lazy(() => import('./pages/AdminReviewQueuePage'));
const AdminAssessmentIntegrityPage = lazy(() => import('./pages/AdminAssessmentIntegrityPage'));
const ApplicationsPage = lazy(() => import('./pages/ApplicationsPage'));
const ApplicationDetailPage = lazy(() => import('./pages/ApplicationDetailPage'));
const InterviewDebriefPage = lazy(() => import('./pages/InterviewDebriefPage'));
const LearningPlannerPage = lazy(() => import('./pages/LearningPlannerPage'));
const OpportunitiesPage = lazy(() => import('./pages/OpportunitiesPage'));
const OpportunityDetailPage = lazy(() => import('./pages/OpportunityDetailPage'));
const RecruiterOpportunitiesPage = lazy(() => import('./pages/RecruiterOpportunitiesPage'));
const AdminOpportunitiesPage = lazy(() => import('./pages/AdminOpportunitiesPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

function PageLoader() {
  return (
    <div className="flex items-center justify-center min-h-[45vh] p-8">
      <div className="flex flex-col items-center gap-3 bg-[var(--surface-card)] border border-[var(--border-color)] rounded-lg px-8 py-6 shadow-erp">
        <img
          src="/brand/mavi-logo.png"
          alt="Loading MaVi AI..."
          className="w-10 h-10 object-contain select-none"
        />
        <div className="w-5 h-5 border-2 border-[var(--accent-primary)] border-t-transparent rounded-full animate-spin" />
        <p className="text-xs text-[var(--text-secondary)] font-medium">Loading workspace...</p>
      </div>
    </div>
  );
}

function LegacyPlaygroundRedirect() {
  const { user, isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <PageLoader />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (user?.accountStatus === 'suspended' || user?.status === 'suspended') {
    return <Navigate to="/suspended" replace />;
  }

  const userRoles = new Set();
  if (user?.role) {
    const nr = normalizeRole(user.role);
    if (nr) userRoles.add(nr);
  }
  if (Array.isArray(user?.roles)) {
    user.roles.forEach((r) => {
      const nr = normalizeRole(r);
      if (nr) userRoles.add(nr);
    });
  }

  if (userRoles.has(CANONICAL_ROLES.ADMIN)) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  if (userRoles.has(CANONICAL_ROLES.RECRUITER)) {
    const isVerified =
      (user?.verificationStatus || user?.recruiter?.verification_status || '').toLowerCase() === 'verified';
    return <Navigate to={isVerified ? '/recruiter/dashboard' : '/recruiter/pending'} replace />;
  }

  return <Navigate to="/candidate/dashboard" replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <Suspense fallback={<PageLoader />}>
            <Routes>
            {/* 1. Public Marketing & Auth Routes */}
            <Route element={<PublicLayout />}>
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/verify-email" element={<EmailVerificationPage />} />
              <Route path="/unauthorized" element={<UnauthorizedPage />} />
              <Route path="/suspended" element={<SuspendedPage />} />
            </Route>

            {/* 2. Authenticated Enterprise Portal Routes (Zeal ERP Shell) */}
            <Route
              element={
                <ProtectedRoute>
                  <ApplicationLayout />
                </ProtectedRoute>
              }
            >
              {/* Smart Router */}
              <Route path="/dashboard" element={<DashboardPage />} />

              {/* Role Dashboards */}
              <Route
                path="/candidate/dashboard"
                element={
                  <ProtectedRoute rolesAllowed={['CANDIDATE']}>
                    <FresherDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/fresher/dashboard"
                element={
                  <ProtectedRoute rolesAllowed={['CANDIDATE']}>
                    <FresherDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/recruiter/dashboard"
                element={
                  <ProtectedRoute rolesAllowed={['RECRUITER']}>
                    <RecruiterDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/recruiter/candidates"
                element={
                  <ProtectedRoute rolesAllowed={['RECRUITER']}>
                    <RecruiterCandidatePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/recruiter/opportunities"
                element={
                  <ProtectedRoute rolesAllowed={['RECRUITER']} adminGovernance>
                    <RecruiterOpportunitiesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/recruiter/pending"
                element={
                  <ProtectedRoute rolesAllowed={['RECRUITER']}>
                    <RecruiterPendingPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/dashboard"
                element={
                  <ProtectedRoute rolesAllowed={['ADMIN']}>
                    <AdminDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/users"
                element={
                  <ProtectedRoute rolesAllowed={['ADMIN']}>
                    <AdminUsersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/recruiters"
                element={
                  <ProtectedRoute rolesAllowed={['ADMIN']}>
                    <AdminRecruiterPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/interviews"
                element={
                  <ProtectedRoute rolesAllowed={['ADMIN']}>
                    <AdminInterviewsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/analytics"
                element={
                  <ProtectedRoute rolesAllowed={['ADMIN']}>
                    <AdminAnalyticsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/audit-logs"
                element={
                  <ProtectedRoute rolesAllowed={['ADMIN']}>
                    <AdminAuditLogsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/health"
                element={
                  <ProtectedRoute rolesAllowed={['ADMIN']}>
                    <AdminSystemHealthPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/settings"
                element={
                  <ProtectedRoute rolesAllowed={['ADMIN']}>
                    <AdminSettingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/expert-interviewers"
                element={
                  <ProtectedRoute rolesAllowed={['ADMIN']}>
                    <AdminExpertInterviewersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/review-queue"
                element={
                  <ProtectedRoute rolesAllowed={['ADMIN']}>
                    <AdminReviewQueuePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/assessment-integrity"
                element={
                  <ProtectedRoute rolesAllowed={['ADMIN']}>
                    <AdminAssessmentIntegrityPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/opportunities"
                element={
                  <ProtectedRoute rolesAllowed={['ADMIN']}>
                    <AdminOpportunitiesPage />
                  </ProtectedRoute>
                }
              />

              {/* Feature Workspaces */}
              <Route
                path="/interview"
                element={
                  <ProtectedRoute rolesAllowed={['CANDIDATE']}>
                    <InterviewPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/hr-coach"
                element={
                  <ProtectedRoute rolesAllowed={['CANDIDATE']}>
                    <HrSimulatorPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/project-defense"
                element={
                  <ProtectedRoute rolesAllowed={['CANDIDATE']}>
                    <ProjectDefensePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/blueprints"
                element={
                  <ProtectedRoute rolesAllowed={['CANDIDATE']}>
                    <JobBlueprintPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/applications"
                element={
                  <ProtectedRoute rolesAllowed={['CANDIDATE']}>
                    <ApplicationsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/applications/:id"
                element={
                  <ProtectedRoute rolesAllowed={['CANDIDATE']}>
                    <ApplicationDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/debriefs"
                element={
                  <ProtectedRoute rolesAllowed={['CANDIDATE']}>
                    <InterviewDebriefPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/learning"
                element={
                  <ProtectedRoute rolesAllowed={['CANDIDATE']}>
                    <LearningPlannerPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/opportunities"
                element={
                  <ProtectedRoute rolesAllowed={['CANDIDATE']}>
                    <OpportunitiesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/opportunities/:id"
                element={
                  <ProtectedRoute rolesAllowed={['CANDIDATE']}>
                    <OpportunityDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/live-interview" element={<LiveInterviewPage />} />
              <Route path="/coding" element={<LegacyPlaygroundRedirect />} />
              <Route path="/playground" element={<LegacyPlaygroundRedirect />} />
              <Route path="/hr-simulator" element={<Navigate to="/hr-coach" replace />} />
              <Route
                path="/resume"
                element={
                  <ProtectedRoute rolesAllowed={['CANDIDATE']}>
                    <ResumePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/candidate/interviewers"
                element={
                  <ProtectedRoute rolesAllowed={['CANDIDATE']}>
                    <CandidateInterviewersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/interviewer/dashboard"
                element={
                  <ProtectedRoute rolesAllowed={['RECRUITER']} adminGovernance>
                    <InterviewerDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/interviewer/availability"
                element={
                  <ProtectedRoute rolesAllowed={['RECRUITER']} adminGovernance>
                    <InterviewerDashboardPage initialTab="availability" />
                  </ProtectedRoute>
                }
              />
              <Route path="/profile" element={<ProfilePage />} />
              <Route
                path="/settings"
                element={
                  <ProtectedRoute>
                    <SettingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/settings/:section"
                element={
                  <ProtectedRoute>
                    <SettingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/onboarding"
                element={
                  <ProtectedRoute rolesAllowed={['CANDIDATE']}>
                    <CandidateOnboardingPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/candidate/onboarding"
                element={
                  <ProtectedRoute rolesAllowed={['CANDIDATE']}>
                    <CandidateOnboardingPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/recruiter/onboarding" element={<RecruiterOnboardingPage />} />
              <Route path="/reports" element={<EvaluationReportPage />} />
              <Route path="/reports/:requestId" element={<EvaluationReportPage />} />
              <Route path="/community" element={<CommunityPage />} />
            </Route>

            {/* 404 Fallback */}
            <Route
              path="*"
              element={
                <PublicLayout>
                  <NotFoundPage />
                </PublicLayout>
              }
            />
          </Routes>
          </Suspense>

          <Toaster
            position="top-right"
            toastOptions={{
              duration: 3500,
              className:
                '!bg-[var(--surface-card)] !text-[var(--text-primary)] !border !border-[var(--border-color)] !rounded-lg !shadow-erp-elevated !text-xs sm:!text-sm',
              success: { iconTheme: { primary: '#16A34A', secondary: '#fff' } },
              error: { iconTheme: { primary: '#DC2626', secondary: '#fff' } },
            }}
          />
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}
