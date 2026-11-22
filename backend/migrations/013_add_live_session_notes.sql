-- ========================================================================
-- Migration: 013_add_live_session_notes.sql
-- Description: Adds session_notes to interviewer_bookings and recruiter_notes
--              to interview_requests for real-time private in-room scratchpads.
-- ========================================================================

ALTER TABLE interviewer_bookings
ADD COLUMN session_notes TEXT NULL AFTER preparation_notes;

ALTER TABLE interview_requests
ADD COLUMN recruiter_notes TEXT NULL AFTER notes;
