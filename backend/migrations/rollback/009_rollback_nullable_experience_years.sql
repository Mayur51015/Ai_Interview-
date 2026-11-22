-- ========================================================================
-- Rollback Migration: 009_rollback_nullable_experience_years.sql
-- Description: Reverts nullable years_of_experience back to NOT NULL DEFAULT 0.
-- ========================================================================

UPDATE user_profiles
SET years_of_experience = 0
WHERE years_of_experience IS NULL;

ALTER TABLE user_profiles
  MODIFY COLUMN years_of_experience INT NOT NULL DEFAULT 0;

DELETE FROM schema_migrations WHERE migration_name = '009_allow_nullable_experience_years.sql';
