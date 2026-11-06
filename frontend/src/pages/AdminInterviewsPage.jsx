import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import {
  Video,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  AlertCircle,
  XCircle,
  ExternalLink,
  RefreshCw,
  Eye,
  Calendar,
  User,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Shield,
  Radio,
  FileText,
  X
} from 'lucide-react';
import { adminAPI } from '../api';
import PageHeader from '../components/layout/PageHeader';

/**
 * AdminInterviewsPage Component
 * Operational control and telemetry for all platform mock interview sessions.
 * Allows tracking live rooms, scheduled calls, completed evaluations, and session details.
 */
export default function AdminInterviewsPage() {
  const [interviews, setInterviews] = useState([]);
  const [totalInterviews, setTotalInterviews] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(15);

  // Detail Modal State
  const [selectedSession, setSelectedSession] = useState(null);

  const fetchInterviews = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);

    try {
      const params = {
        page: currentPage,
        limit: rowsPerPage,
      };
      if (statusFilter !== 'ALL') params.status = statusFilter;
      if (searchTerm.trim()) params.search = searchTerm.trim();

      const res = await adminAPI.listInterviews(params);
      if (res.data?.success) {
        setInterviews(res.data.data.interviews || []);
        setTotalInterviews(res.data.data.total || 0);
      }
    } catch (err) {
      console.error('Failed to load interviews:', err);
      toast.error('Failed to load interview sessions');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchInterviews();
  }, [currentPage, rowsPerPage, statusFilter]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setCurrentPage(1);
    fetchInterviews();
  };

  const totalPages = Math.ceil(totalInterviews / rowsPerPage) || 1;

  // Status Styling Helper
  const getStatusBadge = (status) => {
    const s = String(status || '').toLowerCase();
    switch (s) {
      case 'in_progress':
      case 'live':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
            <Radio className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
            Live Now
          </span>
        );
      case 'accepted':
      case 'scheduled':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
            <Clock className="w-3 h-3 text-amber-500" />
            Scheduled
          </span>
        );
      case 'completed':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
            <CheckCircle2 className="w-3 h-3 text-blue-500" />
            Completed
          </span>
        );
      case 'rejected':
      case 'cancelled':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400 border border-rose-200 dark:border-rose-800">
            <XCircle className="w-3 h-3 text-rose-500" />
            Cancelled
          </span>
        );
      case 'pending':
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-surface-100 text-surface-700 dark:bg-surface-800 dark:text-surface-300 border border-surface-200 dark:border-surface-700">
            <AlertCircle className="w-3 h-3 text-surface-400" />
            Pending Match
          </span>
        );
    }
  };

  const getDifficultyBadge = (difficulty) => {
    const d = String(difficulty || 'Medium').toLowerCase();
    const colors = {
      easy: 'text-emerald-700 bg-emerald-50 dark:text-emerald-400 dark:bg-emerald-950/30',
      medium: 'text-amber-700 bg-amber-50 dark:text-amber-400 dark:bg-amber-950/30',
      hard: 'text-rose-700 bg-rose-50 dark:text-rose-400 dark:bg-rose-950/30',
    };
    return (
      <span className={`px-2 py-0.5 rounded text-[11px] font-medium uppercase tracking-wider ${colors[d] || colors.medium}`}>
        {difficulty || 'Medium'}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header with breadcrumbs and actions */}
      <PageHeader
        title="Interview Session Monitoring"
        subtitle="Live telemetry and governance across all candidate and recruiter mock interview sessions."
        breadcrumbs={[
          { label: 'Admin', path: '/admin/dashboard' },
          { label: 'Interview Monitoring' },
        ]}
        actions={
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => fetchInterviews(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-surface-200 dark:border-surface-700 text-xs font-medium text-surface-700 dark:text-surface-300 hover:bg-surface-100 dark:hover:bg-surface-800 transition"
              title="Refresh telemetry"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-primary-500' : ''}`} />
              Refresh
            </button>
            <Link
              to="/live-interview"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-xs font-medium shadow-sm transition"
            >
              <Video className="w-3.5 h-3.5" />
              Live Room Hub
            </Link>
          </div>
        }
      />

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-surface-900 rounded-xl border border-surface-200 dark:border-surface-800 p-4 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          {/* Status Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
            {[
              { id: 'ALL', label: 'All Sessions' },
              { id: 'in_progress', label: 'Live' },
              { id: 'accepted', label: 'Scheduled' },
              { id: 'completed', label: 'Completed' },
              { id: 'pending', label: 'Pending' },
              { id: 'cancelled', label: 'Cancelled' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  setStatusFilter(tab.id);
                  setCurrentPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition ${
                  statusFilter === tab.id
                    ? 'bg-primary-50 text-primary-700 dark:bg-primary-950/40 dark:text-primary-300 border border-primary-200 dark:border-primary-800'
                    : 'text-surface-600 dark:text-surface-400 hover:bg-surface-100 dark:hover:bg-surface-800 border border-transparent'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search Input */}
          <form onSubmit={handleSearchSubmit} className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-surface-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search candidate, recruiter, or role..."
              className="w-full pl-9 pr-4 py-1.5 text-xs rounded-lg border border-surface-200 dark:border-surface-700 bg-surface-50 dark:bg-surface-800/60 text-surface-900 dark:text-surface-100 placeholder-surface-400 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition"
            />
          </form>
        </div>
      </div>

      {/* Interviews Table */}
      <div className="bg-white dark:bg-surface-900 rounded-xl border border-surface-200 dark:border-surface-800 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center">
            <RefreshCw className="w-8 h-8 text-primary-500 animate-spin mx-auto mb-3" />
            <p className="text-sm font-medium text-surface-600 dark:text-surface-400">Loading interview sessions...</p>
          </div>
        ) : interviews.length === 0 ? (
          <div className="p-12 text-center">
            <Video className="w-10 h-10 text-surface-400 mx-auto mb-3 opacity-60" />
            <h4 className="text-sm font-semibold text-surface-900 dark:text-surface-100">No Interview Sessions Found</h4>
            <p className="text-xs text-surface-500 dark:text-surface-400 mt-1 max-w-sm mx-auto">
              No sessions matched the active filters or search criteria.
            </p>
            {(statusFilter !== 'ALL' || searchTerm) && (
              <button
                onClick={() => {
                  setStatusFilter('ALL');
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
                  <th className="py-3 px-4">Candidate</th>
                  <th className="py-3 px-4">Recruiter / Partner</th>
                  <th className="py-3 px-4">Target Role</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Session Date</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-200 dark:divide-surface-800">
                {interviews.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-surface-50/75 dark:hover:bg-surface-800/30 transition group"
                  >
                    {/* Candidate */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        {item.candidate?.avatar ? (
                          <img
                            src={item.candidate.avatar}
                            alt=""
                            className="w-8 h-8 rounded-full object-cover border border-surface-200 dark:border-surface-700"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-primary-100 dark:bg-primary-950/60 text-primary-700 dark:text-primary-300 font-bold flex items-center justify-center text-xs border border-primary-200 dark:border-primary-800">
                            {item.candidate?.name?.[0]?.toUpperCase() || 'C'}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-medium text-surface-900 dark:text-surface-100 truncate">
                            {item.candidate?.name || 'Candidate'}
                          </p>
                          <p className="text-[11px] text-surface-500 dark:text-surface-400 truncate">
                            {item.candidate?.email}
                          </p>
                        </div>
                      </div>
                    </td>

                    {/* Recruiter */}
                    <td className="py-3.5 px-4">
                      {item.recruiter ? (
                        <div className="min-w-0">
                          <p className="font-medium text-surface-800 dark:text-surface-200 truncate">
                            {item.recruiter.name}
                          </p>
                          <p className="text-[11px] text-surface-500 dark:text-surface-400 truncate">
                            {item.recruiter.company || item.recruiter.email}
                          </p>
                        </div>
                      ) : (
                        <span className="text-surface-400 italic">Automated / Unassigned</span>
                      )}
                    </td>

                    {/* Target Role & Difficulty */}
                    <td className="py-3.5 px-4">
                      <div className="flex flex-col gap-1 items-start">
                        <span className="font-medium text-surface-900 dark:text-surface-100">
                          {item.targetRole || 'Technical Assessment'}
                        </span>
                        {getDifficultyBadge(item.difficulty)}
                      </div>
                    </td>

                    {/* Status */}
                    <td className="py-3.5 px-4">
                      {getStatusBadge(item.status)}
                    </td>

                    {/* Date */}
                    <td className="py-3.5 px-4 text-surface-600 dark:text-surface-400 whitespace-nowrap">
                      {new Date(item.createdAt).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                      <span className="block text-[11px] text-surface-400">
                        {new Date(item.createdAt).toLocaleTimeString(undefined, {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setSelectedSession(item)}
                          className="p-1.5 rounded-lg border border-surface-200 dark:border-surface-700 text-surface-600 dark:text-surface-300 hover:bg-surface-100 dark:hover:bg-surface-800 transition"
                          title="View Session Dossier"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {item.status === 'in_progress' && (
                          <Link
                            to={`/live-interview?room=${item.roomId || item.id}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-medium shadow-sm transition"
                          >
                            <Video className="w-3 h-3" />
                            Join
                          </Link>
                        )}
                        {item.status === 'completed' && (
                          <Link
                            to={`/reports/${item.id}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface-100 dark:bg-surface-800 hover:bg-surface-200 dark:hover:bg-surface-700 text-surface-700 dark:text-surface-200 text-[11px] font-medium transition"
                          >
                            <FileText className="w-3 h-3" />
                            Report
                          </Link>
                        )}
                      </div>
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
            Showing <span className="font-medium text-surface-900 dark:text-surface-100">{interviews.length}</span> of{' '}
            <span className="font-medium text-surface-900 dark:text-surface-100">{totalInterviews}</span> sessions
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

      {/* Session Dossier Inspection Modal */}
      {selectedSession && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-surface-900 rounded-2xl border border-surface-200 dark:border-surface-800 max-w-lg w-full shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-surface-200 dark:border-surface-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-primary-50 dark:bg-primary-950/40 text-primary-600 dark:text-primary-400 flex items-center justify-center">
                  <Video className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-surface-900 dark:text-surface-100">Interview Session Dossier</h3>
                  <p className="text-[11px] text-surface-500 font-mono">ID: {selectedSession.id}</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedSession(null)}
                className="p-1 rounded-lg text-surface-400 hover:text-surface-600 dark:hover:text-surface-200 hover:bg-surface-100 dark:hover:bg-surface-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-surface-50 dark:bg-surface-800/40 p-3 rounded-xl border border-surface-200/60 dark:border-surface-700/60">
                  <div className="text-[11px] text-surface-500 font-medium mb-1">Target Role</div>
                  <div className="font-semibold text-surface-900 dark:text-surface-100">{selectedSession.targetRole || 'Not specified'}</div>
                </div>
                <div className="bg-surface-50 dark:bg-surface-800/40 p-3 rounded-xl border border-surface-200/60 dark:border-surface-700/60">
                  <div className="text-[11px] text-surface-500 font-medium mb-1">Difficulty & Status</div>
                  <div className="flex items-center gap-2 mt-0.5">
                    {getDifficultyBadge(selectedSession.difficulty)}
                    {getStatusBadge(selectedSession.status)}
                  </div>
                </div>
              </div>

              {/* Candidate Box */}
              <div className="bg-surface-50 dark:bg-surface-800/40 p-3.5 rounded-xl border border-surface-200/60 dark:border-surface-700/60">
                <div className="text-[11px] font-semibold text-surface-700 dark:text-surface-300 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-primary-500" />
                  Candidate Information
                </div>
                <div className="space-y-1">
                  <div className="font-medium text-surface-900 dark:text-surface-100">{selectedSession.candidate?.name}</div>
                  <div className="text-surface-500">{selectedSession.candidate?.email}</div>
                  <div className="text-[11px] text-surface-400 font-mono">User ID: {selectedSession.candidate?.id}</div>
                </div>
              </div>

              {/* Recruiter Box */}
              <div className="bg-surface-50 dark:bg-surface-800/40 p-3.5 rounded-xl border border-surface-200/60 dark:border-surface-700/60">
                <div className="text-[11px] font-semibold text-surface-700 dark:text-surface-300 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5 text-secondary-500" />
                  Assigned Recruiter / Evaluator
                </div>
                {selectedSession.recruiter ? (
                  <div className="space-y-1">
                    <div className="font-medium text-surface-900 dark:text-surface-100">{selectedSession.recruiter.name}</div>
                    <div className="text-surface-500">{selectedSession.recruiter.email}</div>
                    <div className="text-surface-500">Company: {selectedSession.recruiter.company}</div>
                  </div>
                ) : (
                  <p className="text-surface-400 italic">No external recruiter assigned. Platform automated or self-guided mock session.</p>
                )}
              </div>

              {/* Room Telemetry */}
              <div className="bg-surface-50 dark:bg-surface-800/40 p-3.5 rounded-xl border border-surface-200/60 dark:border-surface-700/60 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-surface-500">Room Identifier:</span>
                  <span className="font-mono font-medium text-surface-800 dark:text-surface-200">{selectedSession.roomId || 'Virtual-AI-Room'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-surface-500">Created:</span>
                  <span className="text-surface-800 dark:text-surface-200">{new Date(selectedSession.createdAt).toLocaleString()}</span>
                </div>
                {selectedSession.updatedAt && (
                  <div className="flex justify-between">
                    <span className="text-surface-500">Last Telemetry:</span>
                    <span className="text-surface-800 dark:text-surface-200">{new Date(selectedSession.updatedAt).toLocaleString()}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3.5 bg-surface-50 dark:bg-surface-800/60 border-t border-surface-200 dark:border-surface-800 flex justify-end gap-2">
              <button
                onClick={() => setSelectedSession(null)}
                className="px-3.5 py-1.5 rounded-lg border border-surface-200 dark:border-surface-700 text-xs font-medium text-surface-700 dark:text-surface-300 hover:bg-surface-100 dark:hover:bg-surface-800"
              >
                Close
              </button>
              {selectedSession.status === 'in_progress' && (
                <Link
                  to={`/live-interview?room=${selectedSession.roomId || selectedSession.id}`}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium shadow-sm transition inline-flex items-center gap-1.5"
                >
                  <Video className="w-3.5 h-3.5" />
                  Join Active Room
                </Link>
              )}
              {selectedSession.status === 'completed' && (
                <Link
                  to={`/reports/${selectedSession.id}`}
                  className="px-3.5 py-1.5 rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-xs font-medium shadow-sm transition inline-flex items-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5" />
                  View Evaluation Report
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

