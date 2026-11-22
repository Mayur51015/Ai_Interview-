-- ========================================================================
-- Rollback Migration: 013_rollback_add_live_session_notes.sql
-- ========================================================================

ALTER TABLE interviewer_bookings
DROP COLUMN IF EXISTS session_notes;

ALTER TABLE interview_requests
DROP COLUMN IF EXISTS recruiter_notes;
