-- ========================================================================
-- Migration: 010_add_current_status_and_custom_role.sql
-- Description: Extends user_profiles with custom_role_title and current_status.
--              Enables explicit persistence of custom role titles and candidate
--              professional statuses without data loss.
-- Scope: Strictly additive. Nullable fields with NULL defaults.
-- ========================================================================

ALTER TABLE user_profiles
  ADD COLUMN custom_role_title VARCHAR(150) NULL DEFAULT NULL AFTER target_role,
  ADD COLUMN current_status VARCHAR(100) NULL DEFAULT NULL AFTER functional_domain;
