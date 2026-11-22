import { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Search,
  Filter,
  CheckCircle,
  XCircle,
  ExternalLink,
  Briefcase,
  Calendar,
  Clock,
  User,
  Star,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';
import { expertInterviewerAPI } from '../api';
import Card, { CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import toast from 'react-hot-toast';

export default function AdminExpertInterviewersPage() {
  const [activeTab, setActiveTab] = useState('pending'); // 'pending' | 'verified' | 'rejected' | 'suspended'
  const [search, setSearch] = useState('');
  const [interviewers, setInterviewers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [page, setPage] = useState(1);

  // Review Modal State
  const [selectedInterviewer, setSelectedInterviewer] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [adminNotes, setAdminNotes] = useState('');
  const [actionInProgress, setActionInProgress] = useState(false);

  const loadInterviewers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await expertInterviewerAPI.adminListInterviewers({
        status: activeTab,
        search: search.trim() || undefined,
        page,
        limit: 15,
      });

      if (res.data?.success) {
        setInterviewers(res.data.data.interviewers || []);
        setPagination(res.data.data.pagination || { page: 1, total: 0, totalPages: 1 });
      }
    } catch (err) {
      toast.error('Failed to load interviewer verification queue');
    } finally {
      setLoading(false);
    }
  }, [activeTab, search, page]);

  useEffect(() => {
    loadInterviewers();
  }, [loadInterviewers]);

  const handleOpenReview = (intv) => {
    setSelectedInterviewer(intv);
    setAdminNotes('');
    setModalOpen(true);
  };

  const handleVerifyAction = async (action) => {
    if (!selectedInterviewer) return;
    const notes = adminNotes.trim();

    if ((action === 'rejected' || action === 'suspended') && !notes) {
      toast.error(`Please provide a reason before ${action === 'rejected' ? 'rejecting' : 'suspending'} the interviewer.`);
      return;
    }

    setActionInProgress(true);
    try {
      const res = await expertInterviewerAPI.adminVerifyInterviewer(selectedInterviewer.id, {
        action,
        notes,
        rejectionReason: action === 'rejected' ? notes : undefined,
      });

      if (res.data?.success) {
        toast.success(`Interviewer profile ${action} successfully!`);
        setModalOpen(false);
        loadInterviewers();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || `Failed to ${action} interviewer`);
    } finally {
      setActionInProgress(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-2xl bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-extrabold text-surface-900 dark:text-white">
              Expert Interviewer Verification Queue
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300">
              Admin Governance
            </span>
          </div>
          <p className="text-xs sm:text-sm text-surface-500">
            Review professional credentials, inspect experience claims, and manage platform verification status for expert interviewers.
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={loadInterviewers} disabled={loading}>
          <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Queue
        </Button>
      </div>

      {/* Filter Tabs */}
      <div className="flex border-b border-surface-200 dark:border-surface-800 text-sm font-semibold space-x-6">
        {[
          { key: 'pending', label: 'Pending Approval' },
          { key: 'verified', label: 'Verified Interviewers' },
          { key: 'rejected', label: 'Rejected' },
          { key: 'suspended', label: 'Suspended' },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => { setActiveTab(tab.key); setPage(1); }}
            className={`pb-3 transition-colors border-b-2 capitalize ${
              activeTab === tab.key
                ? 'border-primary-600 text-primary-600 dark:text-primary-400 font-bold'
                : 'border-transparent text-surface-500 hover:text-surface-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Search Input */}
      <div className="relative max-w-md">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-surface-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          placeholder="Search by name, email, designation, or company..."
          className="w-full pl-10 pr-4 py-2 text-xs bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-xl focus:ring-2 focus:ring-primary-500 focus:outline-none"
        />
      </div>

      {/* Queue Table */}
      <Card className="border border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-900 rounded-2xl overflow-hidden shadow-sm">
        <CardContent className="p-0">
          {loading ? (
            <div className="p-8 space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-14 rounded-xl bg-surface-100 dark:bg-surface-800 animate-pulse" />
              ))}
            </div>
          ) : interviewers.length === 0 ? (
            <div className="text-center py-16 p-6 space-y-3">
              <ShieldCheck className="w-10 h-10 text-surface-400 mx-auto" />
              <p className="text-sm font-semibold text-surface-700 dark:text-surface-300">
                No interviewers currently in {activeTab} status.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-surface-700 dark:text-surface-200">
                <thead className="bg-surface-50 dark:bg-surface-800/60 border-b border-surface-200 dark:border-surface-800 text-[11px] font-bold text-surface-500 uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Interviewer</th>
                    <th className="py-3 px-4">Title & Company</th>
                    <th className="py-3 px-4">Experience</th>
                    <th className="py-3 px-4">Skills</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-100 dark:divide-surface-800">
                  {interviewers.map((intv) => (
                    <tr key={intv.id} className="hover:bg-surface-50/50 dark:hover:bg-surface-800/30 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <img
                            src={intv.avatarUrl}
                            alt={intv.fullName}
                            className="w-9 h-9 rounded-xl object-cover shrink-0"
                          />
                          <div>
                            <span className="font-bold text-surface-900 dark:text-white block">
                              {intv.fullName}
                            </span>
                            <span className="text-[11px] text-surface-400">{intv.email}</span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <span className="font-semibold text-surface-800 dark:text-surface-200 block">
                          {intv.designation}
                        </span>
                        <span className="text-[11px] text-surface-500">{intv.companyName}</span>
                      </td>

                      <td className="py-3.5 px-4 font-semibold">
                        {intv.experienceYears} Years
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap gap-1 max-w-xs">
                          {intv.skills.slice(0, 3).map((s) => (
                            <span
                              key={s.skillName}
                              className="px-1.5 py-0.5 rounded text-[10px] bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-300"
                            >
                              {s.skillName}
                            </span>
                          ))}
                          {intv.skills.length > 3 && (
                            <span className="text-[10px] text-surface-400 self-center">
                              +{intv.skills.length - 3}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <AdminStatusBadge status={intv.verificationStatus} />
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <button
                          onClick={() => handleOpenReview(intv)}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold bg-primary-50 dark:bg-primary-950/40 text-primary-600 dark:text-primary-400 hover:bg-primary-100 dark:hover:bg-primary-900/50 transition-all"
                        >
                          Review & Verify
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Review & Verification Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Review Expert Interviewer Application"
        size="lg"
      >
        {selectedInterviewer && (
          <div className="space-y-5 max-h-[75vh] overflow-y-auto pr-1">
            {/* Header info */}
            <div className="flex items-start gap-4 p-4 rounded-xl bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700">
              <img
                src={selectedInterviewer.avatarUrl}
                alt={selectedInterviewer.fullName}
                className="w-14 h-14 rounded-xl object-cover shrink-0"
              />
              <div className="space-y-0.5 min-w-0 flex-1">
                <h3 className="text-base font-bold text-surface-900 dark:text-white">
                  {selectedInterviewer.fullName}
                </h3>
                <p className="text-xs font-semibold text-primary-600 dark:text-primary-400">
                  {selectedInterviewer.designation} • {selectedInterviewer.companyName} ({selectedInterviewer.experienceYears}y exp)
                </p>
                <p className="text-xs text-surface-500">{selectedInterviewer.email}</p>
                {selectedInterviewer.linkedinUrl && (
                  <a
                    href={selectedInterviewer.linkedinUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-semibold text-blue-600 hover:underline inline-flex items-center gap-1 pt-1"
                  >
                    <ExternalLink className="w-3 h-3" /> View LinkedIn Profile
                  </a>
                )}
              </div>
            </div>

            {/* Headline & Bio */}
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-surface-500 uppercase tracking-wider">
                  Career Track:
                </span>
                <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                  selectedInterviewer.careerTrack === 'TECHNICAL'
                    ? 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                    : 'bg-teal-100 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300'
                }`}>
                  {selectedInterviewer.careerTrack || 'TECHNICAL'}
                </span>
              </div>
              <h4 className="text-xs font-bold text-surface-500 uppercase tracking-wider pt-2">
                Professional Bio
              </h4>
              <p className="text-xs text-surface-700 dark:text-surface-300 whitespace-pre-line leading-relaxed">
                {selectedInterviewer.bio}
              </p>
            </div>

            {/* Canonical Modalities */}
            {selectedInterviewer.modalities && selectedInterviewer.modalities.length > 0 && (
              <div className="space-y-1.5">
                <h4 className="text-xs font-bold text-surface-500 uppercase tracking-wider">
                  Supported Interview Modalities ({selectedInterviewer.modalities.length})
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {selectedInterviewer.modalities.map((mod) => (
                    <span
                      key={mod}
                      className="px-2 py-0.5 rounded text-xs bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 font-semibold border border-purple-200 dark:border-purple-800"
                    >
                      {mod.replace(/_/g, ' ')}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Education & Certifications */}
            {selectedInterviewer.educationCertifications && selectedInterviewer.educationCertifications.length > 0 && (
              <div className="space-y-1.5">
                <h4 className="text-xs font-bold text-surface-500 uppercase tracking-wider">
                  Education & Certifications
                </h4>
                <div className="space-y-1">
                  {selectedInterviewer.educationCertifications.map((item, idx) => (
                    <div key={idx} className="p-2 rounded-lg bg-surface-100 dark:bg-surface-800 text-xs text-surface-700 dark:text-surface-300">
                      {typeof item === 'string' ? item : `${item.title || item.degree || 'Degree/Cert'} - ${item.institution || item.issuer || ''}`}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Verification Documents */}
            {selectedInterviewer.verificationDocuments && selectedInterviewer.verificationDocuments.length > 0 && (
              <div className="space-y-1.5">
                <h4 className="text-xs font-bold text-surface-500 uppercase tracking-wider">
                  Verification Credentials / Documents ({selectedInterviewer.verificationDocuments.length})
                </h4>
                <div className="space-y-1">
                  {selectedInterviewer.verificationDocuments.map((doc, idx) => (
                    <div key={idx} className="p-2 rounded-lg bg-surface-100 dark:bg-surface-800 text-xs text-surface-700 dark:text-surface-300 flex items-center justify-between">
                      <span className="font-semibold">{typeof doc === 'string' ? doc : (doc.name || doc.type || 'Document')}</span>
                      {doc.url && (
                        <a href={doc.url} target="_blank" rel="noreferrer" className="text-primary-600 hover:underline flex items-center gap-1 font-bold">
                          <ExternalLink className="w-3 h-3" /> View Doc
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Skills */}
            <div className="space-y-1.5">
              <h4 className="text-xs font-bold text-surface-500 uppercase tracking-wider">
                Claimed Technical Skills
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {selectedInterviewer.skills.map((s) => (
                  <span
                    key={s.skillName}
                    className="px-2 py-0.5 rounded text-xs bg-surface-100 dark:bg-surface-800 text-surface-800 dark:text-surface-200 font-medium border border-surface-200 dark:border-surface-700"
                  >
                    {s.skillName}
                  </span>
                ))}
              </div>
            </div>

            {/* Admin Audit Notes / Rejection Reason Input */}
            <div className="space-y-1 pt-2 border-t border-surface-200 dark:border-surface-700">
              <label className="text-xs font-bold text-surface-700 dark:text-surface-300">
                Admin Audit Notes / Feedback (Mandatory for Rejection or Suspension)
              </label>
              <textarea
                rows={2}
                value={adminNotes}
                onChange={(e) => setAdminNotes(e.target.value)}
                placeholder="Notes on verification checks, company email verification, or reason if rejecting/suspending..."
                className="w-full px-3 py-2 text-xs bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl"
              />
            </div>

            {/* Action Buttons */}
            <div className="pt-2 flex flex-wrap justify-end gap-2 border-t border-surface-200 dark:border-surface-700">
              <Button variant="outline" onClick={() => setModalOpen(false)} disabled={actionInProgress}>
                Cancel
              </Button>

              {selectedInterviewer.verificationStatus === 'pending' && (
                <>
                  <Button
                    onClick={() => handleVerifyAction('approved')}
                    disabled={actionInProgress}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    <CheckCircle className="w-4 h-4 mr-1.5" /> Approve & Verify
                  </Button>

                  <Button
                    variant="outline"
                    onClick={() => handleVerifyAction('rejected')}
                    disabled={actionInProgress}
                    className="text-red-600 border-red-200 hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    <XCircle className="w-4 h-4 mr-1.5" /> Reject
                  </Button>
                </>
              )}

              {selectedInterviewer.verificationStatus === 'suspended' && (
                <Button
                  onClick={() => handleVerifyAction('reinstated')}
                  disabled={actionInProgress}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  <CheckCircle className="w-4 h-4 mr-1.5" /> Reinstate Interviewer
                </Button>
              )}

              {selectedInterviewer.verificationStatus === 'verified' && (
                <Button
                  variant="outline"
                  onClick={() => handleVerifyAction('suspended')}
                  disabled={actionInProgress}
                  className="text-amber-600 border-amber-200 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                >
                  <AlertTriangle className="w-4 h-4 mr-1.5" /> Suspend Access
                </Button>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function AdminStatusBadge({ status }) {
  const map = {
    pending: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300',
    verified: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300',
    rejected: 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300 border-red-300',
    suspended: 'bg-surface-200 text-surface-800 dark:bg-surface-800 dark:text-surface-300 border-surface-400',
  };

  return (
    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${map[status] || 'bg-surface-100 text-surface-700'}`}>
      {status}
    </span>
  );
}
