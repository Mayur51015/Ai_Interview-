-- ========================================================================
-- Migration: 009_allow_nullable_experience_years.sql
-- Description: Allows NULL in user_profiles.years_of_experience.
--              Distinguishes unknown/legacy experience (NULL) from genuine
--              Freshers with 0 years of experience (0).
-- ========================================================================

ALTER TABLE user_profiles
  MODIFY COLUMN years_of_experience INT NULL DEFAULT NULL;

-- Reconcile unclassified legacy rows: if track and level are UNSPECIFIED and years = 0, convert to NULL
UPDATE user_profiles
SET years_of_experience = NULL
WHERE career_track = 'UNSPECIFIED'
  AND experience_level = 'UNSPECIFIED'
  AND years_of_experience = 0;
