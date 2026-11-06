import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { adminAPI } from '../../../api';
import PageHeader from '../../layout/PageHeader';
import AdminPlatformOverview from './AdminPlatformOverview';
import AdminRecruiterQueue from './AdminRecruiterQueue';
import AdminInterviewMonitoring from './AdminInterviewMonitoring';
import AdminPlatformAnalytics from './AdminPlatformAnalytics';
import AdminRecentAuditActivity from './AdminRecentAuditActivity';
import AdminSystemHealth from './AdminSystemHealth';
import AdminShortcutsGrid from './AdminShortcutsGrid';
import { RefreshCw, Users, ShieldCheck, Settings } from 'lucide-react';

/**
 * AdminDashboard Orchestrator Component
 * Refactored, modular platform governance workspace for administrators.
 * Backed exclusively by genuine platform metrics and audit logging.
 */
export default function AdminDashboard() {
  const { user, isAuthenticated } = useAuth();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [stats, setStats] = useState({
    users: { total: 0 },
    candidates: { total: 0 },
    recruiters: { total: 0, verified: 0, pending: 0, online: 0 },
    interviews: { total: 0, completed: 0, inProgress: 0, scheduled: 0, cancelled: 0 },
    storage: { totalFilesUploaded: 0 },
  });
  const [pendingRecruiters, setPendingRecruiters] = useState([]);
  const [recentInterviews, setRecentInterviews] = useState([]);
  const [analytics, setAnalytics] = useState({});
  const [auditLogs, setAuditLogs] = useState([]);
  const [systemHealth, setSystemHealth] = useState({});

  const loadAdminWorkspace = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);

    try {
      const [statsRes, recRes, intRes, analRes, auditRes, healthRes] = await Promise.allSettled([
        adminAPI.getStats(),
        adminAPI.listRecruiters({ status: 'pending', limit: 5 }),
        adminAPI.listInterviews({ limit: 4 }),
        adminAPI.getAnalytics(),
        adminAPI.getSecurityAuditLogs({ limit: 5 }),
        adminAPI.getSystemHealth(),
      ]);

      if (statsRes.status === 'fulfilled' && statsRes.value.data?.success) {
        setStats(statsRes.value.data.data?.stats || statsRes.value.data.data || {});
      }

      if (recRes.status === 'fulfilled' && recRes.value.data?.success) {
        const recPayload = recRes.value.data.data?.recruiters || recRes.value.data.data || [];
        setPendingRecruiters(Array.isArray(recPayload) ? recPayload : []);
      }

      if (intRes.status === 'fulfilled' && intRes.value.data?.success) {
        const intPayload = intRes.value.data.data?.interviews || intRes.value.data.data || [];
        setRecentInterviews(Array.isArray(intPayload) ? intPayload : []);
      }

      if (analRes.status === 'fulfilled' && analRes.value.data?.success) {
        setAnalytics(analRes.value.data.data?.analytics || analRes.value.data.data || {});
      }

      if (auditRes.status === 'fulfilled' && auditRes.value.data?.success) {
        const auditPayload = auditRes.value.data.data?.logs || auditRes.value.data.data || [];
        setAuditLogs(Array.isArray(auditPayload) ? auditPayload : []);
      }

      if (healthRes.status === 'fulfilled' && healthRes.value.data?.success) {
        setSystemHealth(healthRes.value.data.data?.health || healthRes.value.data.data || {});
      }
    } catch (err) {
      console.error('Failed to load admin workspace:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated && (user?.id || user?.email)) {
      loadAdminWorkspace();
    }
  }, [isAuthenticated, user]);

  const headerActions = (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => loadAdminWorkspace(true)}
        disabled={loading || refreshing}
        className="p-2 rounded-xl border border-surface-200 dark:border-surface-700 text-[#64748B] hover:text-[#172033] dark:hover:text-white hover:bg-surface-50 transition-colors shadow-2xs"
        title="Refresh Platform Telemetry"
      >
        <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-[#2563EB]' : ''}`} />
      </button>

      <Link
        to="/admin/users"
        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 text-[#172033] dark:text-white hover:bg-surface-50 transition-colors shadow-2xs"
      >
        <Users className="w-3.5 h-3.5 text-[#2563EB]" />
        <span>User Directory</span>
      </Link>

      <Link
        to="/admin/recruiters"
        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-xs transition-colors"
      >
        <ShieldCheck className="w-3.5 h-3.5" />
        <span>Verification Queue</span>
      </Link>
    </div>
  );

  return (
    <div className="space-y-6 pb-12 font-sans animate-fade-in">
      {/* Page Header (No Horizontal Navbar) */}
      <PageHeader
        title="Platform Governance & Control Center"
        subtitle="Operational telemetry, recruiter verification reviews, mock session monitoring, and audit log oversight."
        actions={headerActions}
      />

      {/* 1. Platform Overview 7 KPI Cards */}
      <AdminPlatformOverview
        stats={stats}
        loading={loading}
      />

      {/* 2. Middle Row: Recruiter Verification Queue + System Health */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7">
          <AdminRecruiterQueue
            recruiters={pendingRecruiters}
            loading={loading}
            onDecisionSubmitted={() => loadAdminWorkspace(true)}
          />
        </div>
        <div className="lg:col-span-5">
          <AdminSystemHealth
            health={systemHealth}
            loading={loading}
          />
        </div>
      </div>

      {/* 3. Middle Row: Interview Operations Monitoring + Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7">
          <AdminInterviewMonitoring
            stats={stats}
            interviews={recentInterviews}
            loading={loading}
          />
        </div>
        <div className="lg:col-span-5">
          <AdminPlatformAnalytics
            analytics={analytics}
            loading={loading}
          />
        </div>
      </div>

      {/* 4. Recent Immutable Administrative Audit Activity */}
      <AdminRecentAuditActivity
        logs={auditLogs}
        loading={loading}
      />

      {/* 5. 1-Click Administrative Shortcuts Grid */}
      <AdminShortcutsGrid />
    </div>
  );
}

