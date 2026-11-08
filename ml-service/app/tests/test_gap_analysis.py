import pytest
import sys
from pathlib import Path

# Add project root
sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent))

from app.services.competency_analyzer import competency_analyzer
from app.services.gap_analyzer import gap_analyzer
from app.models.schemas import (
    CandidateEvidenceSources,
    ResumeEvidencePayload,
    CodingAssessmentPayload,
    CompetencyClassification,
)


def test_gap_analysis_sufficient_evidence():
    evidence = CandidateEvidenceSources(
        resume=ResumeEvidencePayload(raw_text="Experienced in JavaScript, React, and Node.js"),
        coding_assessments=[
            CodingAssessmentPayload(language="JavaScript", score=90.0, passed_tests=10, total_tests=10)
        ],
    )

    comps, cat_breakdown, applied_w, conf = competency_analyzer.analyze_candidate_competencies(
        "test_cand_1", evidence
    )
    gaps = gap_analyzer.analyze_role_gaps(comps, target_role="Full Stack Developer")

    assert gaps.role_alignment_score is not None
    assert gaps.sufficient_evidence_for_score is True
    assert gaps.met_skills_count >= 1

    # Check that required skills not in candidate profile are flagged as GAP or UNASSESSED
    gap_ids = [g.skill_id for g in gaps.skill_breakdown if g.match_status in ["GAP", "UNASSESSED"]]
    assert "db_postgresql" in gap_ids


def test_gap_analysis_insufficient_evidence():
    # Empty candidate profile
    empty_evidence = CandidateEvidenceSources()
    comps, cat_breakdown, applied_w, conf = competency_analyzer.analyze_candidate_competencies(
        "test_cand_empty", empty_evidence
    )
    gaps = gap_analyzer.analyze_role_gaps(comps, target_role="Full Stack Developer")

    # When no skills are assessed, role_alignment_score must be None
    assert gaps.role_alignment_score is None
    assert gaps.sufficient_evidence_for_score is False
    assert gaps.unassessed_skills_count > 0


if __name__ == "__main__":
    test_gap_analysis_sufficient_evidence()
    test_gap_analysis_insufficient_evidence()
    print("All gap analysis tests passed!")
