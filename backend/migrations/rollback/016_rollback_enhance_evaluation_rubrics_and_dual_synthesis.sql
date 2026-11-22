-- ========================================================================
-- Rollback Migration: 016_rollback_enhance_evaluation_rubrics_and_dual_synthesis.sql
-- Description: Reverts Migration 016 changes from interviewer_evaluations table.
-- ========================================================================

ALTER TABLE interviewer_evaluations
DROP INDEX idx_eval_dual_report,
DROP COLUMN audit_override_at,
DROP COLUMN audit_override_by,
DROP COLUMN audit_override_notes,
DROP COLUMN dual_report_id,
DROP COLUMN rubric_type,
DROP COLUMN criteria_scores;
