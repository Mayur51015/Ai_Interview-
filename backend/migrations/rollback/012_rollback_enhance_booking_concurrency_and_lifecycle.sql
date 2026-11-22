-- ========================================================================
-- Rollback Migration: 012_rollback_enhance_booking_concurrency_and_lifecycle.sql
-- Description: Reverts Migration 012 changes on interviewer_bookings
-- ========================================================================

ALTER TABLE interviewer_bookings
  DROP INDEX idx_candidate_schedule,
  DROP INDEX idx_booking_concurrency,
  DROP COLUMN no_show_reason,
  DROP COLUMN no_show_party,
  DROP COLUMN reschedule_requested_by;
