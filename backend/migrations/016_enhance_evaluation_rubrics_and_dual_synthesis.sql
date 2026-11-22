-- ========================================================================
-- Migration: 016_enhance_evaluation_rubrics_and_dual_synthesis.sql
-- Description: Adds criteria_scores, rubric_type, dual_report_id, and
--              audit override tracking to interviewer_evaluations table.
-- Phase 6.4: Human Scorecard Submission & Dual-Evaluation Report Synthesis
-- ========================================================================

ALTER TABLE interviewer_evaluations
ADD COLUMN criteria_scores JSON NULL AFTER confidence_score,
ADD COLUMN rubric_type VARCHAR(64) NULL AFTER criteria_scores,
ADD COLUMN dual_report_id VARCHAR(64) NULL AFTER is_locked,
ADD COLUMN audit_override_notes TEXT NULL AFTER dual_report_id,
ADD COLUMN audit_override_by VARCHAR(36) NULL AFTER audit_override_notes,
ADD COLUMN audit_override_at TIMESTAMP NULL AFTER audit_override_by,
ADD INDEX idx_eval_dual_report (dual_report_id);
