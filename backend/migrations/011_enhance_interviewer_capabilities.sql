-- ========================================================================
-- Migration: 011_enhance_interviewer_capabilities.sql
-- Description: Enhances expert interviewer profiles and availability for Phase 6.1
--              Includes career_track, job_families, canonical modalities,
--              education_certifications, verification_documents, notice windows,
--              break periods, and expanded verification_status enum ('applicant').
-- ========================================================================

-- 1. Modify verification_status ENUM to include 'applicant'
ALTER TABLE interviewer_profiles 
  MODIFY COLUMN verification_status ENUM('applicant', 'pending', 'verified', 'rejected', 'suspended') NOT NULL DEFAULT 'applicant';

-- 2. Add profile metadata columns to interviewer_profiles
ALTER TABLE interviewer_profiles
  ADD COLUMN career_track ENUM('TECHNICAL', 'NON_TECHNICAL') NOT NULL DEFAULT 'TECHNICAL' AFTER experience_years,
  ADD COLUMN job_families JSON NULL AFTER career_track,
  ADD COLUMN modalities JSON NULL AFTER interview_categories,
  ADD COLUMN education_certifications JSON NULL AFTER preferred_languages,
  ADD COLUMN verification_documents JSON NULL AFTER portfolio_url,
  ADD COLUMN min_notice_hours INT NOT NULL DEFAULT 24 AFTER availability_status,
  ADD COLUMN max_horizon_days INT NOT NULL DEFAULT 14 AFTER min_notice_hours,
  ADD INDEX idx_interviewer_track (career_track);

-- 3. Add break periods and notice overrides to interviewer_availability
ALTER TABLE interviewer_availability
  ADD COLUMN break_start_time TIME NULL AFTER end_time,
  ADD COLUMN break_end_time TIME NULL AFTER break_start_time,
  ADD COLUMN min_notice_hours INT NULL AFTER timezone,
  ADD COLUMN max_horizon_days INT NULL AFTER min_notice_hours;
