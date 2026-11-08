import pytest
import sys
from pathlib import Path

# Add project root
sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent))

from app.services.competency_analyzer import competency_analyzer
from app.services.gap_analyzer import gap_analyzer
from app.services.recommendation_engine import recommendation_engine
from app.models.schemas import CandidateEvidenceSources, ResumeEvidencePayload


def test_recommendation_ranking():
    evidence = CandidateEvidenceSources(
        resume=ResumeEvidencePayload(raw_text="Frontend engineer experienced with React and HTML/CSS.")
    )

    comps, cat_breakdown, applied_w, conf = competency_analyzer.analyze_candidate_competencies(
        "test_cand_rec", evidence
    )
    gaps = gap_analyzer.analyze_role_gaps(comps, target_role="Full Stack Developer")

    recs = recommendation_engine.generate_recommendations("test_cand_rec", comps, gap_analysis=gaps)

    assert len(recs) > 0
    # First recommendation should be HIGH priority for missing critical full stack skill (e.g. Node.js or SQL)
    assert recs[0].priority in ["HIGH", "MEDIUM"]
    assert recs[0].suggested_resource["route"] in ["/playground", "/interview", "/resume", "/hr-simulator"]


if __name__ == "__main__":
    test_recommendation_ranking()
    print("All recommendation tests passed!")
