import uuid
from datetime import datetime
from typing import Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Header, status

from ..config import settings
from ..models.schemas import (
    ExtractSkillsRequest,
    ExtractSkillsResponse,
    SemanticMatchRequest,
    SemanticMatchResponse,
    AnalyzeSkillsRequest,
    AnalyzeSkillsResponse,
    RecommendSkillsRequest,
    RecommendationItem,
    HealthResponse,
    CompetencyClassification,
    CompetencyItem,
)
from ..services.skill_normalizer import skill_normalizer
from ..services.skill_extractor import skill_extractor
from ..services.semantic_matcher import semantic_matcher
from ..services.competency_analyzer import competency_analyzer
from ..services.gap_analyzer import gap_analyzer
from ..services.recommendation_engine import recommendation_engine
from ..services.gemini_explainer import gemini_explainer

router = APIRouter()


def verify_service_token(x_internal_service_key: Optional[str] = Header(None)):
    """Verifies internal service-to-service shared secret between Node.js and FastAPI."""
    if not x_internal_service_key or x_internal_service_key != settings.INTERNAL_SERVICE_KEY:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unauthorized internal service access. Invalid or missing X-Internal-Service-Key.",
        )


@router.get("/health", response_model=HealthResponse)
def health_check():
    """Service health check & component inventory."""
    all_skills = skill_normalizer.list_all_skills()
    roles = gap_analyzer.list_available_roles()
    engine = "sentence-transformers" if semantic_matcher.model is not None else "tfidf-fallback"

    return HealthResponse(
        status="HEALTHY",
        service=settings.SERVICE_NAME,
        version=settings.SERVICE_VERSION,
        taxonomy_size=len(all_skills),
        roles_count=len(roles),
        embedding_model=settings.EMBEDDING_MODEL_NAME,
        embedding_engine=engine,
    )


@router.post("/skills/extract", response_model=ExtractSkillsResponse, dependencies=[Depends(verify_service_token)])
def extract_skills(request: ExtractSkillsRequest):
    """
    Extracts validated taxonomy skills from candidate text
    (e.g., resumes, project summaries, transcripts).
    """
    extracted = skill_extractor.extract_from_text(
        text=request.text,
        source_type=request.source_type,
        source_reference=request.source_reference,
    )
    return ExtractSkillsResponse(
        success=True,
        total_extracted=len(extracted),
        skills=extracted,
    )


@router.post("/skills/match", response_model=SemanticMatchResponse, dependencies=[Depends(verify_service_token)])
def semantic_match(request: SemanticMatchRequest):
    """
    Finds semantically similar skills from taxonomy using vector embeddings.
    """
    matches = semantic_matcher.match(
        query=request.query,
        top_k=request.top_k,
        threshold=request.threshold,
    )
    return SemanticMatchResponse(
        query=request.query,
        matches=matches,
    )


@router.get("/skills/roles", dependencies=[Depends(verify_service_token)])
def list_roles():
    """Lists supported job role profiles for gap comparison."""
    return {
        "success": True,
        "roles": gap_analyzer.list_available_roles(),
    }


@router.post("/skills/analyze", response_model=AnalyzeSkillsResponse, dependencies=[Depends(verify_service_token)])
async def analyze_skills(request: AnalyzeSkillsRequest):
    """
    Full multi-evidence competency analysis, role gap detection, and personalized recommendations.
    """
    target_role = request.target_role or "Full Stack Developer"

    # 1. Multi-source Competency Analysis
    competencies_map, category_breakdown, applied_weights, overall_conf = competency_analyzer.analyze_candidate_competencies(
        candidate_id=request.candidate_id,
        evidence_sources=request.evidence_sources,
        weight_overrides=request.weight_overrides,
    )

    # 2. Skill Gap Analysis vs Target Role
    gap_result = gap_analyzer.analyze_role_gaps(
        candidate_competencies=competencies_map,
        target_role=target_role,
    )

    # 3. Deterministic Recommendations
    recommendations = recommendation_engine.generate_recommendations(
        candidate_id=request.candidate_id,
        competencies=competencies_map,
        gap_analysis=gap_result,
    )

    # 4. Optional Natural Language Briefing
    explanation = None
    if request.generate_explanation:
        explanation = await gemini_explainer.generate_explanation(
            candidate_id=request.candidate_id,
            target_role=target_role,
            competencies=competencies_map,
            gap_analysis=gap_result,
            recommendations=recommendations,
        )

    # Group competencies by classification
    grouped_competencies = {
        "demonstrated": [c for c in competencies_map.values() if c.classification == CompetencyClassification.DEMONSTRATED],
        "developing": [c for c in competencies_map.values() if c.classification == CompetencyClassification.DEVELOPING],
        "needs_assessment": [c for c in competencies_map.values() if c.classification == CompetencyClassification.NEEDS_ASSESSMENT],
        "job_requirement_gaps": [
            CompetencyItem(
                skill_id=g.skill_id,
                canonical_name=g.canonical_name,
                category=g.category,
                classification=CompetencyClassification.JOB_REQUIREMENT_GAP,
                composite_proficiency=g.candidate_proficiency,
                confidence=g.confidence,
                supporting_evidence=[],
                missing_sources=["resume", "project", "coding", "tech_interview"],
                last_assessed=None,
            )
            for g in gap_result.skill_breakdown
            if g.match_status in ["GAP", "UNASSESSED"]
        ],
    }

    analysis_id = f"sk_anl_{uuid.uuid4().hex[:12]}"

    return AnalyzeSkillsResponse(
        success=True,
        candidate_id=request.candidate_id,
        analysis_id=analysis_id,
        target_role=target_role,
        role_alignment_score=gap_result.role_alignment_score,
        overall_confidence=overall_conf,
        competencies=grouped_competencies,
        category_breakdown=category_breakdown,
        gap_analysis=gap_result,
        recommendations=recommendations,
        explanation=explanation,
        evidence_weights_applied=applied_weights,
        disclaimer=settings.DISCLAIMER_TEXT,
        created_at=datetime.utcnow().isoformat(),
    )


@router.post("/skills/recommend", dependencies=[Depends(verify_service_token)])
def get_recommendations(request: RecommendSkillsRequest):
    """Generates actionable learning recommendations based on existing competencies."""
    # Rebuild map
    comp_map = {}
    for group in request.competencies.values():
        for item in group:
            comp_map[item.skill_id] = item

    recs = recommendation_engine.generate_recommendations(
        candidate_id=request.candidate_id,
        competencies=comp_map,
        gap_analysis=request.gap_analysis,
    )
    return {
        "success": True,
        "recommendations": recs,
    }
