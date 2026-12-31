import { useState, useEffect, useCallback } from 'react';
import { toast } from 'react-hot-toast';
import {
  Database,
  Cpu,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Zap,
} from 'lucide-react';
import { adminAPI } from '../api';
import PageHeader from '../components/layout/PageHeader';

/**
 * AdminSystemHealthPage Component
 * Real-time operational infrastructure monitoring.
 * Provides database connectivity checks, latency benchmarks,
 * memory consumption gauges, and uptime telemetry.
 */
export default function AdminSystemHealthPage() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [health, setHealth] = useState({
    overallStatus: 'healthy',
    uptimeSeconds: 0,
    uptimeFormatted: '0m',
    nodeVersion: '',
    platform: '',
    memory: { rssMb: 0, heapTotalMb: 0, heapUsedMb: 0, heapUsedPct: 0 },
    databases: {
      mysql: { status: 'healthy', latencyMs: 0 },
      mongodb: { status: 'healthy', latencyMs: 0 },
      supabase: { status: 'healthy', latencyMs: 0 },
    },
    timestamp: new Date().toISOString(),
  });

  const fetchHealth = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else if (!autoRefresh) setLoading(true);

    try {
      const res = await adminAPI.getSystemHealth();
      if (res.data?.success) {
        setHealth(res.data.data.health || {});
      }
    } catch (err) {
      console.error('Failed to load system health:', err);
      toast.error('Failed to refresh system diagnostics');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [autoRefresh]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchHealth();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchHealth]);

  // Auto-refresh interval
  useEffect(() => {
    if (!autoRefresh) return undefined;
    const interval = setInterval(() => {
      fetchHealth(true);
    }, 10000);
    return () => clearInterval(interval);
  }, [autoRefresh, fetchHealth]);

  const isAllHealthy =
    String(health.overallStatus || health.status || '').toLowerCase() === 'healthy' &&
    String(health.databases?.mysql?.status || '').toLowerCase() === 'healthy' &&
    String(health.databases?.mongodb?.status || '').toLowerCase() === 'healthy' &&
    String(health.databases?.supabase?.status || '').toLowerCase() === 'healthy';

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <PageHeader
        title="System Health & Infrastructure Diagnostics"
        subtitle="Live telemetry for database latencies, process memory, and platform runtimes."
        actions={
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 cursor-pointer select-none text-xs font-medium text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="rounded border-[var(--border-strong)] text-[var(--accent-primary)] focus:ring-[var(--accent-primary)]/30"
              />
              Auto-refresh (10s)
            </label>

            <button
              type="button"
              onClick={() => fetchHealth(true)}
              disabled={refreshing || loading}
              className="btn-secondary px-3 py-1.5 text-xs font-medium"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-[var(--accent-primary)]' : ''}`} />
              Refresh
            </button>
          </div>
        }
      />

      {/* Operational Status Banner */}
      <div
        className={`p-4 sm:p-5 rounded-lg border transition-colors ${
          isAllHealthy
            ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/50 text-emerald-900 dark:text-emerald-200'
            : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/50 text-amber-900 dark:text-amber-200'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                isAllHealthy
                  ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300'
              }`}
            >
              {isAllHealthy ? <CheckCircle2 className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold">
                  {isAllHealthy ? 'All Systems Fully Operational' : 'Degraded Infrastructure Detected'}
                </h3>
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              </div>
              <p className="text-xs opacity-80 mt-0.5">
                Last verified: {new Date(health.timestamp).toLocaleTimeString()} &bull; Uptime:{' '}
                <span className="font-semibold font-mono">{health.uptimeFormatted}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="px-3 py-1 rounded-full font-mono glass-surface border border-[var(--glass-border)] font-medium">
              Node {health.nodeVersion || 'v20.x'} ({health.platform || 'Server'})
            </span>
          </div>
        </div>
      </div>

      {/* Database Cluster Health Cards */}
      <div>
        <h3 className="text-sm font-semibold text-surface-900 dark:text-surface-100 mb-3 flex items-center gap-2">
          <Database className="w-4 h-4 text-primary-500" />
          Database & Cloud Storage Infrastructure
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* MySQL */}
          <div className="glass-card p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-surface-500">
                Relational Database
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-semibold flex items-center gap-1 ${
                  health.databases?.mysql?.status === 'healthy'
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                    : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400'
                }`}
              >
                {health.databases?.mysql?.status === 'healthy' ? 'Healthy' : 'Degraded'}
              </span>
            </div>
            <h4 className="text-base font-bold text-surface-900 dark:text-surface-100 flex items-center gap-2">
              MySQL Cluster
            </h4>
            <p className="text-xs text-surface-500 mt-1">Users, Profiles, Recruiter Applications, Interview Requests</p>
            <div className="mt-4 pt-3 border-t border-surface-100 dark:border-surface-800 flex items-center justify-between text-xs">
              <span className="text-surface-500 flex items-center gap-1">
                <Zap className="w-3.5 h-3.5 text-amber-500" />
                Query Latency
              </span>
              <span className="font-mono font-semibold text-surface-900 dark:text-surface-100">
                {health.databases?.mysql?.latencyMs ?? 0} ms
              </span>
            </div>
          </div>

          {/* MongoDB */}
          <div className="glass-card p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-surface-500">
                Document Store
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-semibold flex items-center gap-1 ${
                  health.databases?.mongodb?.status === 'healthy'
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                    : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400'
                }`}
              >
                {health.databases?.mongodb?.status === 'healthy' ? 'Healthy' : 'Degraded'}
              </span>
            </div>
            <h4 className="text-base font-bold text-surface-900 dark:text-surface-100 flex items-center gap-2">
              MongoDB Atlas
            </h4>
            <p className="text-xs text-surface-500 mt-1">Interview Transcripts, Evaluations, Feedback, Real-time Chat</p>
            <div className="mt-4 pt-3 border-t border-surface-100 dark:border-surface-800 flex items-center justify-between text-xs">
              <span className="text-surface-500 flex items-center gap-1">
                <Zap className="w-3.5 h-3.5 text-amber-500" />
                Ping Latency
              </span>
              <span className="font-mono font-semibold text-surface-900 dark:text-surface-100">
                {health.databases?.mongodb?.latencyMs ?? 0} ms
              </span>
            </div>
          </div>

          {/* Supabase */}
          <div className="glass-card p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-surface-500">
                Auth & Object Storage
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-semibold flex items-center gap-1 ${
                  health.databases?.supabase?.status === 'healthy'
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                    : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400'
                }`}
              >
                {health.databases?.supabase?.status === 'healthy' ? 'Healthy' : 'Degraded'}
              </span>
            </div>
            <h4 className="text-base font-bold text-surface-900 dark:text-surface-100 flex items-center gap-2">
              Supabase Cloud
            </h4>
            <p className="text-xs text-surface-500 mt-1">JWT Tokens, User Avatars, Resume Storage Buckets</p>
            <div className="mt-4 pt-3 border-t border-surface-100 dark:border-surface-800 flex items-center justify-between text-xs">
              <span className="text-surface-500 flex items-center gap-1">
                <Zap className="w-3.5 h-3.5 text-amber-500" />
                Gateway Latency
              </span>
              <span className="font-mono font-semibold text-surface-900 dark:text-surface-100">
                {health.databases?.supabase?.latencyMs ?? 0} ms
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Process Memory and Compute Resources */}
      <div className="glass-card p-5">
        <h3 className="text-sm font-semibold text-surface-900 dark:text-surface-100 mb-4 flex items-center gap-2">
          <Cpu className="w-4 h-4 text-primary-500" />
          Backend Node.js Runtime Resources
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Heap Memory */}
          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span className="font-medium text-surface-700 dark:text-surface-300">Heap Memory Utilization</span>
              <span className="font-mono font-semibold text-surface-900 dark:text-surface-100">
                {health.memory?.heapUsedMb} MB / {health.memory?.heapTotalMb} MB
              </span>
            </div>
            <div className="w-full bg-[var(--glass-hover)] rounded-full h-2.5 overflow-hidden">
              <div
                className={`h-2.5 rounded-full transition-all duration-500 ${
                  (health.memory?.heapUsedPct || 0) > 85 ? 'bg-rose-500' : 'bg-[var(--btn-primary-bg)]'
                }`}
                style={{ width: `${Math.min(100, health.memory?.heapUsedPct || 0)}%` }}
              />
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">
              V8 active JavaScript heap allocations ({health.memory?.heapUsedPct}% utilized)
            </p>
          </div>

          {/* Resident Set Size */}
          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span className="font-medium text-[var(--text-secondary)]">Resident Set Size (RSS)</span>
              <span className="font-mono font-semibold text-[var(--text-primary)]">
                {health.memory?.rssMb} MB
              </span>
            </div>
            <div className="w-full bg-[var(--glass-hover)] rounded-full h-2.5 overflow-hidden">
              <div
                className="bg-[var(--btn-primary-bg)] h-2.5 rounded-full"
                style={{ width: `${Math.min(100, Math.round((health.memory?.rssMb / 512) * 100))}%` }}
              />
            </div>
            <p className="text-[11px] text-surface-500">Total physical RAM consumed by the backend process</p>
          </div>

          {/* Process Uptime */}
          <div className="p-3 rounded-xl glass-surface-subtle border border-[var(--glass-border)] flex items-center justify-between">
            <div>
              <span className="text-[11px] uppercase tracking-wider text-surface-500 font-semibold block">
                Continuous Uptime
              </span>
              <span className="text-xl font-bold font-mono text-surface-900 dark:text-surface-100">
                {health.uptimeFormatted}
              </span>
            </div>
            <Clock className="w-7 h-7 text-primary-500 opacity-80" />
          </div>
        </div>
      </div>
    </div>
  );
}

