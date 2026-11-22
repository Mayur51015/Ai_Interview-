-- ========================================================================
-- Migration: 008_add_candidate_profile_taxonomy.sql
-- Description: Extends user_profiles with canonical career track, experience level,
--              years of experience, target role, and onboarding status.
-- Scope: Strictly additive. Legacy records default to 'UNSPECIFIED' and 'pending'.
-- ========================================================================

ALTER TABLE user_profiles
  ADD COLUMN career_track VARCHAR(32) NOT NULL DEFAULT 'UNSPECIFIED',
  ADD COLUMN experience_level VARCHAR(32) NOT NULL DEFAULT 'UNSPECIFIED',
  ADD COLUMN years_of_experience INT NOT NULL DEFAULT 0,
  ADD COLUMN target_role_id VARCHAR(64) NULL,
  ADD COLUMN target_role VARCHAR(100) NULL,
  ADD COLUMN functional_domain VARCHAR(100) NULL,
  ADD COLUMN onboarding_status VARCHAR(20) NOT NULL DEFAULT 'pending',
  ADD INDEX idx_user_profiles_track_exp (career_track, experience_level),
  ADD INDEX idx_user_profiles_target_role (target_role_id);
