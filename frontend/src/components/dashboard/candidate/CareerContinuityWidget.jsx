import { Link } from 'react-router-dom';
import { Briefcase, MessageSquare, BookOpen, Calendar, ArrowRight, Flame } from 'lucide-react';
import { formatInUserTimezone } from '../../../utils/timezone';

/**
 * CareerContinuityWidget
 * Compact Zeal ERP dashboard module integrating Career Applications,
 * Real Interview Debriefs, and Microlearning Recovery Plans strictly from real backend data.
 */
export default function CareerContinuityWidget({
  careerSummary = null,
  recentDebriefs = [],
  learningDashboard = null,
  loading = false,
}) {
  const timezone = careerSummary?.timezone || learningDashboard?.timezone || 'UTC';
  const appStats = careerSummary?.stats || {};
  const learnStats = learningDashboard?.stats || {};
  const upcomingDeadlines = careerSummary?.upcomingDeadlines || [];
  const upcomingSchedules = careerSummary?.upcomingSchedules || [];
  const dueReviews = learningDashboard?.upcomingReassessments || [];
  const skillsUnderDev = learningDashboard?.skillsUnderDevelopment || [];

  const upcomingCount = upcomingDeadlines.length + upcomingSchedules.length;

  return (
    <div className="erp-card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-color)] pb-3">
        <div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Career Pipeline &amp; Continuous Learning
          </h3>
          <p className="text-xs text-[var(--text-muted)]">
            Active job applications, upcoming rounds, real interview debriefs, and targeted skill recovery.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Link to="/applications" className="text-[var(--accent-primary)] font-medium hover:underline inline-flex items-center gap-1">
            Applications <ArrowRight className="w-3 h-3" />
          </Link>
          <span className="text-[var(--border-strong)]">|</span>
          <Link to="/debriefs" className="text-[var(--accent-primary)] font-medium hover:underline inline-flex items-center gap-1">
            Debriefs <ArrowRight className="w-3 h-3" />
          </Link>
          <span className="text-[var(--border-strong)]">|</span>
          <Link to="/learning" className="text-[var(--accent-primary)] font-medium hover:underline inline-flex items-center gap-1">
            Planner <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-md bg-[var(--surface-hover)]" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          {/* 1. Active Applications & Upcoming Deadlines/Interviews */}
          <div className="p-3.5 rounded-md border border-[var(--border-color)] bg-[var(--surface-subtle)] space-y-2.5 flex flex-col justify-between">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  Applications
                </span>
                <span className="font-mono font-semibold text-[var(--text-primary)]">
                  {appStats.totalApplications ?? 0} tracked
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Submitted: <strong>{appStats.applicationsSubmitted ?? 0}</strong> · Interviews Scheduled:{' '}
                <strong>{appStats.interviewsScheduled ?? 0}</strong>
              </p>
              {upcomingCount > 0 ? (
                <div className="pt-1 space-y-1">
                  <p className="text-[11px] font-medium text-[var(--text-primary)] inline-flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-amber-500" />
                    Next: {upcomingSchedules[0]?.title || upcomingDeadlines[0]?.companyName}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {formatInUserTimezone(
                      upcomingSchedules[0]?.scheduledAt || upcomingDeadlines[0]?.dueAt,
                      timezone,
                      true
                    )}
                  </p>
                </div>
              ) : (
                <p className="text-[11px] text-[var(--text-muted)] pt-1">
                  No upcoming application deadlines or interviews scheduled.
                </p>
              )}
            </div>
            <Link to="/applications" className="text-[11px] font-semibold text-[var(--accent-primary)] hover:underline">
              Open Control Center →
            </Link>
          </div>

          {/* 2. Recent External Interview Debriefs */}
          <div className="p-3.5 rounded-md border border-[var(--border-color)] bg-[var(--surface-subtle)] space-y-2.5 flex flex-col justify-between">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  Recent Debriefs
                </span>
                <span className="font-mono text-[var(--text-muted)]">{recentDebriefs.length} recent</span>
              </div>
              {recentDebriefs.length === 0 ? (
                <p className="text-[11px] text-[var(--text-muted)]">
                  Record external interview rounds to uncover missed concepts and follow-ups.
                </p>
              ) : (
                <ul className="space-y-1">
                  {recentDebriefs.slice(0, 2).map((d) => (
                    <li key={d._id} className="truncate text-[11px] text-[var(--text-secondary)]">
                      <Link to={`/debriefs?id=${d._id}`} className="hover:text-[var(--text-primary)] hover:underline">
                        • {d.companyName} ({d.jobRole}) — R{d.roundNumber}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <Link to="/debriefs" className="text-[11px] font-semibold text-[var(--accent-primary)] hover:underline">
              Record / Review Debriefs →
            </Link>
          </div>

          {/* 3. Active Learning Plans & Due Reviews */}
          <div className="p-3.5 rounded-md border border-[var(--border-color)] bg-[var(--surface-subtle)] space-y-2.5 flex flex-col justify-between">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  Skill Recovery
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--text-primary)]">
                  <Flame className="w-3 h-3 text-amber-500" />
                  {learnStats.learningStreak ?? 0}d streak
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Active Plans: <strong>{learnStats.activeLearningPlans ?? 0}</strong> · Pending Tasks:{' '}
                <strong>{learnStats.pendingActivities ?? 0}</strong>
              </p>
              {dueReviews.length > 0 ? (
                <p className="text-[11px] text-amber-700 dark:text-amber-300 truncate">
                  Next Review: {dueReviews[0].skillName} ({formatInUserTimezone(dueReviews[0].dueAt, timezone)})
                </p>
              ) : skillsUnderDev.length > 0 ? (
                <p className="text-[11px] text-[var(--text-muted)] truncate">
                  Practicing: {skillsUnderDev.map((s) => s.skillName).slice(0, 2).join(', ')}
                </p>
              ) : (
                <p className="text-[11px] text-[var(--text-muted)]">
                  Convert mock or debrief gaps into structured microlearning.
                </p>
              )}
            </div>
            <Link to="/learning" className="text-[11px] font-semibold text-[var(--accent-primary)] hover:underline">
              Open Learning Planner →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
