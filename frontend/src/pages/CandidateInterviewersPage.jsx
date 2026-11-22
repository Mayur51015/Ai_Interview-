import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search,
  Filter,
  Calendar,
  Clock,
  Star,
  Award,
  ShieldCheck,
  Briefcase,
  CheckCircle,
  XCircle,
  Video,
  ExternalLink,
  MessageSquare,
  AlertCircle,
  Sparkles,
  ChevronRight,
  UserCheck,
  RefreshCw,
  Globe,
  FileText,
  User,
  HeartHandshake,
} from 'lucide-react';
import { expertInterviewerAPI } from '../api';
import { useAuth } from '../context/AuthContext';
import Card, { CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import toast from 'react-hot-toast';

const POPULAR_SKILLS = [
  'All Skills',
  'React',
  'Node.js',
  'Python',
  'System Design',
  'Java',
  'AWS',
  'Docker',
  'Microservices',
  'Algorithms',
];

const INTERVIEW_TYPES = [
  'All Types',
  'Technical Coding',
  'System Design',
  'Full Stack Architecture',
  'Behavioral HR',
  'Frontend Deep Dive',
  'Backend Engineering',
];

export default function CandidateInterviewersPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  // Active view tab: 'discover' | 'my-bookings'
  const [activeTab, setActiveTab] = useState('discover');

  // Discovery Filter State
  const [search, setSearch] = useState('');
  const [careerTrack, setCareerTrack] = useState('ALL');
  const [selectedSkill, setSelectedSkill] = useState('All Skills');
  const [selectedType, setSelectedType] = useState('All Types');
  const [minExp, setMinExp] = useState(0);
  const [minRating, setMinRating] = useState(0);
  const [sortBy, setSortBy] = useState('rating');
  const [page, setPage] = useState(1);

  // Discovery Data State
  const [interviewers, setInterviewers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  // My Bookings Data State
  const [myBookings, setMyBookings] = useState([]);
  const [loadingBookings, setLoadingBookings] = useState(false);

  // Profile Modal State
  const [selectedInterviewer, setSelectedInterviewer] = useState(null);
  const [interviewerReviews, setInterviewerReviews] = useState([]);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  // Booking Modal State
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [bookingInterviewer, setBookingInterviewer] = useState(null);
  const [bookingDate, setBookingDate] = useState(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().split('T')[0];
  });
  const [availableSlots, setAvailableSlots] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [bookingType, setBookingType] = useState('Technical Coding');
  const [prepNotes, setPrepNotes] = useState('');
  const [submittingBooking, setSubmittingBooking] = useState(false);

  // Candidate Reschedule Modal State
  const [candidateRescheduleModalOpen, setCandidateRescheduleModalOpen] = useState(false);
  const [candidateRescheduleBooking, setCandidateRescheduleBooking] = useState(null);
  const [candidateRescheduleData, setCandidateRescheduleData] = useState({
    proposedDate: '',
    proposedStartTime: '14:00',
    proposedEndTime: '14:45',
    notes: '',
  });
  const [submittingReschedule, setSubmittingReschedule] = useState(false);

  // Review Modal State
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [reviewBooking, setReviewBooking] = useState(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  // 1. Fetch Verified Interviewers
  const loadInterviewers = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        page,
        limit: 9,
        search: search.trim() || undefined,
        track: careerTrack !== 'ALL' ? careerTrack : undefined,
        skill: selectedSkill !== 'All Skills' ? selectedSkill : undefined,
        interviewType: selectedType !== 'All Types' ? selectedType : undefined,
        minExperience: minExp > 0 ? minExp : undefined,
        minRating: minRating > 0 ? minRating : undefined,
        sort: sortBy,
      };

      const res = await expertInterviewerAPI.listInterviewers(params);
      if (res.data?.success) {
        setInterviewers(res.data.data.interviewers || []);
        setPagination(res.data.data.pagination || { page: 1, total: 0, totalPages: 1 });
      }
    } catch (err) {
      toast.error('Failed to load expert interviewers');
    } finally {
      setLoading(false);
    }
  }, [page, search, careerTrack, selectedSkill, selectedType, minExp, minRating, sortBy]);

  // 2. Fetch Candidate's Bookings
  const loadMyBookings = useCallback(async () => {
    setLoadingBookings(true);
    try {
      const res = await expertInterviewerAPI.getCandidateBookings({ limit: 50 });
      if (res.data?.success) {
        setMyBookings(res.data.data.bookings || []);
      }
    } catch (err) {
      toast.error('Failed to load your interview bookings');
    } finally {
      setLoadingBookings(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'discover') {
      loadInterviewers();
    } else {
      loadMyBookings();
    }
  }, [activeTab, loadInterviewers, loadMyBookings]);

  // 3. Open Profile View
  const handleViewProfile = async (interviewer) => {
    setSelectedInterviewer(interviewer);
    setProfileModalOpen(true);
    try {
      const revRes = await expertInterviewerAPI.getReviews(interviewer.id, { limit: 5 });
      setInterviewerReviews(revRes.data?.data?.reviews || []);
    } catch {
      setInterviewerReviews([]);
    }
  };

  // 4. Open Booking Modal & Fetch Slots
  const handleOpenBooking = async (interviewer) => {
    setBookingInterviewer(interviewer);
    setSelectedSlot(null);
    setPrepNotes('');
    setBookingModalOpen(true);
    fetchSlotsForDate(interviewer.id, bookingDate);
  };

  const fetchSlotsForDate = async (interviewerId, dateStr) => {
    setLoadingSlots(true);
    setSelectedSlot(null);
    try {
      const res = await expertInterviewerAPI.getAvailableSlots(interviewerId, { date: dateStr });
      setAvailableSlots(res.data?.data?.slots || []);
    } catch {
      setAvailableSlots([]);
    } finally {
      setLoadingSlots(false);
    }
  };

  const handleDateChange = (newDate) => {
    setBookingDate(newDate);
    if (bookingInterviewer) {
      fetchSlotsForDate(bookingInterviewer.id, newDate);
    }
  };

  // 5. Submit Free Booking Request
  const handleSubmitBooking = async (e) => {
    e.preventDefault();
    if (!selectedSlot) {
      toast.error('Please select an available time slot.');
      return;
    }

    setSubmittingBooking(true);
    try {
      const payload = {
        interviewerId: bookingInterviewer.id,
        interviewType: bookingType,
        scheduledDate: bookingDate,
        startTime: selectedSlot.startTime,
        endTime: selectedSlot.endTime,
        durationMinutes: selectedSlot.durationMinutes || 45,
        preparationNotes: prepNotes.trim(),
      };

      const res = await expertInterviewerAPI.createBooking(payload);
      if (res.data?.success) {
        toast.success('Free interview request submitted! The interviewer will review and confirm.');
        setBookingModalOpen(false);
        setActiveTab('my-bookings');
        loadMyBookings();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit interview booking');
    } finally {
      setSubmittingBooking(false);
    }
  };

  // 6. Respond to Proposed Reschedule (Accept or Decline)
  const handleRespondReschedule = async (bookingId, decision) => {
    try {
      await expertInterviewerAPI.respondReschedule(bookingId, decision);
      toast.success(`Reschedule proposal ${decision === 'accept' ? 'accepted' : 'declined'}.`);
      loadMyBookings();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to respond to reschedule proposal');
    }
  };

  // 7. Candidate Propose Reschedule
  const handleOpenCandidateReschedule = (booking) => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 2);
    setCandidateRescheduleBooking(booking);
    setCandidateRescheduleData({
      proposedDate: tomorrow.toISOString().split('T')[0],
      proposedStartTime: booking.startTime ? `${booking.startTime}:00` : '14:00:00',
      proposedEndTime: booking.endTime ? `${booking.endTime}:00` : '14:45:00',
      notes: '',
    });
    setCandidateRescheduleModalOpen(true);
  };

  const handleSubmitCandidateReschedule = async (e) => {
    e.preventDefault();
    if (!candidateRescheduleBooking) return;
    setSubmittingReschedule(true);
    try {
      await expertInterviewerAPI.requestReschedule(candidateRescheduleBooking.id, candidateRescheduleData);
      toast.success('Reschedule proposal sent to interviewer!');
      setCandidateRescheduleModalOpen(false);
      loadMyBookings();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to propose reschedule');
    } finally {
      setSubmittingReschedule(false);
    }
  };

  // 8. Candidate Cancel Booking
  const handleCancelBooking = async (bookingId) => {
    const reason = window.prompt('Please provide a reason for cancelling this interview:', 'Candidate schedule conflict');
    if (reason === null) return;
    if (!reason.trim()) {
      toast.error('A cancellation reason is required.');
      return;
    }
    try {
      await expertInterviewerAPI.cancelBooking(bookingId, reason.trim());
      toast.success('Interview booking cancelled.');
      loadMyBookings();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to cancel booking');
    }
  };

  // 9. Submit Review
  const handleOpenReview = (booking) => {
    setReviewBooking(booking);
    setReviewRating(5);
    setReviewText('');
    setReviewModalOpen(true);
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!reviewBooking) return;
    setSubmittingReview(true);
    try {
      await expertInterviewerAPI.submitReview({
        bookingId: reviewBooking.id,
        rating: reviewRating,
        reviewText: reviewText.trim(),
      });
      toast.success('Review submitted successfully! Thank you for supporting our community.');
      setReviewModalOpen(false);
      loadMyBookings();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit review');
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* ─── Hero Banner ───────────────────────────────────────────────────── */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-primary-900 via-primary-800 to-indigo-900 text-white p-6 sm:p-8 shadow-xl">
        <div className="relative z-10 max-w-3xl space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md text-xs font-semibold text-emerald-300 border border-emerald-400/30">
            <Sparkles className="w-3.5 h-3.5" />
            100% Free Human Mock Interviews • Zero Charges
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight">
            MaVi Expert Interviewers
          </h1>
          <p className="text-sm sm:text-base text-surface-200 leading-relaxed">
            Practice 1-on-1 live technical, architecture, and behavioral mock interviews with verified
            industry engineers, team leads, and hiring managers. Receive authentic feedback and advance your career.
          </p>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              onClick={() => setActiveTab('discover')}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all shadow-sm ${
                activeTab === 'discover'
                  ? 'bg-white text-primary-900 shadow-md'
                  : 'bg-white/10 hover:bg-white/20 text-white'
              }`}
            >
              Browse Interviewers
            </button>
            <button
              onClick={() => setActiveTab('my-bookings')}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all shadow-sm flex items-center gap-2 ${
                activeTab === 'my-bookings'
                  ? 'bg-white text-primary-900 shadow-md'
                  : 'bg-white/10 hover:bg-white/20 text-white'
              }`}
            >
              My Bookings
              {myBookings.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-xs bg-emerald-500 text-white font-bold">
                  {myBookings.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Decorative background shapes */}
        <div className="absolute right-0 top-0 -mt-10 -mr-10 w-96 h-96 bg-primary-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute right-32 bottom-0 w-64 h-64 bg-indigo-500/20 rounded-full blur-2xl pointer-events-none" />
      </div>

      {/* ─── TAB 1: DISCOVER INTERVIEWERS ──────────────────────────────────── */}
      {activeTab === 'discover' && (
        <div className="space-y-6">
          {/* Search & Filter Toolbar */}
          <Card className="border border-surface-200 dark:border-surface-800 shadow-sm bg-white dark:bg-surface-900">
            <CardContent className="p-4 sm:p-6 space-y-4">
              {/* Career Track Filter Switcher */}
              <div className="flex flex-wrap items-center gap-2 pb-2 border-b border-surface-100 dark:border-surface-800">
                <span className="text-xs font-bold text-surface-500 uppercase tracking-wider mr-1">Career Track:</span>
                {[
                  { id: 'ALL', label: 'All Tracks' },
                  { id: 'TECHNICAL', label: 'Technical Track' },
                  { id: 'NON_TECHNICAL', label: 'Non-Technical Track' },
                ].map((tr) => (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => { setCareerTrack(tr.id); setPage(1); }}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                      careerTrack === tr.id
                        ? 'bg-primary-600 text-white shadow-xs'
                        : 'bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-400 hover:bg-surface-200 dark:hover:bg-surface-700'
                    }`}
                  >
                    {tr.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                {/* Search Bar */}
                <div className="sm:col-span-6 relative">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-surface-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                    placeholder="Search by interviewer name, title, or company..."
                    className="w-full pl-10 pr-4 py-2 text-sm bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl focus:ring-2 focus:ring-primary-500 focus:outline-none transition-all"
                  />
                </div>

                {/* Interview Type Filter */}
                <div className="sm:col-span-3">
                  <select
                    value={selectedType}
                    onChange={(e) => { setSelectedType(e.target.value); setPage(1); }}
                    className="w-full px-3 py-2 text-sm bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl focus:ring-2 focus:ring-primary-500 focus:outline-none transition-all"
                  >
                    {INTERVIEW_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>

                {/* Sort By Dropdown */}
                <div className="sm:col-span-3">
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl focus:ring-2 focus:ring-primary-500 focus:outline-none transition-all"
                  >
                    <option value="rating">Highest Rated</option>
                    <option value="experience">Most Experienced</option>
                    <option value="availability">Availability First</option>
                    <option value="reviews">Most Reviews</option>
                  </select>
                </div>
              </div>

              {/* Quick Skill Tags */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-thin">
                <span className="text-xs font-semibold text-surface-500 flex items-center gap-1 shrink-0">
                  <Filter className="w-3.5 h-3.5" /> Skills:
                </span>
                {POPULAR_SKILLS.map((sk) => (
                  <button
                    key={sk}
                    onClick={() => { setSelectedSkill(sk); setPage(1); }}
                    className={`px-3 py-1 rounded-lg text-xs font-medium shrink-0 transition-all ${
                      selectedSkill === sk
                        ? 'bg-primary-600 text-white shadow-xs'
                        : 'bg-surface-100 dark:bg-surface-800 hover:bg-surface-200 dark:hover:bg-surface-700 text-surface-600 dark:text-surface-300'
                    }`}
                  >
                    {sk}
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Results Grid */}
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="h-64 rounded-2xl bg-surface-100 dark:bg-surface-800 animate-pulse border border-surface-200 dark:border-surface-700" />
              ))}
            </div>
          ) : interviewers.length === 0 ? (
            <div className="text-center py-16 bg-white dark:bg-surface-900 rounded-2xl border border-surface-200 dark:border-surface-800 p-8 space-y-4">
              <div className="w-16 h-16 rounded-full bg-primary-50 dark:bg-primary-900/30 text-primary-600 flex items-center justify-center mx-auto">
                <UserCheck className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-bold text-surface-900 dark:text-white">
                No verified interviewers match your criteria
              </h3>
              <p className="text-sm text-surface-500 max-w-md mx-auto">
                Try loosening your filters or resetting the search term to view all available industry experts.
              </p>
              <Button
                variant="outline"
                onClick={() => {
                  setSearch('');
                  setSelectedSkill('All Skills');
                  setSelectedType('All Types');
                  setMinExp(0);
                  setMinRating(0);
                }}
              >
                Reset Filters
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {interviewers.map((intv) => (
                <Card
                  key={intv.id}
                  className="flex flex-col justify-between hover:shadow-lg transition-all duration-200 border border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-900 rounded-2xl overflow-hidden group"
                >
                  <CardContent className="p-6 space-y-4">
                    {/* Header: Avatar, Name, Verification, Badge */}
                    <div className="flex items-start gap-3.5">
                      <img
                        src={intv.avatarUrl}
                        alt={intv.fullName}
                        className="w-13 h-13 rounded-xl object-cover border-2 border-primary-100 dark:border-primary-900/40 shadow-xs shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <h3 className="font-bold text-base text-surface-900 dark:text-white truncate">
                            {intv.fullName}
                          </h3>
                          <span title="Verified Expert Interviewer" className="shrink-0 text-emerald-500">
                            <ShieldCheck className="w-4 h-4 fill-emerald-100 dark:fill-emerald-950/40" />
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-primary-600 dark:text-primary-400 truncate">
                          {intv.designation}
                        </p>
                        <p className="text-xs text-surface-500 truncate flex items-center gap-1 mt-0.5">
                          <Briefcase className="w-3 h-3 shrink-0" />
                          {intv.companyName} • {intv.experienceYears}y exp
                        </p>
                      </div>

                      {/* Career Track & 100% Free Badge */}
                      <div className="shrink-0 flex flex-col items-end gap-1">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                          FREE
                        </span>
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase ${
                          intv.careerTrack === 'NON_TECHNICAL'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                            : 'bg-primary-100 text-primary-800 dark:bg-primary-950/50 dark:text-primary-300'
                        }`}>
                          {intv.careerTrack === 'NON_TECHNICAL' ? 'Non-Tech' : 'Tech'}
                        </span>
                      </div>
                    </div>

                    {/* Headline */}
                    <p className="text-xs text-surface-600 dark:text-surface-300 line-clamp-2 leading-relaxed">
                      {intv.headline}
                    </p>

                    {/* Skills Chips */}
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {intv.skills.slice(0, 4).map((sk) => (
                        <span
                          key={sk.skillName}
                          className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-surface-100 dark:bg-surface-800 text-surface-700 dark:text-surface-300 border border-surface-200/60 dark:border-surface-700"
                        >
                          {sk.skillName}
                        </span>
                      ))}
                      {intv.skills.length > 4 && (
                        <span className="px-1.5 py-0.5 text-[10px] text-surface-400 font-medium self-center">
                          +{intv.skills.length - 4} more
                        </span>
                      )}
                    </div>

                    {/* Rating & Availability Status */}
                    <div className="pt-2 border-t border-surface-100 dark:border-surface-800 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-1.5">
                        <div className="flex items-center text-amber-500 font-bold">
                          <Star className="w-3.5 h-3.5 fill-amber-400 mr-0.5" />
                          {intv.rating.toFixed(1)}
                        </div>
                        <span className="text-surface-400">({intv.totalReviews} reviews)</span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            intv.availabilityStatus === 'available'
                              ? 'bg-emerald-500 animate-pulse'
                              : 'bg-amber-500'
                          }`}
                        />
                        <span className="capitalize text-surface-500 font-medium">
                          {intv.availabilityStatus}
                        </span>
                      </div>
                    </div>
                  </CardContent>

                  {/* Card Actions */}
                  <div className="p-4 bg-surface-50/70 dark:bg-surface-800/40 border-t border-surface-100 dark:border-surface-800 grid grid-cols-2 gap-2">
                    <button
                      onClick={() => handleViewProfile(intv)}
                      className="w-full py-2 px-3 text-xs font-semibold rounded-xl border border-surface-200 dark:border-surface-700 hover:bg-surface-100 dark:hover:bg-surface-800 text-surface-700 dark:text-surface-200 transition-all text-center"
                    >
                      View Profile
                    </button>
                    <button
                      onClick={() => handleOpenBooking(intv)}
                      className="w-full py-2 px-3 text-xs font-bold rounded-xl bg-primary-600 hover:bg-primary-700 text-white shadow-xs transition-all text-center flex items-center justify-center gap-1"
                    >
                      Request Free
                    </button>
                  </div>
                </Card>
              ))}
            </div>
          )}

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="flex justify-center items-center gap-2 pt-4">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <span className="text-xs text-surface-500 font-medium">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </div>
      )}

      {/* ─── TAB 2: MY FREE BOOKINGS ────────────────────────────────────────── */}
      {activeTab === 'my-bookings' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-surface-900 dark:text-white">
              My Scheduled & Requested Interviews
            </h2>
            <Button variant="outline" size="sm" onClick={loadMyBookings} disabled={loadingBookings}>
              <RefreshCw className={`w-3.5 h-3.5 mr-1 ${loadingBookings ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>

          {loadingBookings ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-24 rounded-2xl bg-surface-100 dark:bg-surface-800 animate-pulse border border-surface-200 dark:border-surface-700" />
              ))}
            </div>
          ) : myBookings.length === 0 ? (
            <div className="text-center py-16 bg-white dark:bg-surface-900 rounded-2xl border border-surface-200 dark:border-surface-800 p-8 space-y-4">
              <div className="w-16 h-16 rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 flex items-center justify-center mx-auto">
                <Calendar className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-bold text-surface-900 dark:text-white">
                You have no interview bookings yet
              </h3>
              <p className="text-sm text-surface-500 max-w-md mx-auto">
                Browse our verified industry interviewers and schedule your first 1-on-1 mock interview completely free.
              </p>
              <Button onClick={() => setActiveTab('discover')}>
                Browse Free Interviewers
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {myBookings.map((bk) => (
                <Card
                  key={bk.id}
                  className="border border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-900 rounded-2xl overflow-hidden hover:shadow-md transition-all"
                >
                  <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    {/* Left: Interviewer Avatar & Details */}
                    <div className="flex items-start gap-3.5 min-w-0">
                      <img
                        src={bk.interviewer.avatarUrl}
                        alt={bk.interviewer.name}
                        className="w-12 h-12 rounded-xl object-cover border border-surface-200 dark:border-surface-700 shrink-0"
                      />
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-surface-900 dark:text-white text-sm sm:text-base truncate">
                            {bk.interviewType}
                          </h4>
                          <StatusBadge status={bk.status} />
                        </div>
                        <p className="text-xs font-semibold text-primary-600 dark:text-primary-400 truncate">
                          with {bk.interviewer.name} • {bk.interviewer.designation} ({bk.interviewer.company})
                        </p>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-surface-500 pt-1">
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5" /> {bk.scheduledDate}
                          </span>
                          <span className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" /> {bk.startTime} ({bk.durationMinutes} mins)
                          </span>
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                            100% Free
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Right: Actions depending on status */}
                    <div className="flex flex-wrap items-center gap-2 self-end sm:self-center shrink-0">
                      {/* Accepted / In Progress -> Join Live Room */}
                      {['accepted', 'in_progress'].includes(bk.status) && (
                        <Link
                          to={`/live-interview?room=${encodeURIComponent(bk.roomId)}`}
                          className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5 shadow-xs transition-all"
                        >
                          <Video className="w-4 h-4" /> Join Live Room
                        </Link>
                      )}

                      {/* Completed -> View Evaluation Scorecard */}
                      {bk.status === 'completed' && bk.evaluationScore !== null && (
                        <Link
                          to={`/reports/${bk.id}?type=expert`}
                          className="px-3.5 py-1.5 rounded-xl text-xs font-semibold border border-primary-300 dark:border-primary-800 text-primary-600 dark:text-primary-400 hover:bg-primary-50 dark:hover:bg-primary-950/40 flex items-center gap-1"
                        >
                          <FileText className="w-3.5 h-3.5" /> Scorecard ({bk.evaluationScore}/10)
                        </Link>
                      )}

                      {/* Completed & Not Reviewed -> Leave Review */}
                      {bk.status === 'completed' && !bk.reviewId && (
                        <button
                          onClick={() => handleOpenReview(bk)}
                          className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white flex items-center gap-1 shadow-xs transition-all"
                        >
                          <Star className="w-3.5 h-3.5 fill-white" /> Leave Review
                        </button>
                      )}

                      {/* Pending or Accepted -> Reschedule or Cancel actions */}
                      {['pending', 'accepted'].includes(bk.status) && (
                        <>
                          <button
                            onClick={() => handleOpenCandidateReschedule(bk)}
                            className="px-3 py-1.5 rounded-xl text-xs font-medium border border-surface-300 dark:border-surface-700 text-surface-700 dark:text-surface-300 hover:bg-surface-100 dark:hover:bg-surface-800 transition-all"
                          >
                            Reschedule
                          </button>
                          <button
                            onClick={() => handleCancelBooking(bk.id)}
                            className="px-3 py-1.5 rounded-xl text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-all"
                          >
                            Cancel
                          </button>
                        </>
                      )}
                    </div>
                  </CardContent>

                  {/* Reschedule Proposal Banner */}
                  {bk.status === 'reschedule_requested' && bk.reschedule && (
                    <div className="px-5 pb-4 pt-0">
                      <div className="p-3.5 rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 text-xs space-y-2">
                        <div className="font-semibold text-purple-900 dark:text-purple-200 flex items-center gap-1.5">
                          <Clock className="w-4 h-4 text-purple-600 shrink-0" />
                          <span>Proposed New Schedule: <strong>{bk.reschedule.proposedDate}</strong> at <strong>{bk.reschedule.proposedStartTime} - {bk.reschedule.proposedEndTime}</strong></span>
                        </div>
                        {bk.reschedule.notes && (
                          <p className="text-purple-700 dark:text-purple-300 italic">Notes: "{bk.reschedule.notes}"</p>
                        )}
                        {bk.reschedule.requestedBy !== user?.id ? (
                          <div className="flex items-center gap-2 pt-1">
                            <button
                              onClick={() => handleRespondReschedule(bk.id, 'accept')}
                              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-all shadow-xs"
                            >
                              Accept Reschedule
                            </button>
                            <button
                              onClick={() => handleRespondReschedule(bk.id, 'decline')}
                              className="px-3 py-1.5 rounded-lg text-xs font-medium border border-surface-300 dark:border-surface-600 text-surface-700 dark:text-surface-200 hover:bg-surface-100 dark:hover:bg-surface-800 transition-all"
                            >
                              Keep Original Time
                            </button>
                          </div>
                        ) : (
                          <div className="text-xs text-purple-600 dark:text-purple-400 font-medium">
                            You proposed this reschedule. Waiting for interviewer response.
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Rejection / Cancellation / No-Show Info Banners */}
                  {bk.status === 'rejected' && bk.rejectionReason && (
                    <div className="px-5 pb-4 pt-0">
                      <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
                        <span className="font-bold">Declined by interviewer:</span> "{bk.rejectionReason}"
                      </div>
                    </div>
                  )}

                  {bk.status === 'cancelled' && bk.cancellationReason && (
                    <div className="px-5 pb-4 pt-0">
                      <div className="p-2.5 rounded-xl bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700 text-xs text-surface-500">
                        <span className="font-semibold">Cancellation reason:</span> "{bk.cancellationReason}"
                      </div>
                    </div>
                  )}

                  {bk.status === 'no_show' && (
                    <div className="px-5 pb-4 pt-0">
                      <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
                        <span className="font-bold">Session marked as No-Show ({bk.noShowParty || 'participant'}):</span> {bk.noShowReason || 'Participant did not attend'}
                      </div>
                    </div>
                  )}
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ─── MODAL 1: INTERVIEWER DETAILED PROFILE ─────────────────────────── */}
      <Modal
        isOpen={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        title="Interviewer Professional Profile"
        size="lg"
      >
        {selectedInterviewer && (
          <div className="space-y-6 max-h-[75vh] overflow-y-auto pr-1">
            {/* Header Details */}
            <div className="flex items-start gap-4">
              <img
                src={selectedInterviewer.avatarUrl}
                alt={selectedInterviewer.fullName}
                className="w-16 h-16 rounded-2xl object-cover border-2 border-primary-200 dark:border-primary-800 shadow-sm"
              />
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-xl font-bold text-surface-900 dark:text-white">
                    {selectedInterviewer.fullName}
                  </h3>
                  <span className="text-emerald-500" title="Verified by MaVi Admin">
                    <ShieldCheck className="w-5 h-5 fill-emerald-100 dark:fill-emerald-950" />
                  </span>
                </div>
                <p className="text-sm font-semibold text-primary-600 dark:text-primary-400">
                  {selectedInterviewer.designation} • {selectedInterviewer.companyName}
                </p>
                <div className="flex items-center gap-3 text-xs text-surface-500 pt-0.5">
                  <span className="flex items-center text-amber-500 font-bold">
                    <Star className="w-3.5 h-3.5 fill-amber-400 mr-1" />
                    {selectedInterviewer.rating.toFixed(1)} ({selectedInterviewer.totalReviews} reviews)
                  </span>
                  <span>•</span>
                  <span>{selectedInterviewer.experienceYears} Years Total Experience</span>
                  <span>•</span>
                  <span className="text-emerald-600 font-bold">100% Free Sessions</span>
                </div>
              </div>
            </div>

            {/* Biography */}
            <div className="space-y-1.5">
              <h4 className="text-xs font-bold text-surface-500 uppercase tracking-wider">
                About & Professional Bio
              </h4>
              <p className="text-sm text-surface-700 dark:text-surface-300 leading-relaxed whitespace-pre-line">
                {selectedInterviewer.bio}
              </p>
            </div>

            {/* Technical Skills */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-surface-500 uppercase tracking-wider">
                Technical Expertise & Skills
              </h4>
              <div className="flex flex-wrap gap-2">
                {selectedInterviewer.skills.map((sk) => (
                  <span
                    key={sk.skillName}
                    className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-surface-100 dark:bg-surface-800 text-surface-800 dark:text-surface-200 border border-surface-200 dark:border-surface-700"
                  >
                    {sk.skillName} <span className="text-primary-500 text-[10px]">({sk.proficiency})</span>
                  </span>
                ))}
              </div>
            </div>

            {/* Work Experience Timeline */}
            {selectedInterviewer.experience?.length > 0 && (
              <div className="space-y-2.5">
                <h4 className="text-xs font-bold text-surface-500 uppercase tracking-wider">
                  Career Experience
                </h4>
                <div className="space-y-3">
                  {selectedInterviewer.experience.map((exp) => (
                    <div
                      key={exp.id || exp.title}
                      className="p-3.5 rounded-xl bg-surface-50 dark:bg-surface-800/60 border border-surface-200/60 dark:border-surface-700/60 space-y-1"
                    >
                      <div className="flex justify-between items-start">
                        <span className="font-bold text-sm text-surface-900 dark:text-white">
                          {exp.title}
                        </span>
                        <span className="text-[11px] font-medium text-surface-500">
                          {exp.startDate} — {exp.isCurrent ? 'Present' : exp.endDate}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-primary-600 dark:text-primary-400">
                        {exp.company} {exp.location ? `• ${exp.location}` : ''}
                      </p>
                      {exp.description && (
                        <p className="text-xs text-surface-600 dark:text-surface-300 pt-1 leading-relaxed">
                          {exp.description}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Recent Candidate Reviews */}
            <div className="space-y-2.5 pt-2 border-t border-surface-100 dark:border-surface-800">
              <h4 className="text-xs font-bold text-surface-500 uppercase tracking-wider">
                Candidate Reviews & Feedback ({interviewerReviews.length})
              </h4>
              {interviewerReviews.length === 0 ? (
                <p className="text-xs text-surface-400 italic">No public reviews submitted yet.</p>
              ) : (
                <div className="space-y-2">
                  {interviewerReviews.map((rv) => (
                    <div
                      key={rv.id}
                      className="p-3 rounded-xl bg-surface-50 dark:bg-surface-800/40 border border-surface-100 dark:border-surface-800 space-y-1"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-surface-800 dark:text-surface-200">
                          {rv.candidateName}
                        </span>
                        <div className="flex items-center text-amber-500 font-bold">
                          <Star className="w-3 h-3 fill-amber-400 mr-1" />
                          {rv.rating}/5
                        </div>
                      </div>
                      {rv.reviewText && (
                        <p className="text-xs text-surface-600 dark:text-surface-300 italic">
                          "{rv.reviewText}"
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Bottom Actions */}
            <div className="pt-4 border-t border-surface-200 dark:border-surface-700 flex justify-end gap-3">
              <Button variant="outline" onClick={() => setProfileModalOpen(false)}>
                Close
              </Button>
              <Button
                onClick={() => {
                  setProfileModalOpen(false);
                  handleOpenBooking(selectedInterviewer);
                }}
              >
                Request Free Interview
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* ─── MODAL 2: FREE BOOKING REQUEST WITH TIME SLOT PICKER ───────────── */}
      <Modal
        isOpen={bookingModalOpen}
        onClose={() => setBookingModalOpen(false)}
        title="Schedule Free Human Mock Interview"
        size="md"
      >
        {bookingInterviewer && (
          <form onSubmit={handleSubmitBooking} className="space-y-4">
            {/* Interviewer Summary */}
            <div className="p-3 rounded-xl bg-primary-50 dark:bg-primary-950/40 border border-primary-200 dark:border-primary-800 flex items-center gap-3">
              <img
                src={bookingInterviewer.avatarUrl}
                alt={bookingInterviewer.fullName}
                className="w-10 h-10 rounded-lg object-cover"
              />
              <div className="min-w-0 flex-1">
                <h4 className="text-sm font-bold text-surface-900 dark:text-white truncate">
                  {bookingInterviewer.fullName}
                </h4>
                <p className="text-xs text-primary-600 dark:text-primary-400 truncate">
                  {bookingInterviewer.designation} • {bookingInterviewer.companyName}
                </p>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                100% FREE
              </span>
            </div>

            {/* Interview Type Selection */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-surface-700 dark:text-surface-300">
                Select Interview Type
              </label>
              <select
                value={bookingType}
                onChange={(e) => setBookingType(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl focus:ring-2 focus:ring-primary-500 focus:outline-none"
              >
                {INTERVIEW_TYPES.filter((t) => t !== 'All Types').map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>

            {/* Date Selection */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-surface-700 dark:text-surface-300">
                Select Date
              </label>
              <input
                type="date"
                min={new Date().toISOString().split('T')[0]}
                value={bookingDate}
                onChange={(e) => handleDateChange(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl focus:ring-2 focus:ring-primary-500 focus:outline-none"
              />
            </div>

            {/* Dynamic Slot Selection */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-surface-700 dark:text-surface-300 flex items-center justify-between">
                <span>Available Time Slots ({bookingDate})</span>
                {loadingSlots && <span className="text-primary-500 text-[11px]">Computing slots...</span>}
              </label>

              {loadingSlots ? (
                <div className="grid grid-cols-3 gap-2">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-10 rounded-lg bg-surface-100 dark:bg-surface-800 animate-pulse" />
                  ))}
                </div>
              ) : availableSlots.length === 0 ? (
                <div className="p-3 text-center rounded-xl bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 text-xs text-surface-500">
                  No open slots for this date. Try another day or check another interviewer.
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2 max-h-36 overflow-y-auto p-1">
                  {availableSlots.map((slot) => {
                    const isSelected = selectedSlot?.startTime === slot.startTime;
                    return (
                      <button
                        type="button"
                        key={slot.startTime}
                        onClick={() => setSelectedSlot(slot)}
                        className={`py-2 px-2.5 rounded-xl text-xs font-semibold transition-all border text-center ${
                          isSelected
                            ? 'bg-primary-600 text-white border-primary-600 shadow-sm'
                            : 'bg-surface-50 dark:bg-surface-800 hover:bg-surface-100 dark:hover:bg-surface-700 text-surface-800 dark:text-surface-200 border-surface-200 dark:border-surface-700'
                        }`}
                      >
                        {slot.startTime.substring(0, 5)} - {slot.endTime.substring(0, 5)}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Preparation Notes */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-surface-700 dark:text-surface-300">
                Preparation Notes (Optional)
              </label>
              <textarea
                rows={2}
                value={prepNotes}
                onChange={(e) => setPrepNotes(e.target.value)}
                placeholder="Target company, specific topics you want to practice, or resume link..."
                className="w-full px-3 py-2 text-xs bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl focus:ring-2 focus:ring-primary-500 focus:outline-none"
              />
            </div>

            {/* Free Notice */}
            <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40 text-[11px] text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>This mock interview is 100% free with no hidden fees or charges.</span>
            </div>

            {/* Action Buttons */}
            <div className="pt-2 flex justify-end gap-2.5">
              <Button type="button" variant="outline" onClick={() => setBookingModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!selectedSlot || submittingBooking}>
                {submittingBooking ? 'Submitting...' : 'Confirm Free Request'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* ─── MODAL 2.5: CANDIDATE PROPOSE RESCHEDULE ───────────────────────── */}
      <Modal
        isOpen={candidateRescheduleModalOpen}
        onClose={() => setCandidateRescheduleModalOpen(false)}
        title="Propose New Interview Schedule"
        size="md"
      >
        {candidateRescheduleBooking && (
          <form onSubmit={handleSubmitCandidateReschedule} className="space-y-4">
            <p className="text-xs text-surface-600 dark:text-surface-300">
              Propose a new date and time for your interview with <strong>{candidateRescheduleBooking.interviewer.name}</strong>. The interviewer will receive your proposal to accept or keep the original time.
            </p>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-surface-700 dark:text-surface-300">
                Proposed Date
              </label>
              <input
                type="date"
                required
                min={new Date().toISOString().split('T')[0]}
                value={candidateRescheduleData.proposedDate}
                onChange={(e) => setCandidateRescheduleData({ ...candidateRescheduleData, proposedDate: e.target.value })}
                className="w-full px-3 py-2 text-xs bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl focus:ring-2 focus:ring-primary-500 focus:outline-none"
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
                  value={candidateRescheduleData.proposedStartTime.substring(0, 5)}
                  onChange={(e) => setCandidateRescheduleData({ ...candidateRescheduleData, proposedStartTime: `${e.target.value}:00` })}
                  className="w-full px-3 py-2 text-xs bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl focus:ring-2 focus:ring-primary-500 focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-surface-700 dark:text-surface-300">
                  End Time
                </label>
                <input
                  type="time"
                  required
                  value={candidateRescheduleData.proposedEndTime.substring(0, 5)}
                  onChange={(e) => setCandidateRescheduleData({ ...candidateRescheduleData, proposedEndTime: `${e.target.value}:00` })}
                  className="w-full px-3 py-2 text-xs bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl focus:ring-2 focus:ring-primary-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-surface-700 dark:text-surface-300">
                Reason / Note for Rescheduling (Optional)
              </label>
              <textarea
                rows={2}
                value={candidateRescheduleData.notes}
                onChange={(e) => setCandidateRescheduleData({ ...candidateRescheduleData, notes: e.target.value })}
                placeholder="E.g., exam conflict, college lab scheduled at original time..."
                className="w-full px-3 py-2 text-xs bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl focus:ring-2 focus:ring-primary-500 focus:outline-none"
              />
            </div>

            <div className="pt-2 flex justify-end gap-2.5">
              <Button type="button" variant="outline" onClick={() => setCandidateRescheduleModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submittingReschedule}>
                {submittingReschedule ? 'Sending Proposal...' : 'Send Reschedule Proposal'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* ─── MODAL 3: LEAVE REVIEW AFTER COMPLETED INTERVIEW ──────────────── */}
      <Modal
        isOpen={reviewModalOpen}
        onClose={() => setReviewModalOpen(false)}
        title="Leave Interviewer Review"
        size="md"
      >
        {reviewBooking && (
          <form onSubmit={handleSubmitReview} className="space-y-4">
            <p className="text-xs text-surface-600 dark:text-surface-300">
              Share your experience with <strong>{reviewBooking.interviewer.name}</strong> to help other candidates and recognize the interviewer's mentorship!
            </p>

            {/* Star Rating Selector */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-surface-700 dark:text-surface-300">
                Overall Rating
              </label>
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    type="button"
                    key={star}
                    onClick={() => setReviewRating(star)}
                    className="p-1 focus:outline-none transition-transform hover:scale-110"
                  >
                    <Star
                      className={`w-7 h-7 ${
                        star <= reviewRating
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-surface-300 dark:text-surface-700'
                      }`}
                    />
                  </button>
                ))}
                <span className="text-sm font-bold text-surface-700 dark:text-surface-200 ml-2">
                  {reviewRating} of 5 Stars
                </span>
              </div>
            </div>

            {/* Written Review */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-surface-700 dark:text-surface-300">
                Detailed Feedback & Comments
              </label>
              <textarea
                rows={3}
                value={reviewText}
                onChange={(e) => setReviewText(e.target.value)}
                placeholder="What did you learn? How helpful was the interviewer's technical feedback?"
                className="w-full px-3 py-2 text-xs bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl focus:ring-2 focus:ring-primary-500 focus:outline-none"
              />
            </div>

            <div className="pt-2 flex justify-end gap-2.5">
              <Button type="button" variant="outline" onClick={() => setReviewModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submittingReview}>
                {submittingReview ? 'Submitting...' : 'Submit Review'}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

function StatusBadge({ status }) {
  const map = {
    pending: { label: 'Requested', bg: 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300' },
    accepted: { label: 'Confirmed', bg: 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300' },
    in_progress: { label: 'In Progress', bg: 'bg-blue-100 text-blue-800 border-blue-300 dark:bg-blue-950/60 dark:text-blue-300 animate-pulse' },
    completed: { label: 'Completed', bg: 'bg-surface-100 text-surface-800 border-surface-300 dark:bg-surface-800 dark:text-surface-300' },
    reschedule_requested: { label: 'Reschedule Proposed', bg: 'bg-purple-100 text-purple-800 border-purple-300 dark:bg-purple-950/60 dark:text-purple-300' },
    rejected: { label: 'Declined', bg: 'bg-red-100 text-red-800 border-red-300 dark:bg-red-950/60 dark:text-red-300' },
    no_show: { label: 'No Show', bg: 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-300' },
    cancelled: { label: 'Cancelled', bg: 'bg-surface-100 text-surface-500 border-surface-200 dark:bg-surface-800 dark:text-surface-400' },
  };

  const current = map[status] || { label: status, bg: 'bg-surface-100 text-surface-800' };

  return (
    <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${current.bg}`}>
      {current.label}
    </span>
  );
}
