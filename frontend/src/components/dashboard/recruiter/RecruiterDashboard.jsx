import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { recruiterAPI } from '../../../api';
import PageHeader from '../../layout/PageHeader';
import RecruiterWelcomeBanner from './RecruiterWelcomeBanner';
import RecruiterAvailabilityControl from './RecruiterAvailabilityControl';
import RecruitmentStatsGrid from './RecruitmentStatsGrid';
import TodayInterviewAgenda from './TodayInterviewAgenda';
import IncomingRequestsQueue from './IncomingRequestsQueue';
import RecentCandidateActivity from './RecentCandidateActivity';
import CandidateDiscoveryShortcut from './CandidateDiscoveryShortcut';
import { Search, Video, RefreshCw } from 'lucide-react';

/**
 * RecruiterDashboard Orchestrator Component
 * Clean, focused, role-tailored workspace for Recruiters and Technical Interviewers.
 * Modularized for high operational efficiency without cluttered candidate tables.
 */
export default function RecruiterDashboard() {
  const { user, isAuthenticated } = useAuth();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [recruiterProfile, setRecruiterProfile] = useState(null);
  const [availability, setAvailability] = useState('OFFLINE');
  const [stats, setStats] = useState({
    registeredCandidates: 0,
    pipelineCandidates: 0,
    pendingRequests: 0,
    scheduledInterviews: 0,
    completedEvaluations: 0,
  });
  const [scheduledInterviews, setScheduledInterviews] = useState([]);
  const [recentActivity, setRecentActivity] = useState([]);

  const isVerified = (recruiterProfile?.verification_status || '').toLowerCase() === 'verified';

  const loadRecruiterData = async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const [profRes, statsRes, schedRes, actRes] = await Promise.allSettled([
        recruiterAPI.getProfile(),
        recruiterAPI.getStats(),
        recruiterAPI.getScheduledInterviews(),
        recruiterAPI.getRecentActivity(),
      ]);

      if (profRes.status === 'fulfilled' && profRes.value.data?.success) {
        const prof = profRes.value.data.data.profile;
        setRecruiterProfile(prof);
        if (prof?.availability_status) {
          setAvailability(prof.availability_status);
        }
      }

      if (statsRes.status === 'fulfilled' && statsRes.value.data?.success) {
        const statsPayload = statsRes.value.data.data?.stats || statsRes.value.data.data || {};
        setStats(statsPayload);
      }

      if (schedRes.status === 'fulfilled' && schedRes.value.data?.success) {
        const schedPayload = schedRes.value.data.data?.interviews || schedRes.value.data.data || [];
        setScheduledInterviews(Array.isArray(schedPayload) ? schedPayload : []);
      }

      if (actRes.status === 'fulfilled' && actRes.value.data?.success) {
        const actPayload = actRes.value.data.data?.activities || actRes.value.data.data || [];
        setRecentActivity(Array.isArray(actPayload) ? actPayload : []);
      }
    } catch (err) {
      console.error('Failed to load recruiter workspace data:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated && (user?.id || user?.email)) {
      loadRecruiterData();
    }
  }, [isAuthenticated, user]);

  const handleStatusChange = (newStatus) => {
    setAvailability(newStatus);
    if (recruiterProfile) {
      setRecruiterProfile({ ...recruiterProfile, availability_status: newStatus });
    }
  };

  const handleOfferHandled = () => {
    // Refresh stats and scheduled interviews
    loadRecruiterData(true);
  };

  const headerActions = (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => loadRecruiterData(true)}
        disabled={loading || refreshing}
        className="p-2 rounded-xl border border-surface-200 dark:border-surface-700 text-surface-600 dark:text-surface-300 hover:bg-surface-100 transition-colors shadow-2xs"
        title="Refresh Workspace"
      >
        <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-[#2563EB]' : ''}`} />
      </button>

      <Link
        to="/live-interview"
        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 text-[#172033] dark:text-white hover:bg-surface-50 transition-colors shadow-2xs"
      >
        <Video className="w-3.5 h-3.5 text-[#2563EB]" />
        <span>Live Interview Room</span>
      </Link>

      <Link
        to="/recruiter/candidates"
        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-xs transition-colors"
      >
        <Search className="w-3.5 h-3.5" />
        <span>Discover Candidates</span>
      </Link>
    </div>
  );

  return (
    <div className="space-y-6 pb-12 font-sans animate-fade-in">
      {/* Page Header (No Horizontal Navbar) */}
      <PageHeader
        title="Recruiter Operations"
        subtitle="Manage live mock interviews, candidate matching queue, and evaluation scorecards."
        actions={headerActions}
      />

      {/* Top Split: Welcome Banner + Availability Control */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8">
          <RecruiterWelcomeBanner
            user={user}
            recruiterProfile={recruiterProfile}
          />
        </div>
        <div className="lg:col-span-4">
          <RecruiterAvailabilityControl
            availability={availability}
            isVerified={isVerified}
            onStatusChange={handleStatusChange}
          />
        </div>
      </div>

      {/* 4 Real-time Recruitment Metrics */}
      <RecruitmentStatsGrid
        stats={stats}
        loading={loading}
      />

      {/* Middle Grid: Today's Agenda + Incoming Match Requests Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7">
          <TodayInterviewAgenda
            interviews={scheduledInterviews}
            loading={loading}
          />
        </div>
        <div className="lg:col-span-5">
          <IncomingRequestsQueue
            onOfferHandled={handleOfferHandled}
          />
        </div>
      </div>

      {/* Dedicated Candidate Discovery Callout */}
      <CandidateDiscoveryShortcut
        totalCandidates={stats.registeredCandidates ?? stats.pipelineCandidates ?? 0}
      />

      {/* Recent Submitted Evaluations Activity */}
      <RecentCandidateActivity
        activities={recentActivity}
        loading={loading}
      />
    </div>
  );
}

