import json
from typing import Dict, List, Optional, Tuple
from pathlib import Path
from ..config import settings
from ..models.schemas import (
    CompetencyClassification,
    CompetencyItem,
    RoleGapAnalysis,
    RoleSkillRequirementGap,
)
from .skill_normalizer import skill_normalizer, SkillNormalizer


class GapAnalyzer:
    def __init__(self, roles_path: Optional[Path] = None, normalizer: Optional[SkillNormalizer] = None):
        self.roles_path = roles_path or (settings.DATA_DIR / "job_role_profiles.json")
        self.normalizer = normalizer or skill_normalizer
        self.role_profiles: Dict[str, dict] = {}
        self._load_roles()

    def _load_roles(self):
        if self.roles_path.exists():
            with open(self.roles_path, "r", encoding="utf-8") as f:
                data = json.load(f)
                for role in data.get("roles", []):
                    self.role_profiles[role["role_id"]] = role
                    # Also map title lowercase for easy lookup
                    self.role_profiles[role["title"].lower().strip()] = role

    def get_role_profile(self, role_identifier: str) -> Optional[dict]:
        if not role_identifier:
            return None
        cleaned = role_identifier.lower().strip()
        # Direct key lookup
        if cleaned in self.role_profiles:
            return self.role_profiles[cleaned]
        # Search by partial title
        for key, role in self.role_profiles.items():
            if cleaned in role.get("title", "").lower():
                return role
        # Default fallback to Full Stack Developer if unknown
        return self.role_profiles.get("role_full_stack_developer")

    def list_available_roles(self) -> List[dict]:
        seen_ids = set()
        roles = []
        for role in self.role_profiles.values():
            if role["role_id"] not in seen_ids:
                seen_ids.add(role["role_id"])
                roles.append({
                    "role_id": role["role_id"],
                    "title": role["title"],
                    "description": role["description"],
                    "required_skills_count": len(role.get("required_skills", [])),
                    "recommended_skills_count": len(role.get("recommended_skills", [])),
                })
        return roles

    def analyze_role_gaps(
        self,
        candidate_competencies: Dict[str, CompetencyItem],
        target_role: str = "Full Stack Developer",
    ) -> RoleGapAnalysis:
        """
        Calculates gap distance, status, alignment score, and suggested next assessments
        between candidate's current evidence and target role requirements.
        """
        role = self.get_role_profile(target_role)
        if not role:
            # Fallback to software engineer or first available profile
            role = self.role_profiles.get("role_software_engineer") or (
                list(self.role_profiles.values())[0] if self.role_profiles else {
                    "role_id": "role_software_engineer",
                    "title": "Software Engineer",
                    "required_skills": [],
                    "recommended_skills": []
                }
            )

        required_specs = role.get("required_skills", [])
        recommended_specs = role.get("recommended_skills", [])
        all_specs = required_specs + recommended_specs

        skill_gaps: List[RoleSkillRequirementGap] = []
        met_count = 0
        gap_count = 0
        unassessed_count = 0

        weighted_alignment_numerator = 0.0
        weighted_alignment_denominator = 0.0
        evidence_present_count = 0

        for req in all_specs:
            s_id = req["skill_id"]
            min_prof = req["min_proficiency"]
            importance = req["importance"]
            weight = req.get("weight", 1.0)
            skill_def = self.normalizer.get_skill_by_id(s_id)
            canonical_name = skill_def.canonical_name if skill_def else s_id
            category = skill_def.category if skill_def else "general"

            comp = candidate_competencies.get(s_id)

            if comp:
                evidence_present_count += 1
                candidate_prof = comp.composite_proficiency
                conf = comp.confidence

                gap_dist = max(0.0, round(min_prof - candidate_prof, 2))
                if gap_dist == 0.0:
                    match_status = "MET"
                    met_count += 1
                elif candidate_prof >= 0.40:
                    match_status = "PARTIAL"
                    gap_count += 1
                else:
                    match_status = "GAP"
                    gap_count += 1

                # Contribution to role alignment
                # Cap ratio at 1.0 so surplus in one skill doesn't inflate alignment falsely
                proficiency_ratio = min(1.0, candidate_prof / min_prof) if min_prof > 0 else 1.0
                weighted_alignment_numerator += proficiency_ratio * weight * conf
                weighted_alignment_denominator += weight * conf

                suggested = self._suggest_next_step(s_id, category, match_status, comp.missing_sources)

            else:
                # Skill is in role requirement but completely unassessed in candidate profile
                candidate_prof = 0.0
                conf = 0.0
                gap_dist = min_prof
                match_status = "UNASSESSED"
                unassessed_count += 1

                # Penalizes alignment score denominator
                weighted_alignment_denominator += weight * 0.5
                suggested = self._suggest_next_step(s_id, category, match_status, ["resume", "coding", "tech_interview"])

            gap_item = RoleSkillRequirementGap(
                skill_id=s_id,
                canonical_name=canonical_name,
                category=category,
                importance=importance,
                required_proficiency=min_prof,
                candidate_proficiency=candidate_prof,
                gap_distance=gap_dist,
                match_status=match_status,
                confidence=conf,
                suggested_assessment=suggested,
            )
            skill_gaps.append(gap_item)

        # Sufficient evidence threshold: candidate must have at least 2 distinct assessed skills
        sufficient_evidence = evidence_present_count >= 2

        if sufficient_evidence and weighted_alignment_denominator > 0:
            raw_alignment = (weighted_alignment_numerator / weighted_alignment_denominator) * 100.0
            # Calibrated alignment score between 0 and 100
            role_alignment_score = round(min(100.0, max(0.0, raw_alignment)), 1)
        else:
            role_alignment_score = None

        return RoleGapAnalysis(
            role_id=role["role_id"],
            role_title=role["title"],
            role_alignment_score=role_alignment_score,
            sufficient_evidence_for_score=sufficient_evidence,
            total_required_skills=len(all_specs),
            met_skills_count=met_count,
            gap_skills_count=gap_count,
            unassessed_skills_count=unassessed_count,
            skill_breakdown=skill_gaps,
        )

    def _suggest_next_step(self, skill_id: str, category: str, status: str, missing_sources: List[str]) -> str:
        """Determines the most impactful practical assessment on the MaVi platform."""
        if "coding" in missing_sources or category in ["data_structures_algorithms", "programming_languages"]:
            return "Practice technical problem solving in AI Technical Mock Interview"
        if "tech_interview" in missing_sources or category in ["system_design", "backend_development", "cloud_computing"]:
            return "Practice an AI Technical Mock Interview session"
        if "project" in missing_sources:
            return "Showcase practical hands-on implementation in a portfolio project"
        if status == "PARTIAL":
            return "Review advanced concepts and attempt a targeted reassessment"
        return "Complete technical interview evaluation to establish verified proficiency"


gap_analyzer = GapAnalyzer()
