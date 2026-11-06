import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import {
  BarChart3,
  TrendingUp,
  Users,
  Video,
  ShieldCheck,
  CheckCircle2,
  Clock,
  RefreshCw,
  Download,
  Calendar,
  Layers,
  ArrowUpRight,
  PieChart,
} from 'lucide-react';
import { adminAPI } from '../api';
import PageHeader from '../components/layout/PageHeader';

/**
 * AdminAnalyticsPage Component
 * Full-spectrum platform analytics dashboard.
 * Visualizes user registration velocity, interview throughput,
 * recruiter verification rates, and candidate domain interest.
 */
export default function AdminAnalyticsPage() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [analytics, setAnalytics] = useState({
    userTrends: [],
    interviewBreakdown: {},
    roleDistribution: [],
    recruiterVerification: {},
    completionRate: 0,
    totalInterviews: 0,
    completedInterviews: 0,
  });

  const fetchAnalytics = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);

    try {
      const res = await adminAPI.getAnalytics();
      if (res.data?.success) {
        setAnalytics(res.data.data.analytics || {});
      }
    } catch (err) {
      console.error('Failed to load platform analytics:', err);
      toast.error('Failed to load platform analytics');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchAnalytics();
  }, []);

  const handleExportJSON = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(analytics, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `mavi_platform_analytics_${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    toast.success('Analytics report downloaded');
  };

  // Compute maximum monthly count for relative bar heights
  const maxUserCount = Math.max(...(analytics.userTrends?.map((t) => t.count) || [1]), 1);

  // Compute totals
  const totalVerifiedRecruiters = analytics.recruiterVerification?.verified || 0;
  const totalPendingRecruiters = analytics.recruiterVerification?.pending || 0;
  const totalRecruiters = totalVerifiedRecruiters + totalPendingRecruiters + (analytics.recruiterVerification?.rejected || 0);
  const verificationRate = totalRecruiters > 0 ? Math.round((totalVerifiedRecruiters / totalRecruiters) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <PageHeader
        title="Platform Analytics & Intelligence"
        subtitle="Aggregated platform velocity, interview completion telemetry, and user growth distribution."
        breadcrumbs={[
          { label: 'Admin', path: '/admin/dashboard' },
          { label: 'Platform Analytics' },
        ]}
        actions={
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => fetchAnalytics(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-surface-200 dark:border-surface-700 text-xs font-medium text-surface-700 dark:text-surface-300 hover:bg-surface-100 dark:hover:bg-surface-800 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-primary-500' : ''}`} />
              Refresh
            </button>
            <button
              onClick={handleExportJSON}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-100 dark:bg-surface-800 hover:bg-surface-200 dark:hover:bg-surface-700 text-surface-800 dark:text-surface-200 text-xs font-medium border border-surface-200 dark:border-surface-700 transition shadow-xs"
            >
              <Download className="w-3.5 h-3.5" />
              Export Report
            </button>
          </div>
        }
      />

      {/* KPI Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Interviews */}
        <div className="bg-white dark:bg-surface-900 rounded-xl border border-surface-200 dark:border-surface-800 p-4 shadow-xs">
          <div className="flex items-center justify-between text-surface-500 dark:text-surface-400 mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Total Mock Sessions</span>
            <div className="p-1.5 rounded-lg bg-primary-50 dark:bg-primary-950/40 text-primary-600 dark:text-primary-400">
              <Video className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-surface-900 dark:text-surface-100">
            {loading ? '...' : analytics.totalInterviews}
          </div>
          <p className="text-[11px] text-surface-500 mt-1 flex items-center gap-1">
            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
              {analytics.completedInterviews} completed
            </span>{' '}
            evaluations
          </p>
        </div>

        {/* Completion Rate */}
        <div className="bg-white dark:bg-surface-900 rounded-xl border border-surface-200 dark:border-surface-800 p-4 shadow-xs">
          <div className="flex items-center justify-between text-surface-500 dark:text-surface-400 mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Interview Completion Rate</span>
            <div className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {loading ? '...' : `${analytics.completionRate}%`}
          </div>
          {/* Progress Bar */}
          <div className="w-full bg-surface-100 dark:bg-surface-800 rounded-full h-1.5 mt-2 overflow-hidden">
            <div
              className="bg-emerald-500 h-1.5 rounded-full transition-all duration-500"
              style={{ width: `${analytics.completionRate || 0}%` }}
            />
          </div>
        </div>

        {/* Recruiter Verification Rate */}
        <div className="bg-white dark:bg-surface-900 rounded-xl border border-surface-200 dark:border-surface-800 p-4 shadow-xs">
          <div className="flex items-center justify-between text-surface-500 dark:text-surface-400 mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Recruiter Approval Rate</span>
            <div className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">
            {loading ? '...' : `${verificationRate}%`}
          </div>
          <p className="text-[11px] text-surface-500 mt-1">
            {totalVerifiedRecruiters} verified / {totalRecruiters} registered recruiters
          </p>
        </div>

        {/* Pending Recruiter Approvals */}
        <div className="bg-white dark:bg-surface-900 rounded-xl border border-surface-200 dark:border-surface-800 p-4 shadow-xs">
          <div className="flex items-center justify-between text-surface-500 dark:text-surface-400 mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Pending Review Queue</span>
            <div className="p-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-amber-600 dark:text-amber-400">
            {loading ? '...' : totalPendingRecruiters}
          </div>
          <p className="text-[11px] text-surface-500 mt-1">
            <Link to="/admin/recruiters" className="text-primary-600 dark:text-primary-400 hover:underline">
              Review verification queue &rarr;
            </Link>
          </p>
        </div>
      </div>

      {/* Main Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* User Registration Velocity Chart */}
        <div className="bg-white dark:bg-surface-900 rounded-xl border border-surface-200 dark:border-surface-800 p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-semibold text-surface-900 dark:text-surface-100 flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-primary-500" />
                  Monthly User Registration Trend
                </h3>
                <p className="text-xs text-surface-500 mt-0.5">Historical user onboarding velocity across all roles</p>
              </div>
            </div>

            {loading ? (
              <div className="h-48 flex items-center justify-center">
                <RefreshCw className="w-6 h-6 text-primary-500 animate-spin" />
              </div>
            ) : analytics.userTrends?.length === 0 ? (
              <div className="h-48 flex items-center justify-center text-xs text-surface-400">
                No monthly trend data recorded yet.
              </div>
            ) : (
              <div className="space-y-3 pt-2">
                <div className="h-44 flex items-end gap-3 pt-6 pb-2 px-2 border-b border-surface-200 dark:border-surface-800">
                  {analytics.userTrends.map((t, idx) => {
                    const heightPercent = Math.max(12, Math.round((t.count / maxUserCount) * 100));
                    const trendKey = t.month || t.date || `user-trend-${idx}`;
                    return (
                      <div key={trendKey} className="flex-1 flex flex-col items-center gap-1.5 group relative">
                        {/* Tooltip */}
                        <div className="absolute -top-7 opacity-0 group-hover:opacity-100 transition duration-150 pointer-events-none bg-surface-900 text-white text-[10px] font-semibold px-2 py-0.5 rounded shadow">
                          {t.count} users
                        </div>
                        {/* Bar */}
                        <div
                          className="w-full max-w-[36px] bg-primary-500/80 hover:bg-primary-500 dark:bg-primary-600 dark:hover:bg-primary-500 rounded-t-md transition-all duration-300"
                          style={{ height: `${heightPercent}%` }}
                        />
                        {/* Month Label */}
                        <span className="text-[10px] font-mono text-surface-500 truncate max-w-full">
                          {t.label?.slice(5) || t.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between text-[11px] text-surface-400 px-1">
                  <span>Last 12 Months</span>
                  <span className="font-medium text-surface-700 dark:text-surface-300">
                    Peak: {maxUserCount} users/mo
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Interview Lifecycle Distribution */}
        <div className="bg-white dark:bg-surface-900 rounded-xl border border-surface-200 dark:border-surface-800 p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-semibold text-surface-900 dark:text-surface-100 flex items-center gap-2">
                  <PieChart className="w-4 h-4 text-secondary-500" />
                  Interview Session Lifecycle
                </h3>
                <p className="text-xs text-surface-500 mt-0.5">Status breakdown across all requested mock sessions</p>
              </div>
              <Link
                to="/admin/interviews"
                className="text-xs font-medium text-primary-600 dark:text-primary-400 hover:underline flex items-center gap-1"
              >
                View sessions &rarr;
              </Link>
            </div>

            {loading ? (
              <div className="h-48 flex items-center justify-center">
                <RefreshCw className="w-6 h-6 text-primary-500 animate-spin" />
              </div>
            ) : (
              <div className="space-y-3.5 pt-2">
                {[
                  {
                    label: 'Completed & Evaluated',
                    key: 'completed',
                    count: analytics.interviewBreakdown?.completed || 0,
                    color: 'bg-emerald-500',
                    textColor: 'text-emerald-700 dark:text-emerald-400',
                  },
                  {
                    label: 'Live / In Progress',
                    key: 'in_progress',
                    count: analytics.interviewBreakdown?.in_progress || 0,
                    color: 'bg-blue-500',
                    textColor: 'text-blue-700 dark:text-blue-400',
                  },
                  {
                    label: 'Scheduled / Accepted',
                    key: 'accepted',
                    count: (analytics.interviewBreakdown?.accepted || 0) + (analytics.interviewBreakdown?.scheduled || 0),
                    color: 'bg-amber-500',
                    textColor: 'text-amber-700 dark:text-amber-400',
                  },
                  {
                    label: 'Pending Candidate Match',
                    key: 'pending',
                    count: analytics.interviewBreakdown?.pending || 0,
                    color: 'bg-surface-400',
                    textColor: 'text-surface-600 dark:text-surface-400',
                  },
                  {
                    label: 'Cancelled / Rejected',
                    key: 'cancelled',
                    count: (analytics.interviewBreakdown?.cancelled || 0) + (analytics.interviewBreakdown?.rejected || 0),
                    color: 'bg-rose-500',
                    textColor: 'text-rose-700 dark:text-rose-400',
                  },
                ].map((item) => {
                  const pct =
                    analytics.totalInterviews > 0
                      ? Math.round((item.count / analytics.totalInterviews) * 100)
                      : 0;
                  return (
                    <div key={item.key} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-surface-700 dark:text-surface-300">{item.label}</span>
                        <span className="font-semibold text-surface-900 dark:text-surface-100">
                          {item.count} <span className="text-[11px] font-normal text-surface-400">({pct}%)</span>
                        </span>
                      </div>
                      <div className="w-full bg-surface-100 dark:bg-surface-800 rounded-full h-2 overflow-hidden">
                        <div
                          className={`${item.color} h-2 rounded-full transition-all duration-500`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Target Domain / Technical Role Distribution */}
      <div className="bg-white dark:bg-surface-900 rounded-xl border border-surface-200 dark:border-surface-800 p-5 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold text-surface-900 dark:text-surface-100 flex items-center gap-2">
              <Layers className="w-4 h-4 text-purple-500" />
              Candidate Domain & Technical Role Demand
            </h3>
            <p className="text-xs text-surface-500 mt-0.5">Most frequently selected target positions for mock interviews</p>
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center">
            <RefreshCw className="w-6 h-6 text-primary-500 animate-spin mx-auto mb-2" />
            <p className="text-xs text-surface-500">Loading domain metrics...</p>
          </div>
        ) : analytics.roleDistribution?.length === 0 ? (
          <p className="text-xs text-surface-400 italic p-4 text-center">No role specialization metrics recorded yet.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {analytics.roleDistribution.map((r, idx) => (
              <div
                key={r.role || `role-dist-${idx}`}
                className="p-3.5 rounded-xl border border-surface-200 dark:border-surface-800 bg-surface-50/60 dark:bg-surface-800/40 flex items-center justify-between"
              >
                <div className="min-w-0">
                  <p className="font-medium text-xs text-surface-900 dark:text-surface-100 truncate">
                    {r.role}
                  </p>
                  <p className="text-[11px] text-surface-500">Target Track</p>
                </div>
                <div className="px-2.5 py-1 rounded-lg bg-primary-100 dark:bg-primary-950/60 text-primary-700 dark:text-primary-300 font-bold text-xs">
                  {r.count}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

