import { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../../../context/AuthContext';
import {
  progressAPI,
  interviewAPI,
  resumeAPI,
  liveConnectAPI,
  recruiterAPI,
  profileAPI,
} from '../../../api';
import PageHeader from '../../layout/PageHeader';
import CandidateWelcome from './CandidateWelcome';
import CandidateStats from './CandidateStats';
import InterviewLaunchHub from './InterviewLaunchHub';
import RecentEvaluations from './RecentEvaluations';
import ResumeATSCard from './ResumeATSCard';
import SkillPerformance from './SkillPerformance';
import SkillIntelligenceHub from './SkillIntelligenceHub';
import UpcomingInterviews from './UpcomingInterviews';
import { RefreshCw, AlertCircle } from 'lucide-react';

/**
 * CandidateDashboard Orchestrator
 * Modular, clean, role-tailored dashboard for Candidates.
 * Strictly uses real data, handles loading/empty/error states gracefully.
 */
export default function CandidateDashboard({
  user: initialUser,
  dashboard: initialDashboard,
  recentInterviews: initialRecent,
}) {
  const { user: authUser, isAuthenticated, socket } = useAuth();
  const currentUser = initialUser || authUser;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState(null);
  const [dashboardData, setDashboardData] = useState(initialDashboard || null);
  const [recentInterviews, setRecentInterviews] = useState(initialRecent || []);
  const [resumeAnalysis, setResumeAnalysis] = useState(null);
  const [upcomingRequests, setUpcomingRequests] = useState([]);
  const [verifiedRecruiters, setVerifiedRecruiters] = useState([]);
  const [userProfile, setUserProfile] = useState(null);

  const launchHubRef = useRef(null);

  const scrollToLaunchHub = () => {
    if (launchHubRef.current) {
      launchHubRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const loadAllCandidateData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const [dashRes, intRes, resumeRes, reqRes, recRes, profRes] = await Promise.allSettled([
        progressAPI.getDashboard(),
        interviewAPI.list({ limit: 5 }),
        resumeAPI.getLatest(),
        liveConnectAPI.getMyRequests(),
        recruiterAPI.listVerified(),
        profileAPI.getMyProfile(),
      ]);

      if (dashRes.status === 'fulfilled' && dashRes.value.data?.success) {
        setDashboardData(dashRes.value.data.data);
      }

      if (intRes.status === 'fulfilled' && intRes.value.data?.success) {
        const payload = intRes.value.data.data;
        setRecentInterviews(Array.isArray(payload) ? payload : (payload?.interviews || []));
      }

      if (resumeRes.status === 'fulfilled' && resumeRes.value.data?.success) {
        setResumeAnalysis(resumeRes.value.data.data?.analysis || null);
      }

      if (reqRes.status === 'fulfilled' && reqRes.value.data?.success) {
        setUpcomingRequests(reqRes.value.data.data?.requests || []);
      }

      if (recRes.status === 'fulfilled' && recRes.value.data?.success) {
        setVerifiedRecruiters(recRes.value.data.data?.recruiters || []);
      }

      if (profRes.status === 'fulfilled' && profRes.value.data?.success) {
        setUserProfile(profRes.value.data.data?.profile || null);
      }
    } catch (err) {
      console.warn('Dashboard data fetch warning:', err.message);
      setFetchError(err.message || 'Failed to load dashboard data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    loadAllCandidateData();
  }, [isAuthenticated, loadAllCandidateData]);

  // Real-time socket listener for dashboard refresh events (evaluations, completed interviews)
  useEffect(() => {
    if (!socket) return;

    const handleRealtimeUpdate = (data) => {
      // Refresh on notification or interview completion event
      if (data?.type === 'EVALUATION_COMPLETED' || data?.type === 'INTERVIEW_UPDATED' || data?.type === 'RESUME_ANALYZED') {
        loadAllCandidateData(true);
      }
    };

    socket.on('notification', handleRealtimeUpdate);
    socket.on('interview-status-changed', handleRealtimeUpdate);

    return () => {
      socket.off('notification', handleRealtimeUpdate);
      socket.off('interview-status-changed', handleRealtimeUpdate);
    };
  }, [socket, loadAllCandidateData]);

  // Dedicated error state if initial load failed and no cached data is present
  if (fetchError && !dashboardData && !userProfile && !loading) {
    return (
      <div className="space-y-6 pb-12 font-sans animate-fade-in">
        <PageHeader
          title="Candidate Preparation Workspace"
          subtitle="Practice role-tailored technical and behavioral mock interviews."
        />
        <div className="bg-white dark:bg-surface-900 border border-red-200 dark:border-red-900/50 rounded-2xl p-8 text-center max-w-lg mx-auto shadow-sm">
          <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
          <h2 className="text-lg font-bold text-[#172033] dark:text-white mb-2">
            Unable to Load Workspace Data
          </h2>
          <p className="text-sm text-[#64748B] dark:text-surface-400 mb-6">
            We encountered a connection issue while fetching your candidate dashboard data.
          </p>
          <button
            onClick={() => {
              setFetchError(null);
              loadAllCandidateData();
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-[#2563EB] hover:bg-blue-700 transition-colors shadow-xs"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Retry Connection</span>
          </button>
        </div>
      </div>
    );
  }

  const isSyncPending = userProfile && (userProfile.isFullySynchronized === false || userProfile.syncStatus?.mysqlSynced === false);

  return (
    <div className="space-y-6 pb-12 font-sans animate-fade-in">
      {/* 1. In-Canvas Page Header with Refresh Action */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <PageHeader
          title="Candidate Preparation Workspace"
          subtitle="Practice role-tailored technical and behavioral mock interviews, optimize your ATS resume score, and review performance reports."
        />

        <button
          onClick={() => loadAllCandidateData(true)}
          disabled={loading || refreshing}
          className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-surface-600 dark:text-surface-300 bg-white dark:bg-surface-800 border border-surface-200 dark:border-surface-700 hover:border-[#2563EB] hover:text-[#2563EB] transition-colors shadow-2xs"
          title="Refresh authentic statistics"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-[#2563EB]' : ''}`} />
          <span>{refreshing ? 'Syncing...' : 'Refresh Stats'}</span>
        </button>
      </div>

      {/* Synchronization Pending State Banner */}
      {isSyncPending && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl p-3.5 flex items-center gap-3 text-xs text-amber-800 dark:text-amber-200 animate-fade-in">
          <RefreshCw className="w-4 h-4 animate-spin text-amber-600 dark:text-amber-400 shrink-0" />
          <div>
            <strong>Synchronization Pending:</strong> Recent profile attributes are being synchronized with the relational datastore. Your practice sessions, resume scoring, and mock interviews are active and unrestricted.
          </div>
        </div>
      )}

      {/* 2. Welcome & Real Profile Summary */}
      <CandidateWelcome
        user={currentUser}
        profile={userProfile}
        onStartClick={scrollToLaunchHub}
      />

      {/* 3. Real Performance Statistics Grid */}
      <CandidateStats
        overview={dashboardData?.overview}
        loading={loading && !dashboardData}
      />

      {/* 4. Primary AI Interview Launch Hub with Integrated Stats */}
      <div ref={launchHubRef}>
        <InterviewLaunchHub launchHub={dashboardData?.launchHub} profile={userProfile} />
      </div>

      {/* 5. Main Split Columns: Evaluations, Resume Health, Skills & Scheduled Sessions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (7 cols): Recent Evaluations & Category Breakdown */}
        <div className="lg:col-span-7 space-y-6">
          <RecentEvaluations
            interviews={recentInterviews}
            loading={loading && recentInterviews.length === 0}
          />

          {/* ML-01 Intelligent Skill Gap Detection & Competency Intelligence Engine */}
          <SkillIntelligenceHub />
        </div>

        {/* Right Column (5 cols): Skill Performance, Resume ATS Card & Upcoming Scheduled Sessions */}
        <div className="lg:col-span-5 space-y-6">
          <SkillPerformance
            categories={dashboardData?.categoryPerformance}
            loading={loading && !dashboardData}
          />

          <ResumeATSCard
            resumeAnalysis={resumeAnalysis}
            loading={loading && !resumeAnalysis}
          />

          <UpcomingInterviews
            requests={upcomingRequests}
            verifiedRecruiters={verifiedRecruiters}
            loading={loading && upcomingRequests.length === 0}
          />
        </div>
      </div>
    </div>
  );
}
