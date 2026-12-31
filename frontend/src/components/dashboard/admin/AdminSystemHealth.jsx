import { Link } from 'react-router-dom';
import { Server, Database, ArrowRight, ShieldCheck } from 'lucide-react';

/**
 * AdminSystemHealth Component
 * Displays authentic operational telemetry for Backend API, MySQL, MongoDB, and Supabase.
 */
export default function AdminSystemHealth({ health = {}, loading = false }) {
  const formatUptime = (seconds) => {
    if (typeof seconds !== 'number' || Number.isNaN(seconds)) return '—';
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    return `${hrs}h ${mins}m`;
  };

  const overallRaw = String(health.overallStatus || health.status || '').toLowerCase();
  const isHealthy = overallRaw === 'healthy';
  const isDegraded = overallRaw === 'degraded';

  const getDotClass = (svcStatus) => {
    const s = String(svcStatus || '').toLowerCase();
    if (s === 'healthy') return 'bg-emerald-500';
    if (s === 'degraded') return 'bg-amber-500';
    if (s === 'unhealthy' || s === 'error') return 'bg-red-500';
    return 'bg-[var(--text-muted)]';
  };

  const formatSvcStatus = (svcStatus, fallback) => {
    if (loading) return 'Checking...';
    const s = String(svcStatus || '').toLowerCase();
    if (s === 'healthy') return 'Healthy';
    if (s === 'degraded') return 'Degraded';
    if (s === 'unhealthy') return 'Offline';
    return fallback;
  };

  const mysql = health.databases?.mysql;
  const mongodb = health.databases?.mongodb;
  const supabaseSvc = health.databases?.supabase;

  return (
    <div className="erp-card p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="erp-section-title">
              System Infrastructure Health
            </h2>
            {!loading && overallRaw && (
              <span
                className={
                  isHealthy
                    ? 'badge-success'
                    : isDegraded
                    ? 'badge-warning'
                    : 'badge-danger'
                }
              >
                {isHealthy ? 'Healthy' : isDegraded ? 'Degraded' : 'Unhealthy'}
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Hybrid database topology status and backend process telemetry
          </p>
        </div>

        <Link
          to="/admin/health"
          className="text-xs font-medium text-[var(--accent-primary)] hover:underline flex items-center gap-1 shrink-0"
        >
          <span>Diagnostics</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        {/* Backend API */}
        <div className="p-3 rounded-lg erp-surface-subtle space-y-1">
          <div className="flex items-center justify-between text-[var(--text-muted)]">
            <span className="font-medium text-xs">API Server</span>
            <Server className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
          </div>
          <p className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full inline-block ${loading ? 'bg-[var(--text-muted)]' : (overallRaw ? 'bg-emerald-500' : 'bg-[var(--text-muted)]')}`} />
            {loading ? 'Checking...' : overallRaw ? 'Running' : 'Unavailable'}
          </p>
          <p className="text-[11px] text-[var(--text-muted)]">
            Uptime: {health.uptimeFormatted || formatUptime(health.uptimeSeconds)}
          </p>
        </div>

        {/* MySQL */}
        <div className="p-3 rounded-lg erp-surface-subtle space-y-1">
          <div className="flex items-center justify-between text-[var(--text-muted)]">
            <span className="font-medium text-xs">MySQL</span>
            <Database className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
          </div>
          <p className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full inline-block ${getDotClass(mysql?.status)}`} />
            {formatSvcStatus(mysql?.status, 'Unknown')}
          </p>
          <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
            Latency: {typeof mysql?.latencyMs === 'number' ? `${mysql.latencyMs}ms` : '—'}
          </p>
        </div>

        {/* MongoDB */}
        <div className="p-3 rounded-lg erp-surface-subtle space-y-1">
          <div className="flex items-center justify-between text-[var(--text-muted)]">
            <span className="font-medium text-xs">MongoDB</span>
            <Database className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
          </div>
          <p className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full inline-block ${getDotClass(mongodb?.status)}`} />
            {formatSvcStatus(mongodb?.status, 'Unknown')}
          </p>
          <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
            Latency: {typeof mongodb?.latencyMs === 'number' ? `${mongodb.latencyMs}ms` : '—'}
          </p>
        </div>

        {/* Supabase */}
        <div className="p-3 rounded-lg erp-surface-subtle space-y-1">
          <div className="flex items-center justify-between text-[var(--text-muted)]">
            <span className="font-medium text-xs">Supabase Auth</span>
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
          </div>
          <p className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full inline-block ${getDotClass(supabaseSvc?.status)}`} />
            {formatSvcStatus(supabaseSvc?.status, 'Unknown')}
          </p>
          <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
            Latency: {typeof supabaseSvc?.latencyMs === 'number' ? `${supabaseSvc.latencyMs}ms` : '—'}
          </p>
        </div>
      </div>
    </div>
  );
}
