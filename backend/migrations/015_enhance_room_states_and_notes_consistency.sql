-- ========================================================================
-- Migration: 015_enhance_room_states_and_notes_consistency.sql
-- Description: Adds session_notes mirror, sync status, versioning, and
--              server-authoritative timer extension tracking to live_room_states.
-- ========================================================================

ALTER TABLE live_room_states
ADD COLUMN extension_minutes INT NOT NULL DEFAULT 0 AFTER grace_expires_at,
ADD COLUMN session_notes TEXT NULL AFTER extension_minutes,
ADD COLUMN notes_sync_status ENUM('SYNCED', 'PENDING', 'FAILED') NOT NULL DEFAULT 'SYNCED' AFTER session_notes,
ADD COLUMN notes_version INT NOT NULL DEFAULT 1 AFTER notes_sync_status;
