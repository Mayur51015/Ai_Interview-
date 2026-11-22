-- ========================================================================
-- Rollback Migration: 008_rollback_candidate_profile_taxonomy.sql
-- Description: Reverts changes made by 008_add_candidate_profile_taxonomy.sql.
-- ========================================================================

ALTER TABLE user_profiles
  DROP INDEX idx_user_profiles_track_exp,
  DROP INDEX idx_user_profiles_target_role,
  DROP COLUMN career_track,
  DROP COLUMN experience_level,
  DROP COLUMN years_of_experience,
  DROP COLUMN target_role_id,
  DROP COLUMN target_role,
  DROP COLUMN functional_domain,
  DROP COLUMN onboarding_status;

DELETE FROM schema_migrations WHERE migration_name = '008_add_candidate_profile_taxonomy.sql';
