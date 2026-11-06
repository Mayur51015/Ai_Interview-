import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import {
  Users,
  Search,
  Filter,
  Shield,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  X,
  ChevronLeft,
  ChevronRight,
  Eye,
  Trash2,
  Lock,
  Unlock,
  Loader2,
  LayoutDashboard
} from 'lucide-react';
import { adminAPI } from '../api';
import PageHeader from '../components/layout/PageHeader';

const PROTECTED_SUPER_ADMIN_EMAIL = 'nodemoon1718@gmail.com';

/**
 * AdminUsersPage Component
 * Full-featured platform user management workspace.
 * Allows searching, filtering by canonical role and status, toggling suspensions,
 * inspecting user dossiers, and strongly guarding permanent user deletions.
 */
export default function AdminUsersPage() {
  const [users, setUsers] = useState([]);
  const [totalUsers, setTotalUsers] = useState(0);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(20);

  // User Dossier Drawer
  const [inspectUser, setInspectUser] = useState(null);

  // Status Action Loading
  const [statusActionId, setStatusActionId] = useState(null);

  // Strongly Guarded User Deletion Modal
  const [deleteModalUser, setDeleteModalUser] = useState(null);
  const [deletePreview, setDeletePreview] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [confirmPhrase, setConfirmPhrase] = useState('');
  const [deleteAcknowledged, setDeleteAcknowledged] = useState(false);
  const [deletingUser, setDeletingUser] = useState(false);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const res = await adminAPI.listUsers({
        page: currentPage,
        limit: rowsPerPage,
        search: searchTerm,
        role: roleFilter === 'ALL' ? '' : roleFilter,
        status: statusFilter === 'ALL' ? '' : statusFilter,
      });
      if (res.data?.success && res.data?.data) {
        setUsers(res.data.data.users || []);
        setTotalUsers(res.data.data.total || 0);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load user directory');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, [currentPage, rowsPerPage, roleFilter, statusFilter, searchTerm]);

  const handleToggleStatus = async (user) => {
    if (user.email === PROTECTED_SUPER_ADMIN_EMAIL) {
      toast.error('The primary administrative account cannot be suspended.');
      return;
    }

    const nextStatus = user.status === 'active' ? 'suspended' : 'active';
    const actionText = nextStatus === 'suspended' ? 'suspend' : 'reinstate';

    if (!window.confirm(`Are you sure you want to ${actionText} ${user.email}?`)) {
      return;
    }

    setStatusActionId(user.id);
    try {
      await adminAPI.setUserStatus(user.id, nextStatus);
      toast.success(`User ${user.email} is now ${nextStatus}`);
      setUsers((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, status: nextStatus } : u))
      );
      if (inspectUser && inspectUser.id === user.id) {
        setInspectUser({ ...inspectUser, status: nextStatus });
      }
    } catch (err) {
      toast.error(err.response?.data?.message || `Failed to ${actionText} user`);
    } finally {
      setStatusActionId(null);
    }
  };

  const openDeleteModal = async (user) => {
    if (user.email === PROTECTED_SUPER_ADMIN_EMAIL) {
      toast.error('CRITICAL: The primary administrator account cannot be deleted.');
      return;
    }
    setDeleteModalUser(user);
    setConfirmPhrase('');
    setDeleteAcknowledged(false);
    setLoadingPreview(true);
    try {
      const res = await adminAPI.getUserRecordsSummary(user.id);
      if (res.data?.success) {
        setDeletePreview(res.data.data);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to preview records');
      setDeleteModalUser(null);
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleExecuteDelete = async () => {
    if (!deleteModalUser || !deleteAcknowledged) return;
    if (confirmPhrase.trim().toUpperCase() !== 'DELETE USER PERMANENTLY') {
      toast.error('Please enter the exact confirmation phrase.');
      return;
    }

    setDeletingUser(true);
    try {
      const res = await adminAPI.deleteUserPermanently(deleteModalUser.id, {
        confirmationPhrase: confirmPhrase.trim(),
      });
      toast.success(res.data?.message || 'User permanently deleted across all databases');
      setDeleteModalUser(null);
      fetchUsers();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Deletion failed');
    } finally {
      setDeletingUser(false);
    }
  };

  const headerActions = (
    <Link
      to="/admin/dashboard"
      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 text-[#172033] dark:text-white hover:bg-surface-50 transition-colors shadow-2xs"
    >
      <LayoutDashboard className="w-3.5 h-3.5 text-[#2563EB]" />
      <span>Control Center</span>
    </Link>
  );

  return (
    <div className="space-y-6 pb-12 font-sans animate-fade-in">
      <PageHeader
        title="Platform User Management"
        subtitle="Search accounts across Supabase & MySQL, inspect canonical roles, toggle suspensions, and review user dossiers."
        actions={headerActions}
      />

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-5 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by email, name, or ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-surface-200 dark:border-surface-700 text-xs text-[#172033] dark:text-white bg-surface-50 dark:bg-surface-800 focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto">
            {/* Canonical Role Filter */}
            <div className="flex items-center gap-1 bg-surface-100 dark:bg-surface-800 p-1 rounded-xl text-xs font-medium border border-surface-200 dark:border-surface-700">
              {['ALL', 'Candidate', 'Recruiter', 'Admin'].map((r) => (
                <button
                  key={r}
                  onClick={() => setRoleFilter(r)}
                  className={`px-3 py-1.5 rounded-lg transition-colors ${
                    roleFilter === r
                      ? 'bg-white dark:bg-surface-700 text-[#172033] dark:text-white shadow-2xs font-bold'
                      : 'text-[#64748B] hover:text-[#172033] dark:hover:text-surface-200'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>

            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-surface-200 dark:border-surface-700 bg-surface-50 dark:bg-surface-800 text-xs font-semibold text-[#172033] dark:text-white focus:outline-none"
            >
              <option value="ALL">All Statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>
        </div>

        {/* Users Table */}
        <div className="overflow-x-auto border border-surface-200 dark:border-surface-800 rounded-xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-surface-50/70 dark:bg-surface-800/60 border-b border-surface-200 dark:border-surface-800 text-[11px] font-semibold text-[#64748B] dark:text-surface-400">
                <th className="py-3 px-4">User Identity</th>
                <th className="py-3 px-4">Canonical Roles</th>
                <th className="py-3 px-4">Account Status</th>
                <th className="py-3 px-4">Recruiter Status</th>
                <th className="py-3 px-4">Joined Date</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-200 dark:divide-surface-800">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    Loading platform users...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    No users matching criteria.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const displayName =
                    `${u.first_name || ''} ${u.last_name || ''}`.trim() || u.email.split('@')[0];
                  const isProtected = u.email === PROTECTED_SUPER_ADMIN_EMAIL;

                  return (
                    <tr
                      key={u.id}
                      className="hover:bg-surface-50 dark:hover:bg-surface-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <img
                            src={
                              u.avatar_url ||
                              `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName)}&background=2563EB&color=fff&bold=true`
                            }
                            alt={displayName}
                            className="w-8 h-8 rounded-full object-cover border border-surface-200 dark:border-surface-700"
                          />
                          <div>
                            <span className="font-bold text-[#172033] dark:text-white block">
                              {displayName}
                            </span>
                            <span className="text-[11px] text-slate-400 block font-mono">
                              {u.email}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap gap-1">
                          {u.roles.map((r, i) => (
                            <span
                              key={i}
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                                r === 'Admin' || r === 'Super Admin'
                                  ? 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200/50'
                                  : r === 'Recruiter'
                                  ? 'bg-blue-50 text-[#1E3A5F] dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200/50'
                                  : 'bg-surface-100 text-[#64748B] dark:bg-surface-800 dark:text-surface-300 border border-surface-200'
                              }`}
                            >
                              {r}
                            </span>
                          ))}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            u.status === 'active'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/50'
                              : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200/50'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${u.status === 'active' ? 'bg-emerald-500' : 'bg-rose-500'}`}
                          />
                          {u.status}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        {u.recruiter_status ? (
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                              u.recruiter_status === 'verified'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/50'
                                : u.recruiter_status === 'pending'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200/50'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {u.recruiter_status}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-[#64748B] dark:text-surface-400 whitespace-nowrap">
                        {new Date(u.created_at).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setInspectUser(u)}
                            className="p-1.5 rounded-lg border border-surface-200 dark:border-surface-700 text-[#64748B] hover:text-[#2563EB] hover:bg-surface-50 transition-colors"
                            title="Inspect User Dossier"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            disabled={isProtected || statusActionId === u.id}
                            onClick={() => handleToggleStatus(u)}
                            className={`p-1.5 rounded-lg border transition-colors ${
                              isProtected
                                ? 'opacity-40 cursor-not-allowed text-slate-300'
                                : u.status === 'active'
                                ? 'border-amber-200 text-amber-600 hover:bg-amber-50'
                                : 'border-emerald-200 text-emerald-600 hover:bg-emerald-50'
                            }`}
                            title={
                              isProtected
                                ? 'Protected account cannot be suspended'
                                : u.status === 'active'
                                ? 'Suspend User'
                                : 'Reinstate User'
                            }
                          >
                            {u.status === 'active' ? (
                              <Lock className="w-3.5 h-3.5" />
                            ) : (
                              <Unlock className="w-3.5 h-3.5" />
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={isProtected}
                            onClick={() => openDeleteModal(u)}
                            className={`p-1.5 rounded-lg border transition-colors ${
                              isProtected
                                ? 'opacity-40 cursor-not-allowed text-slate-300'
                                : 'border-rose-200 text-rose-600 hover:bg-rose-50'
                            }`}
                            title={isProtected ? 'Protected account' : 'Permanent Deletion Workflow'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 text-xs text-[#64748B]">
          <div className="flex items-center gap-2">
            <span>Showing</span>
            <select
              value={rowsPerPage}
              onChange={(e) => setRowsPerPage(Number(e.target.value))}
              className="border border-surface-200 dark:border-surface-700 rounded px-1.5 py-0.5 text-xs bg-white dark:bg-surface-800 text-[#172033] dark:text-white"
            >
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={50}>50</option>
            </select>
            <span>Users | Total {totalUsers} Accounts</span>
          </div>

          <div className="flex items-center gap-1.5 self-end sm:self-auto">
            <span>Page</span>
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="w-6 h-6 rounded border border-surface-200 dark:border-surface-700 flex items-center justify-center text-slate-500 hover:bg-surface-50 disabled:opacity-40"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="w-6 h-6 rounded bg-[#2563EB] text-white flex items-center justify-center font-semibold text-xs">
              {currentPage}
            </span>
            <button
              type="button"
              disabled={users.length < rowsPerPage}
              onClick={() => setCurrentPage((p) => p + 1)}
              className="w-6 h-6 rounded border border-surface-200 dark:border-surface-700 flex items-center justify-center text-slate-500 hover:bg-surface-50 disabled:opacity-40"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* User Dossier Drawer */}
      {inspectUser && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-end p-0">
          <div className="w-full max-w-lg h-full bg-white dark:bg-surface-900 shadow-2xl p-6 flex flex-col justify-between overflow-y-auto animate-slide-left border-l border-surface-200 dark:border-surface-800 space-y-5">
            <div>
              <div className="flex items-start justify-between pb-4 border-b border-surface-200 dark:border-surface-800">
                <div className="flex items-center gap-3">
                  <img
                    src={
                      inspectUser.avatar_url ||
                      `https://ui-avatars.com/api/?name=${encodeURIComponent(inspectUser.first_name || inspectUser.email)}&background=2563EB&color=fff&bold=true`
                    }
                    alt={inspectUser.email}
                    className="w-12 h-12 rounded-2xl object-cover border border-surface-200"
                  />
                  <div>
                    <h2 className="text-base font-bold text-[#172033] dark:text-white">
                      {inspectUser.first_name} {inspectUser.last_name}
                    </h2>
                    <p className="text-xs text-[#64748B] dark:text-surface-400 font-mono">
                      {inspectUser.email}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setInspectUser(null)}
                  className="p-1.5 rounded-lg hover:bg-surface-100 text-slate-400"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="my-4 space-y-3 text-xs">
                <div className="p-3 bg-surface-50 dark:bg-surface-800/60 rounded-xl space-y-1">
                  <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    UUID Identifier
                  </p>
                  <p className="font-mono text-xs text-[#172033] dark:text-white break-all">
                    {inspectUser.id}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="p-3 bg-surface-50 dark:bg-surface-800/60 rounded-xl">
                    <p className="text-[11px] font-semibold text-slate-500">Status</p>
                    <p className="text-sm font-bold text-[#172033] dark:text-white capitalize mt-0.5">
                      {inspectUser.status}
                    </p>
                  </div>
                  <div className="p-3 bg-surface-50 dark:bg-surface-800/60 rounded-xl">
                    <p className="text-[11px] font-semibold text-slate-500">Recruiter Status</p>
                    <p className="text-sm font-bold text-[#172033] dark:text-white capitalize mt-0.5">
                      {inspectUser.recruiter_status || 'None'}
                    </p>
                  </div>
                </div>

                <div className="p-3 bg-surface-50 dark:bg-surface-800/60 rounded-xl space-y-1">
                  <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    Headline / Bio
                  </p>
                  <p className="text-slate-700 dark:text-surface-300">
                    {inspectUser.headline || 'No professional headline specified.'}
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-surface-200 dark:border-surface-800 flex items-center justify-end">
              <button
                type="button"
                onClick={() => setInspectUser(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold border border-surface-200 text-[#64748B] hover:bg-surface-50"
              >
                Close Dossier
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Strongly Guarded Permanent User Deletion Modal */}
      {deleteModalUser && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-surface-900 rounded-2xl p-6 w-full max-w-lg shadow-2xl border border-rose-200 dark:border-rose-900/60 space-y-4 animate-scale-in">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5 text-rose-600">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h3 className="text-base font-bold text-[#172033] dark:text-white">
                  Permanent Account Deletion Workflow
                </h3>
              </div>
              <button
                onClick={() => setDeleteModalUser(null)}
                className="p-1 rounded-lg text-slate-400 hover:bg-surface-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/40 rounded-xl text-xs text-rose-900 dark:text-rose-200 space-y-1">
              <p className="font-bold">CAUTION: This operation cannot be undone.</p>
              <p>
                Deleting <strong>{deleteModalUser.email}</strong> will permanently remove all associated relational records in MySQL, MongoDB interview documents, Supabase Auth identity, and stored resumes.
              </p>
            </div>

            {loadingPreview ? (
              <div className="p-6 text-center text-xs text-[#64748B] flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
                <span>Calculating dependency footprint across databases...</span>
              </div>
            ) : deletePreview ? (
              <div className="p-3 rounded-xl border border-surface-200 dark:border-surface-800 bg-surface-50 text-xs space-y-1 text-[#64748B]">
                <p className="font-bold text-[#172033] dark:text-white">Calculated Records Footprint:</p>
                <div className="grid grid-cols-2 gap-2 text-[11px] pt-1">
                  <div>MySQL Profile & Files: {deletePreview.mysqlRecordsCount || 0}</div>
                  <div>MongoDB Interview Logs: {deletePreview.mongoRecordsCount || 0}</div>
                  <div>Supabase Storage Files: {deletePreview.storageFilesCount || 0}</div>
                  <div>Supabase Auth Record: 1 User</div>
                </div>
              </div>
            ) : null}

            <div className="space-y-3 pt-2 text-xs">
              <div>
                <label className="block text-xs font-semibold text-[#172033] dark:text-white mb-1">
                  Type <strong>DELETE USER PERMANENTLY</strong> to confirm:
                </label>
                <input
                  type="text"
                  placeholder="DELETE USER PERMANENTLY"
                  value={confirmPhrase}
                  onChange={(e) => setConfirmPhrase(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-rose-300 font-mono text-xs text-rose-600 focus:outline-none focus:ring-1 focus:ring-rose-500"
                />
              </div>

              <label className="flex items-start gap-2 cursor-pointer text-[#64748B]">
                <input
                  type="checkbox"
                  checked={deleteAcknowledged}
                  onChange={(e) => setDeleteAcknowledged(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-rose-600 focus:ring-0 cursor-pointer"
                />
                <span>
                  I understand that this user and all linked data will be wiped permanently, an immutable audit event will be logged with my administrator identity, and this action is irreversible.
                </span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-surface-200">
              <button
                type="button"
                onClick={() => setDeleteModalUser(null)}
                className="px-4 py-2 rounded-xl text-xs font-medium text-[#64748B] hover:bg-surface-100"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  deletingUser ||
                  !deleteAcknowledged ||
                  confirmPhrase.trim().toUpperCase() !== 'DELETE USER PERMANENTLY'
                }
                onClick={handleExecuteDelete}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50 disabled:cursor-not-allowed shadow-xs transition-colors flex items-center gap-1.5"
              >
                {deletingUser ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                <span>Execute Permanent Deletion</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

