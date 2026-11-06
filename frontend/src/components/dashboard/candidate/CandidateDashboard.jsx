import { useState, useEffect, useRef } from 'react';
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
import UpcomingInterviews from './UpcomingInterviews';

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
  const { user: authUser, isAuthenticated } = useAuth();
  const currentUser = initialUser || authUser;

  const [loading, setLoading] = useState(true);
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

  useEffect(() => {
    let isMounted = true;
    if (!isAuthenticated) return;

    async function loadAllCandidateData() {
      setLoading(true);

      const [dashRes, intRes, resumeRes, reqRes, recRes, profRes] = await Promise.allSettled([
        progressAPI.getDashboard(),
        interviewAPI.list({ limit: 5 }),
        resumeAPI.getLatest(),
        liveConnectAPI.getMyRequests(),
        recruiterAPI.listVerified(),
        profileAPI.getMyProfile(),
      ]);

      if (!isMounted) return;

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

      setLoading(false);
    }

    loadAllCandidateData();

    return () => {
      isMounted = false;
    };
  }, [isAuthenticated]);

  return (
    <div className="space-y-6 pb-12 font-sans animate-fade-in">
      {/* 1. In-Canvas Page Header */}
      <PageHeader
        title="Candidate Preparation Workspace"
        subtitle="Practice role-tailored technical and behavioral mock interviews, optimize your ATS resume score, and review performance reports."
      />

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

      {/* 4. Primary AI Interview Launch Hub */}
      <div ref={launchHubRef}>
        <InterviewLaunchHub />
      </div>

      {/* 5. Main Split Columns: Evaluations, Resume Health, Skills & Scheduled Sessions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (7 cols): Recent Evaluations & Category Breakdown */}
        <div className="lg:col-span-7 space-y-6">
          <RecentEvaluations
            interviews={recentInterviews}
            loading={loading && recentInterviews.length === 0}
          />

          <SkillPerformance
            categories={dashboardData?.categoryPerformance}
            loading={loading && !dashboardData}
          />
        </div>

        {/* Right Column (5 cols): Resume ATS Card & Upcoming Scheduled Sessions */}
        <div className="lg:col-span-5 space-y-6">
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

