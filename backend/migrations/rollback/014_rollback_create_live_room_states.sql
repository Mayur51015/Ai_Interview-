-- ========================================================================
-- Rollback: 014_rollback_create_live_room_states.sql
-- Description: Drops live_room_states table and removes migration record.
-- ========================================================================

DROP TABLE IF EXISTS live_room_states;
DELETE FROM schema_migrations WHERE migration_name = '014_create_live_room_states.sql';
