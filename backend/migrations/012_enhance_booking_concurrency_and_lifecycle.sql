-- ========================================================================
-- Migration: 012_enhance_booking_concurrency_and_lifecycle.sql
-- Description: Enhances booking state machine, concurrency indexing, and 
--              reschedule/no-show auditing for Phase 6.2
-- ========================================================================

ALTER TABLE interviewer_bookings
  ADD COLUMN reschedule_requested_by VARCHAR(36) NULL AFTER reschedule_notes,
  ADD COLUMN no_show_party ENUM('candidate', 'interviewer', 'both') NULL AFTER completed_at,
  ADD COLUMN no_show_reason TEXT NULL AFTER no_show_party,
  ADD INDEX idx_booking_concurrency (interviewer_id, scheduled_date, status),
  ADD INDEX idx_candidate_schedule (candidate_id, scheduled_date, status);
