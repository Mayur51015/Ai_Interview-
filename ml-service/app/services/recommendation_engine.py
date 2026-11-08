from typing import List, Dict, Optional, Any
import uuid
from ..models.schemas import (
    CompetencyClassification,
    CompetencyItem,
    RoleGapAnalysis,
    RecommendationItem,
)
from .skill_normalizer import skill_normalizer


class RecommendationEngine:
    def __init__(self):
        pass

    def generate_recommendations(
        self,
        candidate_id: str,
        competencies: Dict[str, CompetencyItem],
        gap_analysis: Optional[RoleGapAnalysis] = None,
        max_recommendations: int = 6,
    ) -> List[RecommendationItem]:
        """
        Deterministically generates and ranks high-impact learning and preparation recommendations
        directly tied to existing MaVi platform modules.
        """
        recommendations: List[RecommendationItem] = []
        seen_skills = set()

        # 1. Address Critical & High Role Gaps
        if gap_analysis and gap_analysis.skill_breakdown:
            # Sort gaps by importance priority: CRITICAL > HIGH > MEDIUM > LOW
            importance_weight = {"CRITICAL": 4, "HIGH": 3, "MEDIUM": 2, "LOW": 1}
            sorted_gaps = sorted(
                [g for g in gap_analysis.skill_breakdown if g.match_status in ["GAP", "UNASSESSED", "PARTIAL"]],
                key=lambda x: (importance_weight.get(x.importance, 1), x.gap_distance),
                reverse=True,
            )

            for gap in sorted_gaps:
                if len(recommendations) >= max_recommendations:
                    break
                if gap.skill_id in seen_skills:
                    continue
                seen_skills.add(gap.skill_id)

                rec_id = f"rec_gap_{gap.skill_id}_{uuid.uuid4().hex[:6]}"
                action_type = "CODING_CHALLENGE" if gap.category in ["data_structures_algorithms", "programming_languages"] else "AI_MOCK_INTERVIEW"
                target_route = "/playground" if action_type == "CODING_CHALLENGE" else "/interview"

                rationale = (
                    f"'{gap.canonical_name}' is {gap.importance.lower()} for the {gap_analysis.role_title} role. "
                    f"Current verified proficiency is {int(gap.candidate_proficiency * 100)}% (target: {int(gap.required_proficiency * 100)}%)."
                )

                title = f"Strengthen {gap.canonical_name} via {action_type.replace('_', ' ').title()}"

                recommendations.append(
                    RecommendationItem(
                        id=rec_id,
                        title=title,
                        category="Role Alignment",
                        priority="HIGH" if gap.importance in ["CRITICAL", "HIGH"] else "MEDIUM",
                        action_type=action_type,
                        target_skill=gap.canonical_name,
                        rationale=rationale,
                        suggested_resource={
                            "type": action_type,
                            "route": target_route,
                            "topic": gap.canonical_name,
                            "role": gap_analysis.role_title,
                        },
                    )
                )

        # 2. Reassessment for Developing Skills
        developing_skills = [c for c in competencies.values() if c.classification == CompetencyClassification.DEVELOPING]
        for dev in developing_skills:
            if len(recommendations) >= max_recommendations:
                break
            if dev.skill_id in seen_skills:
                continue
            seen_skills.add(dev.skill_id)

            rec_id = f"rec_dev_{dev.skill_id}_{uuid.uuid4().hex[:6]}"
            recommendations.append(
                RecommendationItem(
                    id=rec_id,
                    title=f"Validate Developing Skill: {dev.canonical_name}",
                    category="Competency Validation",
                    priority="MEDIUM",
                    action_type="VERIFICATION_TEST",
                    target_skill=dev.canonical_name,
                    rationale=f"You have demonstrated foundational knowledge in {dev.canonical_name} ({int(dev.composite_proficiency * 100)}%). A technical mock or coding test will elevate this to Demonstrated status.",
                    suggested_resource={
                        "type": "AI_MOCK_INTERVIEW",
                        "route": "/interview",
                        "topic": dev.canonical_name,
                    },
                )
            )

        # 3. Resume Evidence Enhancement if resume claims lack project/interview evidence
        needs_assessment = [c for c in competencies.values() if c.classification == CompetencyClassification.NEEDS_ASSESSMENT]
        for top_unassessed in needs_assessment:
            if len(recommendations) >= max_recommendations:
                break
            if top_unassessed.skill_id in seen_skills:
                continue
            seen_skills.add(top_unassessed.skill_id)

            rec_id = f"rec_assess_{top_unassessed.skill_id}_{uuid.uuid4().hex[:6]}"
            recommendations.append(
                RecommendationItem(
                    id=rec_id,
                    title=f"Add Quantifiable Evidence for {top_unassessed.canonical_name}",
                    category="Resume Intelligence",
                    priority="LOW",
                    action_type="RESUME_ENHANCEMENT",
                    target_skill=top_unassessed.canonical_name,
                    rationale=f"{top_unassessed.canonical_name} appears in your profile but lacks verified assessment data. Incorporate project metrics and run an ATS audit.",
                    suggested_resource={
                        "type": "RESUME_AUDIT",
                        "route": "/resume",
                        "action": "Upload Updated Version",
                    },
                )
            )
            break

        # 4. Behavioral & Soft Skills STAR Preparation
        if "comm_star_behavioral" not in seen_skills and len(recommendations) < max_recommendations:
            recommendations.append(
                RecommendationItem(
                    id=f"rec_hr_star_{uuid.uuid4().hex[:6]}",
                    title="Practice Behavioral STAR Method Scenarios",
                    category="Behavioral Preparedness",
                    priority="LOW",
                    action_type="HR_SIMULATOR",
                    target_skill="Technical Communication",
                    rationale="Hiring teams evaluate how effectively you articulate technical trade-offs, conflict resolution, and project leadership using the STAR framework.",
                    suggested_resource={
                        "type": "HR_SIMULATOR",
                        "route": "/hr-simulator",
                        "action": "Start STAR Simulation",
                    },
                )
            )

        return recommendations[:max_recommendations]


recommendation_engine = RecommendationEngine()
