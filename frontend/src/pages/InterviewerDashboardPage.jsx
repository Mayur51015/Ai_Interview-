import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Briefcase,
  Calendar,
  Clock,
  Star,
  CheckCircle,
  XCircle,
  AlertCircle,
  Video,
  FileText,
  User,
  Users,
  Settings,
  Plus,
  Trash2,
  RefreshCw,
  Sparkles,
  ShieldCheck,
  ShieldAlert,
  ArrowRight,
  MessageSquare,
  Activity,
  Award,
} from 'lucide-react';
import { expertInterviewerAPI } from '../api';
import { useAuth } from '../context/AuthContext';
import Card, { CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import toast from 'react-hot-toast';

const DAYS_OF_WEEK = [
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
  { value: 0, label: 'Sunday' },
];

export default function InterviewerDashboardPage() {
  const { user } = useAuth();

  // Navigation tab inside workspace: 'overview' | 'availability' | 'profile' | 'history'
  const [activeTab, setActiveTab] = useState('overview');

  // Dashboard Data State
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);

  // Incoming & Scheduled Bookings
  const [bookings, setBookings] = useState([]);
  const [loadingBookings, setLoadingBookings] = useState(false);

  // Availability State
  const [availabilityRules, setAvailabilityRules] = useState([]);
  const [loadingAvailability, setLoadingAvailability] = useState(false);
  const [newRule, setNewRule] = useState({
    dayOfWeek: 1,
    startTime: '18:00:00',
    endTime: '21:00:00',
    durationMinutes: 45,
    timezone: 'UTC',
  });

  // Profile Form State
  const [profileForm, setProfileForm] = useState({
    headline: '',
    companyName: '',
    designation: '',
    experienceYears: 3,
    bio: '',
    skills: '',
    areasOfExpertise: 'System Design, Architecture',
    interviewCategories: 'Technical Coding, System Design',
    linkedinUrl: '',
    githubUrl: '',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // Post-Interview Evaluation Modal
  const [evalModalOpen, setEvalModalOpen] = useState(false);
  const [evalBooking, setEvalBooking] = useState(null);
  const [evalScores, setEvalScores] = useState({
    overallScore: 8.5,
    technicalScore: 8.0,
    problemSolvingScore: 8.5,
    communicationScore: 8.0,
    confidenceScore: 8.5,
    recommendation: 'hire',
    strengths: 'Strong knowledge of React hooks, clean coding practices',
    growthAreas: 'Could optimize database queries and index strategy',
    detailedFeedback: 'The candidate demonstrated solid problem solving and structured thinking throughout the architectural interview.',
    recommendedTopics: 'Distributed systems caching, Redis, Database indexing',
  });
  const [submittingEval, setSubmittingEval] = useState(false);

  // Reschedule Modal
  const [rescheduleModalOpen, setRescheduleModalOpen] = useState(false);
  const [rescheduleBooking, setRescheduleBooking] = useState(null);
  const [rescheduleData, setRescheduleData] = useState({
    proposedDate: '',
    proposedStartTime: '18:00:00',
    proposedEndTime: '18:45:00',
    notes: '',
  });

  // 1. Fetch Interviewer Dashboard & Bookings
  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await expertInterviewerAPI.getDashboard();
      if (res.data?.success) {
        setDashboard(res.data.data);
        if (res.data.data.profile) {
          const p = res.data.data.profile;
          setProfileForm({
            headline: p.headline || '',
            companyName: p.companyName || '',
            designation: p.designation || '',
            experienceYears: p.experienceYears || 3,
            bio: p.bio || '',
            skills: (p.skills || []).map((s) => s.skillName).join(', '),
            areasOfExpertise: (p.areasOfExpertise || []).join(', '),
            interviewCategories: (p.interviewCategories || []).join(', '),
            linkedinUrl: p.linkedinUrl || '',
            githubUrl: p.githubUrl || '',
          });
        }
      }
    } catch (err) {
      toast.error('Failed to load interviewer workspace data');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadBookings = useCallback(async () => {
    setLoadingBookings(true);
    try {
      const res = await expertInterviewerAPI.getInterviewerBookings({ limit: 50 });
      if (res.data?.success) {
        setBookings(res.data.data.bookings || []);
      }
    } catch (err) {
      toast.error('Failed to load incoming bookings');
    } finally {
      setLoadingBookings(false);
    }
  }, []);

  const loadAvailability = useCallback(async () => {
    setLoadingAvailability(true);
    try {
      const res = await expertInterviewerAPI.getMyAvailability();
      if (res.data?.success) {
        setAvailabilityRules(res.data.data.rules || []);
      }
    } catch {
      setAvailabilityRules([]);
    } finally {
      setLoadingAvailability(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
    loadBookings();
  }, [loadDashboard, loadBookings]);

  useEffect(() => {
    if (activeTab === 'availability') {
      loadAvailability();
    }
  }, [activeTab, loadAvailability]);

  // 2. Toggle Availability Status (available | busy | offline)
  const handleToggleStatus = async (newStatus) => {
    try {
      await expertInterviewerAPI.setAvailabilityStatus(newStatus);
      toast.success(`Availability status updated to ${newStatus}`);
      loadDashboard();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update availability status');
    }
  };

  // 3. Save Interviewer Profile
  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const skillsArray = profileForm.skills
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((name) => ({ name, category: 'technology', proficiency: 'expert' }));

      const areasArray = profileForm.areasOfExpertise.split(',').map((s) => s.trim()).filter(Boolean);
      const categoriesArray = profileForm.interviewCategories.split(',').map((s) => s.trim()).filter(Boolean);

      const payload = {
        headline: profileForm.headline.trim(),
        companyName: profileForm.companyName.trim(),
        designation: profileForm.designation.trim(),
        experienceYears: parseInt(profileForm.experienceYears, 10) || 1,
        bio: profileForm.bio.trim(),
        skills: skillsArray,
        areasOfExpertise: areasArray,
        interviewCategories: categoriesArray,
        linkedinUrl: profileForm.linkedinUrl.trim() || null,
        githubUrl: profileForm.githubUrl.trim() || null,
      };

      const res = await expertInterviewerAPI.registerOrUpdateProfile(payload);
      if (res.data?.success) {
        toast.success('Interviewer profile saved successfully! Profile is submitted for admin review.');
        loadDashboard();
        setActiveTab('overview');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save profile');
    } finally {
      setSavingProfile(false);
    }
  };

  // 4. Accept Booking Request
  const handleAcceptBooking = async (bookingId) => {
    try {
      await expertInterviewerAPI.acceptBooking(bookingId);
      toast.success('Interview request accepted! Added to upcoming agenda.');
      loadDashboard();
      loadBookings();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to accept booking');
    }
  };

  // 5. Reject Booking Request
  const handleRejectBooking = async (bookingId) => {
    const reason = window.prompt('Enter reason for declining request (optional):');
    if (reason === null) return;
    try {
      await expertInterviewerAPI.rejectBooking(bookingId, reason);
      toast.success('Booking request declined.');
      loadDashboard();
      loadBookings();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to decline booking');
    }
  };

  // 6. Propose Reschedule
  const handleOpenReschedule = (booking) => {
    setRescheduleBooking(booking);
    setRescheduleData({
      proposedDate: booking.scheduledDate || '',
      proposedStartTime: booking.startTime || '18:00:00',
      proposedEndTime: booking.endTime || '18:45:00',
      notes: '',
    });
    setRescheduleModalOpen(true);
  };

  const handleSubmitReschedule = async (e) => {
    e.preventDefault();
    if (!rescheduleBooking) return;
    try {
      await expertInterviewerAPI.requestReschedule(rescheduleBooking.id, rescheduleData);
      toast.success('Reschedule proposal sent to candidate.');
      setRescheduleModalOpen(false);
      loadBookings();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to propose reschedule');
    }
  };

  // 7. Add Availability Rule
  const handleAddRule = async (e) => {
    e.preventDefault();
    const updated = [...availabilityRules, newRule];
    try {
      await expertInterviewerAPI.setAvailability({ rules: updated });
      toast.success('Availability rule added successfully!');
      loadAvailability();
    } catch (err) {
      toast.error('Failed to add availability rule');
    }
  };

  const handleDeleteRule = async (ruleId) => {
    try {
      await expertInterviewerAPI.deleteAvailabilityRule(ruleId);
      toast.success('Rule removed.');
      loadAvailability();
    } catch (err) {
      toast.error('Failed to remove availability rule');
    }
  };

  // 8. Submit Post-Interview Evaluation
  const handleOpenEvaluation = (booking) => {
    setEvalBooking(booking);
    setEvalModalOpen(true);
  };

  const handleSubmitEvaluation = async (e) => {
    e.preventDefault();
    if (!evalBooking) return;
    setSubmittingEval(true);
    try {
      const payload = {
        bookingId: evalBooking.id,
        overallScore: parseFloat(evalScores.overallScore),
        technicalScore: parseFloat(evalScores.technicalScore),
        problemSolvingScore: parseFloat(evalScores.problemSolvingScore),
        communicationScore: parseFloat(evalScores.communicationScore),
        confidenceScore: parseFloat(evalScores.confidenceScore),
        recommendation: evalScores.recommendation,
        strengths: evalScores.strengths.split(',').map((s) => s.trim()).filter(Boolean),
        growthAreas: evalScores.growthAreas.split(',').map((s) => s.trim()).filter(Boolean),
        detailedFeedback: evalScores.detailedFeedback.trim(),
        recommendedTopics: evalScores.recommendedTopics.split(',').map((s) => s.trim()).filter(Boolean),
      };

      await expertInterviewerAPI.submitEvaluation(payload);
      toast.success('Evaluation scorecard submitted and published to candidate!');
      setEvalModalOpen(false);
      loadDashboard();
      loadBookings();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit evaluation');
    } finally {
      setSubmittingEval(false);
    }
  };

  const isVerified = dashboard?.profile?.verificationStatus === 'verified';
  const isPending = dashboard?.profile?.verificationStatus === 'pending';
  const isRejected = dashboard?.profile?.verificationStatus === 'rejected';

  return (
    <div className="space-y-6 pb-12">
      {/* ─── Top Header Banner ────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-2xl bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-extrabold text-surface-900 dark:text-white">
              Interviewer Workspace
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary-100 dark:bg-primary-950/60 text-primary-700 dark:text-primary-300">
              Free Marketplace
            </span>
          </div>
          <p className="text-xs sm:text-sm text-surface-500">
            Manage your free mock interview schedule, accept student requests, and provide mentorship feedback.
          </p>
        </div>

        {/* Availability Toggle */}
        {dashboard?.isRegistered && (
          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-surface-100 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 shrink-0">
            {['available', 'busy', 'offline'].map((st) => (
              <button
                key={st}
                onClick={() => handleToggleStatus(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-all ${
                  dashboard.profile?.availabilityStatus === st
                    ? st === 'available'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : st === 'busy'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'bg-surface-600 text-white shadow-xs'
                    : 'text-surface-600 dark:text-surface-300 hover:text-surface-900'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ─── Verification Status Banner ───────────────────────────────────── */}
      {dashboard?.isRegistered && (
        <div>
          {isPending && (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200 flex items-start gap-3">
              <Clock className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs sm:text-sm">
                <span className="font-bold">Interviewer Verification Pending</span>
                <p className="text-surface-600 dark:text-surface-300 text-xs">
                  Your interviewer application is currently under review by platform administrators. Once approved, your profile will become visible to candidates for free interview bookings.
                </p>
              </div>
            </div>
          )}

          {isVerified && (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="text-xs sm:text-sm font-semibold">
                  Verified Expert Interviewer • Publicly Bookable for Free Mock Sessions
                </span>
              </div>
              <span className="text-xs font-bold bg-emerald-600 text-white px-2.5 py-1 rounded-full">
                Active
              </span>
            </div>
          )}

          {isRejected && (
            <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-red-800 dark:text-red-200 flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs sm:text-sm">
                <span className="font-bold">Verification Decision: Needs Revision</span>
                <p className="text-surface-600 dark:text-surface-300 text-xs">
                  {dashboard.profile?.rejectionReason || 'Please update your professional credentials, experience, or bio and resubmit.'}
                </p>
                <button
                  onClick={() => setActiveTab('profile')}
                  className="text-xs font-bold text-red-700 dark:text-red-300 underline mt-1"
                >
                  Edit Profile & Resubmit
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─── Metric Cards ──────────────────────────────────────────────────── */}
      {dashboard?.isRegistered && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="border border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-900 rounded-2xl">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-surface-500">Pending Requests</p>
                <p className="text-2xl font-black text-amber-600 mt-1">
                  {dashboard.stats?.pendingRequests || 0}
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 flex items-center justify-center">
                <Clock className="w-5 h-5" />
              </div>
            </CardContent>
          </Card>

          <Card className="border border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-900 rounded-2xl">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-surface-500">Upcoming Interviews</p>
                <p className="text-2xl font-black text-primary-600 mt-1">
                  {dashboard.stats?.upcomingInterviews || 0}
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-primary-50 dark:bg-primary-950/40 text-primary-600 flex items-center justify-center">
                <Calendar className="w-5 h-5" />
              </div>
            </CardContent>
          </Card>

          <Card className="border border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-900 rounded-2xl">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-surface-500">Completed Sessions</p>
                <p className="text-2xl font-black text-emerald-600 mt-1">
                  {dashboard.stats?.completedInterviews || 0}
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 flex items-center justify-center">
                <Award className="w-5 h-5" />
              </div>
            </CardContent>
          </Card>

          <Card className="border border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-900 rounded-2xl">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-surface-500">Mentor Rating</p>
                <div className="flex items-center gap-1.5 mt-1">
                  <Star className="w-5 h-5 fill-amber-400 text-amber-400" />
                  <span className="text-2xl font-black text-surface-900 dark:text-white">
                    {dashboard.stats?.rating?.toFixed(1) || '5.0'}
                  </span>
                  <span className="text-xs text-surface-400">
                    ({dashboard.stats?.totalReviews || 0})
                  </span>
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 flex items-center justify-center">
                <Star className="w-5 h-5" />
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* ─── Navigation Tabs ──────────────────────────────────────────────── */}
      <div className="flex border-b border-surface-200 dark:border-surface-800 text-sm font-semibold space-x-6">
        <button
          onClick={() => setActiveTab('overview')}
          className={`pb-3 transition-colors border-b-2 ${
            activeTab === 'overview'
              ? 'border-primary-600 text-primary-600 dark:text-primary-400'
              : 'border-transparent text-surface-500 hover:text-surface-900'
          }`}
        >
          Interview Agenda
        </button>
        <button
          onClick={() => setActiveTab('availability')}
          className={`pb-3 transition-colors border-b-2 ${
            activeTab === 'availability'
              ? 'border-primary-600 text-primary-600 dark:text-primary-400'
              : 'border-transparent text-surface-500 hover:text-surface-900'
          }`}
        >
          Availability Slots
        </button>
        <button
          onClick={() => setActiveTab('profile')}
          className={`pb-3 transition-colors border-b-2 ${
            activeTab === 'profile'
              ? 'border-primary-600 text-primary-600 dark:text-primary-400'
              : 'border-transparent text-surface-500 hover:text-surface-900'
          }`}
        >
          Interviewer Profile
        </button>
      </div>

      {/* ─── TAB 1: OVERVIEW & INCOMING REQUESTS ────────────────────────────── */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Incoming Booking Requests */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-surface-900 dark:text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-500" />
                Pending Student Requests ({bookings.filter((b) => b.status === 'pending').length})
              </h3>
            </div>

            {bookings.filter((b) => b.status === 'pending').length === 0 ? (
              <div className="p-6 rounded-2xl bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 text-center text-xs text-surface-400">
                No pending requests. New candidate mock interview requests will appear here.
              </div>
            ) : (
              <div className="space-y-3">
                {bookings
                  .filter((b) => b.status === 'pending')
                  .map((bk) => (
                    <Card
                      key={bk.id}
                      className="border border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-900 rounded-2xl overflow-hidden shadow-xs"
                    >
                      <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-start gap-3.5 min-w-0">
                          <img
                            src={bk.candidate.avatarUrl}
                            alt={bk.candidate.name}
                            className="w-12 h-12 rounded-xl object-cover shrink-0"
                          />
                          <div className="space-y-1 min-w-0">
                            <h4 className="font-bold text-sm sm:text-base text-surface-900 dark:text-white truncate">
                              {bk.interviewType} with {bk.candidate.name}
                            </h4>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-surface-500">
                              <span className="flex items-center gap-1 font-medium">
                                <Calendar className="w-3.5 h-3.5 text-primary-500" /> {bk.scheduledDate}
                              </span>
                              <span className="flex items-center gap-1 font-medium">
                                <Clock className="w-3.5 h-3.5 text-primary-500" /> {bk.startTime} ({bk.durationMinutes} mins)
                              </span>
                              <span className="text-emerald-600 font-bold">100% Free Session</span>
                            </div>
                            {bk.preparationNotes && (
                              <p className="text-xs text-surface-600 dark:text-surface-300 italic pt-1">
                                Candidate Notes: "{bk.preparationNotes}"
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                          <button
                            onClick={() => handleAcceptBooking(bk.id)}
                            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-all flex items-center gap-1"
                          >
                            <CheckCircle className="w-4 h-4" /> Accept
                          </button>
                          <button
                            onClick={() => handleOpenReschedule(bk)}
                            className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-surface-300 dark:border-surface-700 text-surface-700 dark:text-surface-200 hover:bg-surface-100 dark:hover:bg-surface-800 transition-all"
                          >
                            Reschedule
                          </button>
                          <button
                            onClick={() => handleRejectBooking(bk.id)}
                            className="px-3.5 py-2 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-all"
                          >
                            Decline
                          </button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
              </div>
            )}
          </div>

          {/* Upcoming Confirmed Agenda */}
          <div className="space-y-3 pt-4">
            <h3 className="text-base font-bold text-surface-900 dark:text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-primary-500" />
              Confirmed Upcoming Agenda ({bookings.filter((b) => ['accepted', 'in_progress'].includes(b.status)).length})
            </h3>

            {bookings.filter((b) => ['accepted', 'in_progress'].includes(b.status)).length === 0 ? (
              <div className="p-6 rounded-2xl bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 text-center text-xs text-surface-400">
                No upcoming confirmed sessions.
              </div>
            ) : (
              <div className="space-y-3">
                {bookings
                  .filter((b) => ['accepted', 'in_progress'].includes(b.status))
                  .map((bk) => (
                    <Card
                      key={bk.id}
                      className="border border-emerald-200 dark:border-emerald-950/60 bg-white dark:bg-surface-900 rounded-2xl overflow-hidden shadow-xs"
                    >
                      <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-start gap-3.5 min-w-0">
                          <img
                            src={bk.candidate.avatarUrl}
                            alt={bk.candidate.name}
                            className="w-12 h-12 rounded-xl object-cover shrink-0"
                          />
                          <div className="space-y-1 min-w-0">
                            <h4 className="font-bold text-sm sm:text-base text-surface-900 dark:text-white truncate">
                              {bk.interviewType} with {bk.candidate.name}
                            </h4>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-surface-500">
                              <span className="flex items-center gap-1 font-semibold text-surface-800 dark:text-surface-200">
                                <Calendar className="w-3.5 h-3.5 text-emerald-500" /> {bk.scheduledDate}
                              </span>
                              <span className="flex items-center gap-1 font-semibold text-surface-800 dark:text-surface-200">
                                <Clock className="w-3.5 h-3.5 text-emerald-500" /> {bk.startTime} - {bk.endTime}
                              </span>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                                Confirmed
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Live Room Join & Evaluation Buttons */}
                        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                          <Link
                            to={`/live-interview?room=${encodeURIComponent(bk.roomId)}`}
                            className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5 shadow-xs transition-all"
                          >
                            <Video className="w-4 h-4" /> Enter Live Room
                          </Link>
                          <button
                            onClick={() => handleOpenEvaluation(bk)}
                            className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-primary-300 dark:border-primary-800 text-primary-600 dark:text-primary-400 hover:bg-primary-50 dark:hover:bg-primary-950/40 flex items-center gap-1"
                          >
                            <FileText className="w-3.5 h-3.5" /> Submit Scorecard
                          </button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── TAB 2: AVAILABILITY RULES CONFIGURATION ────────────────────────── */}
      {activeTab === 'availability' && (
        <div className="space-y-6">
          <Card className="border border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-900 rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base font-bold text-surface-900 dark:text-white flex items-center gap-2">
                <Calendar className="w-4 h-4 text-primary-500" />
                Weekly Recurring Schedule
              </CardTitle>
              <CardDescription className="text-xs text-surface-500">
                Specify the days of the week and hours when candidates can book free interview sessions with you.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Add New Rule Form */}
              <form onSubmit={handleAddRule} className="grid grid-cols-1 sm:grid-cols-5 gap-3 p-4 rounded-xl bg-surface-50 dark:bg-surface-800/40 border border-surface-200 dark:border-surface-700">
                <div>
                  <label className="text-[11px] font-bold text-surface-600 dark:text-surface-300">
                    Day of Week
                  </label>
                  <select
                    value={newRule.dayOfWeek}
                    onChange={(e) => setNewRule({ ...newRule, dayOfWeek: parseInt(e.target.value, 10) })}
                    className="w-full mt-1 px-3 py-1.5 text-xs bg-white dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-lg"
                  >
                    {DAYS_OF_WEEK.map((d) => (
                      <option key={d.value} value={d.value}>{d.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-surface-600 dark:text-surface-300">
                    Start Time
                  </label>
                  <input
                    type="time"
                    value={newRule.startTime.substring(0, 5)}
                    onChange={(e) => setNewRule({ ...newRule, startTime: `${e.target.value}:00` })}
                    className="w-full mt-1 px-3 py-1.5 text-xs bg-white dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-lg"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-surface-600 dark:text-surface-300">
                    End Time
                  </label>
                  <input
                    type="time"
                    value={newRule.endTime.substring(0, 5)}
                    onChange={(e) => setNewRule({ ...newRule, endTime: `${e.target.value}:00` })}
                    className="w-full mt-1 px-3 py-1.5 text-xs bg-white dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-lg"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-surface-600 dark:text-surface-300">
                    Slot Duration
                  </label>
                  <select
                    value={newRule.durationMinutes}
                    onChange={(e) => setNewRule({ ...newRule, durationMinutes: parseInt(e.target.value, 10) })}
                    className="w-full mt-1 px-3 py-1.5 text-xs bg-white dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-lg"
                  >
                    <option value={30}>30 mins</option>
                    <option value={45}>45 mins</option>
                    <option value={60}>60 mins</option>
                  </select>
                </div>

                <div className="flex items-end">
                  <Button type="submit" size="sm" className="w-full">
                    <Plus className="w-3.5 h-3.5 mr-1" /> Add Rule
                  </Button>
                </div>
              </form>

              {/* Active Rules List */}
              <div className="space-y-2 pt-2">
                <h4 className="text-xs font-bold text-surface-500 uppercase tracking-wider">
                  Active Recurring Rules ({availabilityRules.length})
                </h4>

                {loadingAvailability ? (
                  <p className="text-xs text-surface-400">Loading availability...</p>
                ) : availabilityRules.length === 0 ? (
                  <p className="text-xs text-surface-400 italic">No availability rules configured yet.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {availabilityRules.map((r) => {
                      const dayName = DAYS_OF_WEEK.find((d) => d.value === r.dayOfWeek)?.label || 'Specific Date';
                      return (
                        <div
                          key={r.id}
                          className="p-3 rounded-xl bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700 flex items-center justify-between"
                        >
                          <div className="space-y-0.5">
                            <span className="font-bold text-xs text-surface-900 dark:text-white">
                              {dayName}
                            </span>
                            <p className="text-xs text-surface-500 flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {r.startTime.substring(0, 5)} - {r.endTime.substring(0, 5)} ({r.durationMinutes}m slots)
                            </p>
                          </div>
                          <button
                            onClick={() => handleDeleteRule(r.id)}
                            className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-all"
                            title="Remove Rule"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* ─── TAB 3: INTERVIEWER PROFILE EDITING ────────────────────────────── */}
      {activeTab === 'profile' && (
        <Card className="border border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-900 rounded-2xl">
          <CardHeader>
            <CardTitle className="text-base font-bold text-surface-900 dark:text-white">
              Professional Interviewer Profile
            </CardTitle>
            <CardDescription className="text-xs text-surface-500">
              Provide authentic professional details to be approved by administrators and discovered by candidates.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveProfile} className="space-y-4 max-w-2xl">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-surface-700 dark:text-surface-300">
                    Job Designation / Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={profileForm.designation}
                    onChange={(e) => setProfileForm({ ...profileForm, designation: e.target.value })}
                    placeholder="e.g. Senior Software Engineer"
                    className="w-full px-3 py-2 text-xs bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-surface-700 dark:text-surface-300">
                    Current Company (if disclosed)
                  </label>
                  <input
                    type="text"
                    value={profileForm.companyName}
                    onChange={(e) => setProfileForm({ ...profileForm, companyName: e.target.value })}
                    placeholder="e.g. Google, Amazon, or Tech Enterprise"
                    className="w-full px-3 py-2 text-xs bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-surface-700 dark:text-surface-300">
                    Total Experience (Years) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    required
                    value={profileForm.experienceYears}
                    onChange={(e) => setProfileForm({ ...profileForm, experienceYears: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-surface-700 dark:text-surface-300">
                    Professional Headline *
                  </label>
                  <input
                    type="text"
                    required
                    value={profileForm.headline}
                    onChange={(e) => setProfileForm({ ...profileForm, headline: e.target.value })}
                    placeholder="e.g. Distributed Systems & High-Throughput Microservices Specialist"
                    className="w-full px-3 py-2 text-xs bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-surface-700 dark:text-surface-300">
                  Professional Biography & Mentorship Style *
                </label>
                <textarea
                  rows={4}
                  required
                  value={profileForm.bio}
                  onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
                  placeholder="Describe your background, domains you specialize in, and how you conduct technical mock sessions..."
                  className="w-full px-3 py-2 text-xs bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-surface-700 dark:text-surface-300">
                  Technical Skills (comma-separated)
                </label>
                <input
                  type="text"
                  value={profileForm.skills}
                  onChange={(e) => setProfileForm({ ...profileForm, skills: e.target.value })}
                  placeholder="React, Node.js, Python, System Design, Docker, SQL, Redis"
                  className="w-full px-3 py-2 text-xs bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-surface-700 dark:text-surface-300">
                    LinkedIn Profile URL
                  </label>
                  <input
                    type="url"
                    value={profileForm.linkedinUrl}
                    onChange={(e) => setProfileForm({ ...profileForm, linkedinUrl: e.target.value })}
                    placeholder="https://linkedin.com/in/username"
                    className="w-full px-3 py-2 text-xs bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-surface-700 dark:text-surface-300">
                    GitHub Profile URL
                  </label>
                  <input
                    type="url"
                    value={profileForm.githubUrl}
                    onChange={(e) => setProfileForm({ ...profileForm, githubUrl: e.target.value })}
                    placeholder="https://github.com/username"
                    className="w-full px-3 py-2 text-xs bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl"
                  />
                </div>
              </div>

              <div className="pt-3 flex justify-end">
                <Button type="submit" disabled={savingProfile}>
                  {savingProfile ? 'Saving...' : 'Save & Submit for Verification'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* ─── MODAL: RESCHEDULE PROPOSAL ────────────────────────────────────── */}
      <Modal
        isOpen={rescheduleModalOpen}
        onClose={() => setRescheduleModalOpen(false)}
        title="Propose Alternative Time Slot"
        size="md"
      >
        {rescheduleBooking && (
          <form onSubmit={handleSubmitReschedule} className="space-y-4">
            <p className="text-xs text-surface-600 dark:text-surface-300">
              Propose a new date and time for your interview with <strong>{rescheduleBooking.candidate.name}</strong>.
            </p>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-surface-700 dark:text-surface-300">
                Proposed Date
              </label>
              <input
                type="date"
                required
                min={new Date().toISOString().split('T')[0]}
                value={rescheduleData.proposedDate}
                onChange={(e) => setRescheduleData({ ...rescheduleData, proposedDate: e.target.value })}
                className="w-full px-3 py-2 text-xs bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-surface-700 dark:text-surface-300">
                  Start Time
                </label>
                <input
                  type="time"
                  required
                  value={rescheduleData.proposedStartTime.substring(0, 5)}
                  onChange={(e) => setRescheduleData({ ...rescheduleData, proposedStartTime: `${e.target.value}:00` })}
                  className="w-full px-3 py-2 text-xs bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-surface-700 dark:text-surface-300">
                  End Time
                </label>
                <input
                  type="time"
                  required
                  value={rescheduleData.proposedEndTime.substring(0, 5)}
                  onChange={(e) => setRescheduleData({ ...rescheduleData, proposedEndTime: `${e.target.value}:00` })}
                  className="w-full px-3 py-2 text-xs bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-surface-700 dark:text-surface-300">
                Reason / Note for Candidate
              </label>
              <textarea
                rows={2}
                value={rescheduleData.notes}
                onChange={(e) => setRescheduleData({ ...rescheduleData, notes: e.target.value })}
                placeholder="Conflict with earlier meeting, proposing evening slot..."
                className="w-full px-3 py-2 text-xs bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl"
              />
            </div>

            <div className="pt-2 flex justify-end gap-2.5">
              <Button type="button" variant="outline" onClick={() => setRescheduleModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Send Reschedule Proposal</Button>
            </div>
          </form>
        )}
      </Modal>

      {/* ─── MODAL: POST-INTERVIEW EVALUATION SCORECARD ─────────────────────── */}
      <Modal
        isOpen={evalModalOpen}
        onClose={() => setEvalModalOpen(false)}
        title="Candidate Interview Evaluation Scorecard"
        size="lg"
      >
        {evalBooking && (
          <form onSubmit={handleSubmitEvaluation} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
            <div className="p-3 rounded-xl bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700 flex items-center justify-between text-xs">
              <div>
                <span className="font-bold text-surface-900 dark:text-white">
                  Candidate: {evalBooking.candidate.name}
                </span>
                <p className="text-surface-500">{evalBooking.interviewType} • {evalBooking.scheduledDate}</p>
              </div>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                Post-Interview Rubric
              </span>
            </div>

            {/* Rubric Scores */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-surface-600 dark:text-surface-300">
                  Overall (0-10)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="10"
                  required
                  value={evalScores.overallScore}
                  onChange={(e) => setEvalScores({ ...evalScores, overallScore: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-lg font-bold"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-surface-600 dark:text-surface-300">
                  Technical (0-10)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="10"
                  required
                  value={evalScores.technicalScore}
                  onChange={(e) => setEvalScores({ ...evalScores, technicalScore: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-lg"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-surface-600 dark:text-surface-300">
                  Problem Solving
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="10"
                  required
                  value={evalScores.problemSolvingScore}
                  onChange={(e) => setEvalScores({ ...evalScores, problemSolvingScore: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-lg"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-surface-600 dark:text-surface-300">
                  Communication
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="10"
                  required
                  value={evalScores.communicationScore}
                  onChange={(e) => setEvalScores({ ...evalScores, communicationScore: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-lg"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-surface-600 dark:text-surface-300">
                  Confidence
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="10"
                  required
                  value={evalScores.confidenceScore}
                  onChange={(e) => setEvalScores({ ...evalScores, confidenceScore: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-lg"
                />
              </div>
            </div>

            {/* Recommendation */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-surface-700 dark:text-surface-300">
                Hiring Recommendation
              </label>
              <select
                value={evalScores.recommendation}
                onChange={(e) => setEvalScores({ ...evalScores, recommendation: e.target.value })}
                className="w-full px-3 py-2 text-xs bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl"
              >
                <option value="strong_hire">Strong Hire</option>
                <option value="hire">Hire</option>
                <option value="leaning_hire">Leaning Hire</option>
                <option value="no_hire">No Hire</option>
              </select>
            </div>

            {/* Strengths & Growth Areas */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-surface-700 dark:text-surface-300">
                  Key Strengths (comma-separated)
                </label>
                <input
                  type="text"
                  value={evalScores.strengths}
                  onChange={(e) => setEvalScores({ ...evalScores, strengths: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-surface-700 dark:text-surface-300">
                  Areas for Improvement
                </label>
                <input
                  type="text"
                  value={evalScores.growthAreas}
                  onChange={(e) => setEvalScores({ ...evalScores, growthAreas: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl"
                />
              </div>
            </div>

            {/* Detailed Feedback */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-surface-700 dark:text-surface-300">
                Detailed Feedback & Mentorship Advice *
              </label>
              <textarea
                rows={4}
                required
                value={evalScores.detailedFeedback}
                onChange={(e) => setEvalScores({ ...evalScores, detailedFeedback: e.target.value })}
                className="w-full px-3 py-2 text-xs bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl"
              />
            </div>

            {/* Recommended Learning Topics */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-surface-700 dark:text-surface-300">
                Recommended Topics to Study
              </label>
              <input
                type="text"
                value={evalScores.recommendedTopics}
                onChange={(e) => setEvalScores({ ...evalScores, recommendedTopics: e.target.value })}
                className="w-full px-3 py-2 text-xs bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl"
              />
            </div>

            <div className="pt-2 flex justify-end gap-2.5">
              <Button type="button" variant="outline" onClick={() => setEvalModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submittingEval}>
                {submittingEval ? 'Publishing...' : 'Publish Evaluation to Candidate'}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
