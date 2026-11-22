-- ========================================================================
-- Rollback Migration: 011_rollback_enhance_interviewer_capabilities.sql
-- Description: Reverts changes made by 011_enhance_interviewer_capabilities.sql
--              while safely preserving all existing interviewer profile records.
-- ========================================================================

-- 1. Drop added columns from interviewer_availability
ALTER TABLE interviewer_availability
  DROP COLUMN break_start_time,
  DROP COLUMN break_end_time,
  DROP COLUMN min_notice_hours,
  DROP COLUMN max_horizon_days;

-- 2. Drop added columns and index from interviewer_profiles
ALTER TABLE interviewer_profiles
  DROP INDEX idx_interviewer_track,
  DROP COLUMN career_track,
  DROP COLUMN job_families,
  DROP COLUMN modalities,
  DROP COLUMN education_certifications,
  DROP COLUMN verification_documents,
  DROP COLUMN min_notice_hours,
  DROP COLUMN max_horizon_days;

-- 3. Revert verification_status ENUM back to original 4 values (updating any 'applicant' to 'pending')
UPDATE interviewer_profiles SET verification_status = 'pending' WHERE verification_status = 'applicant';
ALTER TABLE interviewer_profiles
  MODIFY COLUMN verification_status ENUM('pending', 'verified', 'rejected', 'suspended') NOT NULL DEFAULT 'pending';

-- 4. Delete record from schema_migrations
DELETE FROM schema_migrations WHERE migration_name = '011_enhance_interviewer_capabilities.sql';
