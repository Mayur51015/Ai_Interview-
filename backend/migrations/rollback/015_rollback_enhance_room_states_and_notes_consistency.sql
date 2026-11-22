-- ========================================================================
-- Rollback: 015_rollback_enhance_room_states_and_notes_consistency.sql
-- Description: Removes session_notes, sync status, and extension tracking
--              columns from live_room_states.
-- ========================================================================

ALTER TABLE live_room_states
DROP COLUMN IF EXISTS extension_minutes,
DROP COLUMN IF EXISTS session_notes,
DROP COLUMN IF EXISTS notes_sync_status,
DROP COLUMN IF EXISTS notes_version;

DELETE FROM schema_migrations WHERE migration_name = '015_enhance_room_states_and_notes_consistency.sql';
