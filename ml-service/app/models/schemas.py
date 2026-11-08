from typing import List, Dict, Any, Optional
from pydantic import BaseModel, Field, model_validator
from enum import Enum
from datetime import datetime


class CompetencyClassification(str, Enum):
    DEMONSTRATED = "DEMONSTRATED"
    DEVELOPING = "DEVELOPING"
    NEEDS_ASSESSMENT = "NEEDS_ASSESSMENT"
    JOB_REQUIREMENT_GAP = "JOB_REQUIREMENT_GAP"


class EvidenceSourceType(str, Enum):
    RESUME = "resume"
    PROJECT = "project"
    CODING_ASSESSMENT = "coding_assessment"
    TECHNICAL_INTERVIEW = "technical_interview"
    HUMAN_INTERVIEW = "human_interview"


class SkillEvidenceItem(BaseModel):
    source_type: EvidenceSourceType
    source_reference: Optional[str] = None
    evidence_summary: str
    proficiency_score: float = Field(..., ge=0.0, le=1.0)
    confidence: float = Field(..., ge=0.0, le=1.0)
    recency_date: Optional[str] = None


class ExtractedSkill(BaseModel):
    skill_id: str
    canonical_name: str
    category: str
    original_text: str
    source_type: EvidenceSourceType
    source_reference: Optional[str] = None
    evidence_summary: str
    extraction_confidence: float = Field(..., ge=0.0, le=1.0)
    timestamp: str = Field(default_factory=lambda: datetime.utcnow().isoformat())


class ExtractSkillsRequest(BaseModel):
    text: str
    source_type: EvidenceSourceType = EvidenceSourceType.RESUME
    source_reference: Optional[str] = None
    target_role: Optional[str] = None


class ExtractSkillsResponse(BaseModel):
    success: bool = True
    total_extracted: int
    skills: List[ExtractedSkill]


class SemanticMatch(BaseModel):
    skill_id: str
    canonical_name: str
    category: str
    similarity_score: float
    matched_term: str


class SemanticMatchRequest(BaseModel):
    query: str
    top_k: int = 5
    threshold: float = 0.5


class SemanticMatchResponse(BaseModel):
    query: str
    matches: List[SemanticMatch]


class ResumeEvidencePayload(BaseModel):
    raw_text: Optional[str] = None
    extracted_skills: Optional[List[str]] = None
    experience_highlights: Optional[List[str]] = None
    ats_score: Optional[float] = None
    file_name: Optional[str] = None


class ProjectEvidencePayload(BaseModel):
    title: Optional[str] = None
    project_title: Optional[str] = None
    technologies: List[str] = Field(default_factory=list)
    description: Optional[str] = None
    metrics: Optional[str] = None

    @model_validator(mode="before")
    @classmethod
    def populate_title(cls, values: Any) -> Any:
        if isinstance(values, dict):
            t = values.get("title") or values.get("project_title") or "Portfolio Project"
            values["title"] = t
            values["project_title"] = t
        return values


class CodingAssessmentPayload(BaseModel):
    submission_id: Optional[str] = None
    problem_title: Optional[str] = None
    language: str
    score: float = Field(..., ge=0.0, le=100.0)
    passed_tests: Optional[int] = None
    total_tests: Optional[int] = None
    runtime_ms: Optional[float] = None
    attempted_at: Optional[str] = None


class TechnicalInterviewPayload(BaseModel):
    interview_id: Optional[str] = None
    topic_or_category: str
    overall_score: float = Field(..., ge=0.0, le=100.0)
    feedback_notes: Optional[str] = None
    evaluated_skills: Optional[List[str]] = None
    date: Optional[str] = None


class HumanInterviewerPayload(BaseModel):
    booking_id: Optional[str] = None
    interviewer_name: Optional[str] = None
    technical_depth_score: Optional[float] = Field(None, ge=0.0, le=100.0)
    problem_solving_score: Optional[float] = Field(None, ge=0.0, le=100.0)
    strengths: Optional[List[str]] = None
    growth_areas: Optional[List[str]] = None
    verified_skills: Optional[List[str]] = None


class CandidateEvidenceSources(BaseModel):
    resume: Optional[ResumeEvidencePayload] = None
    projects: Optional[List[ProjectEvidencePayload]] = None
    coding_assessments: Optional[List[CodingAssessmentPayload]] = None
    coding_submissions: Optional[List[CodingAssessmentPayload]] = None
    technical_interviews: Optional[List[TechnicalInterviewPayload]] = None
    human_interviews: Optional[List[HumanInterviewerPayload]] = None

    @model_validator(mode="before")
    @classmethod
    def sync_coding_fields(cls, values: Any) -> Any:
        if isinstance(values, dict):
            ca = values.get("coding_assessments") or values.get("coding_submissions")
            if ca is not None:
                values["coding_assessments"] = ca
                values["coding_submissions"] = ca
        return values


class CompetencyItem(BaseModel):
    skill_id: str
    canonical_name: str
    category: str
    classification: CompetencyClassification
    composite_proficiency: float = Field(..., ge=0.0, le=1.0)
    confidence: float = Field(..., ge=0.0, le=1.0)
    supporting_evidence: List[SkillEvidenceItem]
    missing_sources: List[str]
    last_assessed: Optional[str] = None


class CategorySummary(BaseModel):
    category_id: str
    category_label: str
    total_skills: int
    demonstrated_count: int
    developing_count: int
    needs_assessment_count: int
    average_proficiency: float


class RoleSkillRequirementGap(BaseModel):
    skill_id: str
    canonical_name: str
    category: str
    importance: str
    required_proficiency: float
    candidate_proficiency: float
    gap_distance: float
    match_status: str
    confidence: float
    suggested_assessment: str


class RoleGapAnalysis(BaseModel):
    role_id: str
    role_title: str
    role_alignment_score: Optional[float]
    sufficient_evidence_for_score: bool
    total_required_skills: int
    met_skills_count: int
    gap_skills_count: int
    unassessed_skills_count: int
    skill_breakdown: List[RoleSkillRequirementGap]


class RecommendationItem(BaseModel):
    id: str
    title: str
    category: str
    priority: str
    action_type: str
    target_skill: str
    rationale: str
    suggested_resource: Dict[str, Any]


class AnalyzeSkillsRequest(BaseModel):
    candidate_id: str
    target_role: Optional[str] = "Full Stack Developer"
    evidence_sources: CandidateEvidenceSources
    weight_overrides: Optional[Dict[str, float]] = None
    generate_explanation: bool = True


class AnalyzeSkillsResponse(BaseModel):
    success: bool = True
    candidate_id: str
    analysis_id: str
    target_role: str
    role_alignment_score: Optional[float] = None
    overall_confidence: float
    competencies: Dict[str, List[CompetencyItem]]
    category_breakdown: Dict[str, CategorySummary]
    gap_analysis: Optional[RoleGapAnalysis] = None
    recommendations: List[RecommendationItem] = []
    explanation: Optional[str] = None
    evidence_weights_applied: Dict[str, float]
    disclaimer: str
    created_at: str


class RecommendSkillsRequest(BaseModel):
    candidate_id: str
    target_role: str
    competencies: Dict[str, List[CompetencyItem]]
    gap_analysis: Optional[RoleGapAnalysis] = None


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str
    taxonomy_size: int
    roles_count: int
    embedding_model: str
    embedding_engine: str
