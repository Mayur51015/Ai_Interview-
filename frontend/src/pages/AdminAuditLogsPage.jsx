import { useState, useEffect } from 'react';
import { toast } from 'react-hot-toast';
import {
  Shield,
  Search,
  Filter,
  RefreshCw,
  Download,
  Eye,
  Calendar,
  User,
  Clock,
  ChevronLeft,
  ChevronRight,
  Code2,
  X,
  AlertTriangle,
  CheckCircle2,
  Lock,
} from 'lucide-react';
import { adminAPI } from '../api';
import PageHeader from '../components/layout/PageHeader';

/**
 * AdminAuditLogsPage Component
 * Full-featured administrative security and audit log viewer.
 * Provides compliance tracking, immutable audit trail inspection,
 * and JSON payload analysis.
 */
export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [totalLogs, setTotalLogs] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(20);

  // JSON Detail Inspection Modal
  const [selectedLog, setSelectedLog] = useState(null);

  const fetchAuditLogs = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);

    try {
      const params = {
        page: currentPage,
        limit: rowsPerPage,
      };
      if (actionFilter) params.action = actionFilter;
      if (searchTerm.trim()) params.search = searchTerm.trim();

      const res = await adminAPI.getAuditLogs(params);
      if (res.data?.success) {
        setLogs(res.data.data.logs || []);
        setTotalLogs(res.data.data.total || 0);
      }
    } catch (err) {
      console.error('Failed to load audit logs:', err);
      toast.error('Failed to load audit trail');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchAuditLogs();
  }, [currentPage, rowsPerPage, actionFilter]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setCurrentPage(1);
    fetchAuditLogs();
  };

  const handleExportCSV = () => {
    if (logs.length === 0) {
      toast.error('No logs available to export');
      return;
    }
    const headers = ['Timestamp', 'Actor Name', 'Actor Email', 'Action', 'Resource Type', 'Resource ID', 'IP Address', 'Details'];
    const rows = logs.map((l) => [
      new Date(l.createdAt).toISOString(),
      `"${l.actor?.name || ''}"`,
      `"${l.actor?.email || ''}"`,
      `"${l.action || ''}"`,
      `"${l.resourceType || ''}"`,
      `"${l.resourceId || ''}"`,
      `"${l.ipAddress || ''}"`,
      `"${JSON.stringify(l.details).replace(/"/g, '""')}"`,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', encodeURI(csvContent));
    downloadAnchor.setAttribute('download', `mavi_audit_logs_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    toast.success('Audit log CSV exported');
  };

  const totalPages = Math.ceil(totalLogs / rowsPerPage) || 1;

  const getActionBadge = (action) => {
    const a = String(action || '').toUpperCase();
    if (a.includes('DELETE') || a.includes('DESTROY') || a.includes('PURGE')) {
      return (
        <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400 border border-rose-200 dark:border-rose-800">
          {action}
        </span>
      );
    }
    if (a.includes('VERIF') || a.includes('APPROV') || a.includes('GRANT')) {
      return (
        <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
          {action}
        </span>
      );
    }
    if (a.includes('SUSPEND') || a.includes('REJECT') || a.includes('REVOKE')) {
      return (
        <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
          {action}
        </span>
      );
    }
    if (a.includes('STATUS') || a.includes('UPDATE') || a.includes('ROLE')) {
      return (
        <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
          {action}
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-surface-100 text-surface-700 dark:bg-surface-800 dark:text-surface-300 border border-surface-200 dark:border-surface-700">
        {action}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <PageHeader
        title="Security & Governance Audit Logs"
        subtitle="Immutable chronological ledger of administrative operations, identity modifications, and platform events."
        breadcrumbs={[
          { label: 'Admin', path: '/admin/dashboard' },
          { label: 'Audit Logs' },
        ]}
        actions={
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => fetchAuditLogs(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-surface-200 dark:border-surface-700 text-xs font-medium text-surface-700 dark:text-surface-300 hover:bg-surface-100 dark:hover:bg-surface-800 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-primary-500' : ''}`} />
              Refresh
            </button>
            <button
              onClick={handleExportCSV}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-100 dark:bg-surface-800 hover:bg-surface-200 dark:hover:bg-surface-700 text-surface-800 dark:text-surface-200 text-xs font-medium border border-surface-200 dark:border-surface-700 transition shadow-xs"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        }
      />

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-surface-900 rounded-xl border border-surface-200 dark:border-surface-800 p-4 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          {/* Action Filter Selector */}
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-surface-400" />
            <select
              value={actionFilter}
              onChange={(e) => {
                setActionFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="px-3 py-1.5 text-xs rounded-lg border border-surface-200 dark:border-surface-700 bg-surface-50 dark:bg-surface-800 text-surface-900 dark:text-surface-100 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
            >
              <option value="">All Administrative Actions</option>
              <option value="USER_STATUS_CHANGE">User Status Updates</option>
              <option value="RECRUITER_VERIFIED">Recruiter Verification Approvals</option>
              <option value="RECRUITER_REJECTED">Recruiter Rejections</option>
              <option value="USER_DELETED_PERMANENTLY">Permanent User Deletions</option>
              <option value="INTERVIEW_STATUS_UPDATED">Interview Status Transitions</option>
              <option value="PLATFORM_LOGIN">Authentication Events</option>
            </select>
          </div>

          {/* Search Input */}
          <form onSubmit={handleSearchSubmit} className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-surface-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search actor email, action, resource, or IP address..."
              className="w-full pl-9 pr-4 py-1.5 text-xs rounded-lg border border-surface-200 dark:border-surface-700 bg-surface-50 dark:bg-surface-800/60 text-surface-900 dark:text-surface-100 placeholder-surface-400 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition"
            />
          </form>
        </div>
      </div>

      {/* Audit Logs Table */}
      <div className="bg-white dark:bg-surface-900 rounded-xl border border-surface-200 dark:border-surface-800 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center">
            <RefreshCw className="w-8 h-8 text-primary-500 animate-spin mx-auto mb-3" />
            <p className="text-sm font-medium text-surface-600 dark:text-surface-400">Loading audit ledger...</p>
          </div>
        ) : logs.length === 0 ? (
          <div className="p-12 text-center">
            <Shield className="w-10 h-10 text-surface-400 mx-auto mb-3 opacity-60" />
            <h4 className="text-sm font-semibold text-surface-900 dark:text-surface-100">No Audit Events Found</h4>
            <p className="text-xs text-surface-500 dark:text-surface-400 mt-1 max-w-sm mx-auto">
              No audit logs matched the chosen search parameters or filter.
            </p>
            {(actionFilter || searchTerm) && (
              <button
                onClick={() => {
                  setActionFilter('');
                  setSearchTerm('');
                  setCurrentPage(1);
                }}
                className="mt-4 px-3 py-1.5 text-xs font-medium text-primary-600 dark:text-primary-400 hover:underline"
              >
                Reset search & filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-surface-200 dark:border-surface-800 bg-surface-50/75 dark:bg-surface-800/50 text-surface-500 dark:text-surface-400 font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">Timestamp (UTC)</th>
                  <th className="py-3 px-4">Actor</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Target Resource</th>
                  <th className="py-3 px-4">IP Address</th>
                  <th className="py-3 px-4 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-200 dark:divide-surface-800 font-sans">
                {logs.map((log) => (
                  <tr
                    key={log.id}
                    className="hover:bg-surface-50/75 dark:hover:bg-surface-800/30 transition group"
                  >
                    {/* Timestamp */}
                    <td className="py-3.5 px-4 whitespace-nowrap text-surface-600 dark:text-surface-400 font-mono text-[11px]">
                      {new Date(log.createdAt).toLocaleString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </td>

                    {/* Actor */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-full bg-surface-100 dark:bg-surface-800 text-surface-700 dark:text-surface-300 font-bold flex items-center justify-center text-[10px]">
                          {log.actor?.name?.[0]?.toUpperCase() || 'A'}
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-surface-900 dark:text-surface-100 truncate">
                            {log.actor?.name || 'Admin'}
                          </p>
                          <p className="text-[11px] text-surface-500 truncate">
                            {log.actor?.email}
                          </p>
                        </div>
                      </div>
                    </td>

                    {/* Action */}
                    <td className="py-3.5 px-4">
                      {getActionBadge(log.action)}
                    </td>

                    {/* Target Resource */}
                    <td className="py-3.5 px-4 font-mono text-[11px]">
                      <span className="text-surface-500 font-sans uppercase font-medium">{log.resourceType || 'ENTITY'}:</span>{' '}
                      <span className="text-surface-800 dark:text-surface-200 font-semibold">{log.resourceId || 'N/A'}</span>
                    </td>

                    {/* IP */}
                    <td className="py-3.5 px-4 font-mono text-[11px] text-surface-500">
                      {log.ipAddress || '127.0.0.1'}
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => setSelectedLog(log)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-surface-200 dark:border-surface-700 text-surface-600 dark:text-surface-300 hover:bg-surface-100 dark:hover:bg-surface-800 transition text-[11px] font-medium"
                      >
                        <Code2 className="w-3.5 h-3.5" />
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        <div className="p-4 border-t border-surface-200 dark:border-surface-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-surface-500">
          <div>
            Showing <span className="font-medium text-surface-900 dark:text-surface-100">{logs.length}</span> of{' '}
            <span className="font-medium text-surface-900 dark:text-surface-100">{totalLogs}</span> entries
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1 || loading}
              className="px-2.5 py-1 rounded border border-surface-200 dark:border-surface-700 text-surface-700 dark:text-surface-300 disabled:opacity-40 hover:bg-surface-100 dark:hover:bg-surface-800 transition"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 font-medium">
              Page {currentPage} of {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages || loading}
              className="px-2.5 py-1 rounded border border-surface-200 dark:border-surface-700 text-surface-700 dark:text-surface-300 disabled:opacity-40 hover:bg-surface-100 dark:hover:bg-surface-800 transition"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Audit Log JSON Inspection Modal */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-surface-900 rounded-2xl border border-surface-200 dark:border-surface-800 max-w-xl w-full shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[85vh]">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-surface-200 dark:border-surface-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-primary-50 dark:bg-primary-950/40 text-primary-600 dark:text-primary-400 flex items-center justify-center">
                  <Shield className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-surface-900 dark:text-surface-100">Audit Log Event Payload</h3>
                  <p className="text-[11px] text-surface-500 font-mono">Event ID: {selectedLog.id}</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedLog(null)}
                className="p-1 rounded-lg text-surface-400 hover:text-surface-600 dark:hover:text-surface-200 hover:bg-surface-100 dark:hover:bg-surface-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4 text-xs overflow-y-auto">
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-surface-50 dark:bg-surface-800/40 p-3 rounded-xl border border-surface-200/60 dark:border-surface-700/60">
                  <div className="text-[11px] text-surface-500 font-medium mb-1">Actor Identity</div>
                  <div className="font-semibold text-surface-900 dark:text-surface-100">{selectedLog.actor?.name}</div>
                  <div className="text-[11px] text-surface-500">{selectedLog.actor?.email}</div>
                </div>
                <div className="bg-surface-50 dark:bg-surface-800/40 p-3 rounded-xl border border-surface-200/60 dark:border-surface-700/60">
                  <div className="text-[11px] text-surface-500 font-medium mb-1">Action & Resource</div>
                  <div className="mt-0.5">{getActionBadge(selectedLog.action)}</div>
                  <div className="text-[11px] text-surface-500 mt-1 font-mono">{selectedLog.resourceType} : {selectedLog.resourceId}</div>
                </div>
              </div>

              {/* JSON Payload Viewer */}
              <div>
                <div className="text-[11px] font-semibold text-surface-700 dark:text-surface-300 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                  <Code2 className="w-3.5 h-3.5 text-primary-500" />
                  Full Payload & Metadata
                </div>
                <pre className="p-4 rounded-xl bg-surface-900 text-surface-100 font-mono text-[11px] overflow-x-auto leading-relaxed border border-surface-800 select-all">
                  {JSON.stringify(
                    {
                      id: selectedLog.id,
                      actor: selectedLog.actor,
                      action: selectedLog.action,
                      resourceType: selectedLog.resourceType,
                      resourceId: selectedLog.resourceId,
                      ipAddress: selectedLog.ipAddress,
                      timestamp: selectedLog.createdAt,
                      details: selectedLog.details,
                    },
                    null,
                    2
                  )}
                </pre>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3.5 bg-surface-50 dark:bg-surface-800/60 border-t border-surface-200 dark:border-surface-800 flex justify-end shrink-0">
              <button
                onClick={() => setSelectedLog(null)}
                className="px-4 py-1.5 rounded-lg bg-surface-200 dark:bg-surface-700 hover:bg-surface-300 dark:hover:bg-surface-600 text-surface-800 dark:text-surface-200 text-xs font-medium transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

