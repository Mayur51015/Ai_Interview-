import { useState, useEffect, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from '../../../context/AuthContext';
import { getSocketBaseUrl } from '../../../utils/socketConfig';
import {
  progressAPI,
  interviewAPI,
  resumeAPI,
  liveConnectAPI,
  recruiterAPI,
  profileAPI,
  applicationsAPI,
  debriefAPI,
  learningAPI,
} from '../../../api';
import PageHeader from '../../layout/PageHeader';
import CandidateWelcome from './CandidateWelcome';
import CandidateStats from './CandidateStats';
import CareerContinuityWidget from './CareerContinuityWidget';
import InterviewLaunchHub from './InterviewLaunchHub';
import RecentEvaluations from './RecentEvaluations';
import ResumeATSCard from './ResumeATSCard';
import SkillPerformance from './SkillPerformance';
import SkillIntelligenceHub from './SkillIntelligenceHub';
import UpcomingInterviews from './UpcomingInterviews';
import { RefreshCw, AlertCircle } from 'lucide-react';

/**
 * CandidateDashboard Orchestrator
 * Unified educational portal workspace for candidates.
 * Backed strictly by real API data with structured loading, empty, and error states.
 */
export default function CandidateDashboard({
  user: initialUser,
  dashboard: initialDashboard,
  recentInterviews: initialRecent,
}) {
  const { user: authUser, session, isAuthenticated } = useAuth();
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
  const [careerSummary, setCareerSummary] = useState(null);
  const [recentDebriefs, setRecentDebriefs] = useState([]);
  const [learningDashboard, setLearningDashboard] = useState(null);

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
      const [dashRes, intRes, resumeRes, reqRes, recRes, profRes, appSumRes, debRes, learnRes] = await Promise.allSettled([
        progressAPI.getDashboard(),
        interviewAPI.list({ limit: 5 }),
        resumeAPI.getLatest(),
        liveConnectAPI.getMyRequests(),
        recruiterAPI.listVerified(),
        profileAPI.getMyProfile(),
        applicationsAPI.getSummary(),
        debriefAPI.list({ limit: 3 }),
        learningAPI.getDashboard(),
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

      if (appSumRes.status === 'fulfilled' && appSumRes.value.data?.success) {
        setCareerSummary(appSumRes.value.data.data);
      }

      if (debRes.status === 'fulfilled' && debRes.value.data?.success) {
        setRecentDebriefs(debRes.value.data.data?.debriefs || []);
      }

      if (learnRes.status === 'fulfilled' && learnRes.value.data?.success) {
        setLearningDashboard(learnRes.value.data.data);
      }

      // If every critical call rejected, surface connection error cleanly
      const allRejected = [dashRes, intRes, profRes].every((r) => r.status === 'rejected');
      if (allRejected) {
        setFetchError('Unable to reach workspace data services. Please verify your connection.');
      } else {
        setFetchError(null);
      }
    } catch (err) {
      setFetchError(err.message || 'Failed to load dashboard data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return undefined;
    const timer = setTimeout(() => {
      loadAllCandidateData();
    }, 0);
    return () => clearTimeout(timer);
  }, [isAuthenticated, loadAllCandidateData]);

  // Real-time socket listener for dashboard refresh events
  useEffect(() => {
    const token = session?.access_token || localStorage.getItem('accessToken');
    if (!isAuthenticated || !token) return undefined;

    const socket = io(getSocketBaseUrl(), {
      auth: { token },
      transports: ['websocket'],
      reconnectionAttempts: 3,
    });

    const handleRealtimeUpdate = (data) => {
      if (
        data?.type === 'EVALUATION_COMPLETED' ||
        data?.type === 'INTERVIEW_UPDATED' ||
        data?.type === 'RESUME_ANALYZED' ||
        data?.type === 'evaluation_ready'
      ) {
        loadAllCandidateData(true);
      }
    };

    socket.on('notification', handleRealtimeUpdate);
    socket.on('notification:new', handleRealtimeUpdate);
    socket.on('interview-status-changed', handleRealtimeUpdate);

    return () => {
      socket.disconnect();
    };
  }, [isAuthenticated, session?.access_token, loadAllCandidateData]);

  if (fetchError && !dashboardData && !userProfile && !loading) {
    return (
      <div className="space-y-6 pb-10 animate-fade-in">
        <PageHeader
          title="Candidate Preparation Workspace"
          subtitle="Practice role-tailored technical and behavioral mock interviews."
        />
        <div className="erp-card border-red-300 dark:border-red-900/50 p-8 text-center max-w-lg mx-auto">
          <AlertCircle className="w-10 h-10 text-red-600 dark:text-red-400 mx-auto mb-3" />
          <h2 className="erp-section-title mb-1.5">
            Unable to Load Workspace Data
          </h2>
          <p className="text-[13px] text-[var(--text-secondary)] mb-5">
            We encountered a connection issue while fetching your candidate dashboard records.
          </p>
          <button
            type="button"
            onClick={() => {
              setFetchError(null);
              loadAllCandidateData();
            }}
            className="btn-primary px-4 py-2 text-xs"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry Connection</span>
          </button>
        </div>
      </div>
    );
  }

  const isSyncPending =
    userProfile &&
    (userProfile.isFullySynchronized === false || userProfile.syncStatus?.mysqlSynced === false);

  const headerActions = (
    <button
      type="button"
      onClick={() => loadAllCandidateData(true)}
      disabled={loading || refreshing}
      className="btn-secondary px-3 py-1.5 text-xs font-medium"
      title="Refresh statistics"
    >
      <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-[var(--accent-primary)]' : ''}`} />
      <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
    </button>
  );

  return (
    <div className="space-y-6 pb-10 animate-fade-in">
      <PageHeader
        title="Candidate Preparation Workspace"
        subtitle="Practice role-tailored technical and behavioral mock interviews, screen your resume, and review feedback reports."
        actions={headerActions}
      />

      {isSyncPending && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 rounded-lg p-3.5 flex items-center gap-3 text-xs text-amber-800 dark:text-amber-200">
          <RefreshCw className="w-4 h-4 animate-spin text-amber-600 dark:text-amber-400 shrink-0" />
          <div>
            <strong>Synchronization Pending:</strong> Recent profile attributes are being synchronized with the relational database. Practice sessions and resume analysis remain available.
          </div>
        </div>
      )}

      <CandidateWelcome
        user={currentUser}
        profile={userProfile}
        onStartClick={scrollToLaunchHub}
      />

      <CandidateStats
        overview={dashboardData?.overview}
        loading={loading && !dashboardData}
      />

      <CareerContinuityWidget
        careerSummary={careerSummary}
        recentDebriefs={recentDebriefs}
        learningDashboard={learningDashboard}
        loading={loading && !careerSummary && !learningDashboard}
      />

      <div ref={launchHubRef}>
        <InterviewLaunchHub launchHub={dashboardData?.launchHub} profile={userProfile} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6">
          <RecentEvaluations
            interviews={recentInterviews}
            loading={loading && recentInterviews.length === 0}
          />

          <SkillIntelligenceHub />
        </div>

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
