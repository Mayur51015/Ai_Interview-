-- ========================================================================
-- Rollback Migration: 010_rollback_current_status_and_custom_role.sql
-- Description: Drops custom_role_title and current_status from user_profiles.
-- ========================================================================

ALTER TABLE user_profiles
  DROP COLUMN custom_role_title,
  DROP COLUMN current_status;

DELETE FROM schema_migrations WHERE migration_name = '010_add_current_status_and_custom_role.sql';
