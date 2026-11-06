import { useState, useEffect, useCallback } from 'react';
import axios from '../api/axios';
import toast from 'react-hot-toast';
import { HiOutlineUser, HiOutlineShieldCheck, HiOutlineExternalLink, HiOutlineCheck, HiOutlineX } from 'react-icons/hi';
import LoadingSpinner from '../components/common/LoadingSpinner';

export default function AdminRecruiterPage() {
  const [recruiters, setRecruiters] = useState([]);
  const [stats, setStats] = useState(null);
  const [statusFilter, setStatusFilter] = useState('pending');
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);

  const fetchRecruiters = useCallback(async () => {
    try {
      const [recRes, statRes] = await Promise.all([
        axios.get(`/admin/recruiters?status=${statusFilter}`),
        axios.get('/admin/stats'),
      ]);
      setRecruiters(recRes.data?.data?.recruiters || []);
      setStats(statRes.data?.data?.stats || null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load recruiters queue');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    let ignore = false;
    async function load() {
      try {
        const [recRes, statRes] = await Promise.all([
          axios.get(`/admin/recruiters?status=${statusFilter}`),
          axios.get('/admin/stats'),
        ]);
        if (!ignore) {
          setRecruiters(recRes.data?.data?.recruiters || []);
          setStats(statRes.data?.data?.stats || null);
        }
      } catch (err) {
        if (!ignore) {
          toast.error(err.response?.data?.message || 'Failed to load recruiters queue');
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    }
    load();
    return () => { ignore = true; };
  }, [statusFilter]);

  const handleVerify = async (userId, decision) => {
    let rejectionReason = null;
    if (decision === 'rejected') {
      rejectionReason = window.prompt('Please provide a reason for rejecting this recruiter application:');
      if (!rejectionReason || !rejectionReason.trim()) {
        toast.error('Rejection reason is required.');
        return;
      }
    }

    try {
      setActionLoading(userId);
      const res = await axios.patch(`/admin/recruiters/${userId}/verify`, {
        decision,
        rejectionReason,
      });
      toast.success(res.data?.message || `Recruiter ${decision}`);
      fetchRecruiters();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Verification update failed');
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold text-surface-900 dark:text-surface-100 flex items-center gap-3">
            <HiOutlineShieldCheck className="text-primary-600" />
            Recruiter Verification Control Center
          </h1>
          <p className="text-surface-500 dark:text-surface-400 mt-1">
            Review professional credentials, inspect LinkedIn profiles, and grant live interviewing authorization.
          </p>
        </div>

        {/* Status Filter Tabs */}
        <div className="flex items-center gap-1 bg-surface-100 dark:bg-surface-800 p-1 rounded-xl text-xs font-medium border border-surface-200 dark:border-surface-700">
          {['pending', 'verified', 'rejected', ''].map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 rounded-lg capitalize transition-colors ${
                statusFilter === s
                  ? 'bg-white dark:bg-surface-700 text-surface-900 dark:text-surface-100 shadow-sm font-semibold'
                  : 'text-surface-500 hover:text-surface-900 dark:hover:text-surface-200'
              }`}
            >
              {s || 'All'}
            </button>
          ))}
        </div>
      </div>

      {/* Metric Cards */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
          <div className="p-4 bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-xl">
            <p className="text-xs text-surface-500">Pending Review</p>
            <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">{stats.recruiters?.pending || 0}</p>
          </div>
          <div className="p-4 bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-xl">
            <p className="text-xs text-surface-500">Verified Recruiters</p>
            <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">{stats.recruiters?.verified || 0}</p>
          </div>
          <div className="p-4 bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-xl">
            <p className="text-xs text-surface-500">Currently Online</p>
            <p className="text-2xl font-bold text-primary-600 dark:text-primary-400 mt-1">{stats.recruiters?.online || 0}</p>
          </div>
          <div className="p-4 bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-xl">
            <p className="text-xs text-surface-500">Total Platform Users</p>
            <p className="text-2xl font-bold text-surface-900 dark:text-surface-100 mt-1">{stats.users?.total || 0}</p>
          </div>
        </div>
      )}

      {loading ? (
        <LoadingSpinner size="lg" text="Loading recruiter applications..." />
      ) : recruiters.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl">
          <HiOutlineUser className="text-4xl text-surface-300 mx-auto mb-3" />
          <h3 className="text-lg font-semibold text-surface-700 dark:text-surface-300">No recruiters found</h3>
          <p className="text-sm text-surface-400 mt-1">There are no recruiter applications matching status '{statusFilter || 'all'}'.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {recruiters.map((rec) => (
            <div
              key={rec.id}
              className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6"
            >
              <div className="space-y-2 flex-1">
                <div className="flex items-center gap-3 flex-wrap">
                  <h3 className="text-lg font-bold text-surface-900 dark:text-surface-100">
                    {rec.first_name ? `${rec.first_name} ${rec.last_name || ''}` : rec.email}
                  </h3>
                  <span
                    className={`text-xs px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                      rec.verification_status === 'verified'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : rec.verification_status === 'rejected'
                        ? 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                    }`}
                  >
                    {rec.verification_status}
                  </span>
                  <span className="text-xs text-surface-400">
                    Applied: {new Date(rec.created_at).toLocaleDateString()}
                  </span>
                </div>

                <div className="text-sm text-surface-600 dark:text-surface-300 flex items-center gap-4 flex-wrap">
                  <span>
                    <strong>Company:</strong> {rec.company_name}
                  </span>
                  <span>
                    <strong>Title:</strong> {rec.job_title}
                  </span>
                  <span>
                    <strong>Experience:</strong> {rec.experience_years} years
                  </span>
                </div>

                {rec.bio && (
                  <p className="text-xs text-surface-500 dark:text-surface-400 italic line-clamp-2">
                    "{rec.bio}"
                  </p>
                )}

                <div className="flex items-center gap-4 pt-1">
                  {rec.linkedin_url && (
                    <a
                      href={rec.linkedin_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-primary-600 hover:underline flex items-center gap-1 font-medium"
                    >
                      View LinkedIn Profile <HiOutlineExternalLink />
                    </a>
                  )}
                  {rec.rejection_reason && (
                    <span className="text-xs text-red-600 dark:text-red-400">
                      Reason: {rec.rejection_reason}
                    </span>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 shrink-0">
                {rec.verification_status !== 'verified' && (
                  <button
                    onClick={() => handleVerify(rec.user_id, 'verified')}
                    disabled={actionLoading === rec.user_id}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm"
                  >
                    <HiOutlineCheck className="text-base" /> Approve
                  </button>
                )}

                {rec.verification_status !== 'rejected' && (
                  <button
                    onClick={() => handleVerify(rec.user_id, 'rejected')}
                    disabled={actionLoading === rec.user_id}
                    className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm"
                  >
                    <HiOutlineX className="text-base" /> Reject
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
