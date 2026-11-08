import os
import json
import logging
from typing import Dict, List, Optional
import httpx
from ..config import settings
from ..models.schemas import CompetencyItem, RoleGapAnalysis, RecommendationItem

logger = logging.getLogger("gemini_explainer")


class GeminiExplainer:
    def __init__(self, api_key: Optional[str] = None):
        self.api_key = api_key or settings.GEMINI_API_KEY
        self.api_url = settings.GEMINI_API_URL

    async def generate_explanation(
        self,
        candidate_id: str,
        target_role: str,
        competencies: Dict[str, CompetencyItem],
        gap_analysis: Optional[RoleGapAnalysis],
        recommendations: List[RecommendationItem],
    ) -> str:
        """
        Synthesizes a cohesive, professional natural-language briefing
        strictly based on validated evidence without hallucination.
        """
        demonstrated = [c.canonical_name for c in competencies.values() if c.classification.value == "DEMONSTRATED"]
        developing = [c.canonical_name for c in competencies.values() if c.classification.value == "DEVELOPING"]
        gaps = [g.canonical_name for g in (gap_analysis.skill_breakdown if gap_analysis else []) if g.match_status in ["GAP", "UNASSESSED"]]

        # 1. Deterministic Fallback Template
        fallback_briefing = (
            f"Candidate Competency Briefing for '{target_role}':\n"
            f"• Verified Demonstrated Strengths ({len(demonstrated)}): {', '.join(demonstrated[:6]) if demonstrated else 'No verified demonstrated competencies yet'}.\n"
            f"• Developing Domains ({len(developing)}): {', '.join(developing[:6]) if developing else 'None currently flagged as developing'}.\n"
            f"• Priority Skill Gaps ({len(gaps)}): {', '.join(gaps[:5]) if gaps else 'No critical skill gaps identified'}.\n"
            f"• Suggested Next Action: {recommendations[0].title if recommendations else 'Complete an interview or coding benchmark to build your profile.'}"
        )

        if not self.api_key:
            return fallback_briefing

        # 2. Call Gemini API with strict grounding instructions
        prompt = (
            f"You are the MaVi AI Skill Intelligence Engine. Provide a concise, highly professional, 3-paragraph "
            f"candidate competency briefing for target role '{target_role}'.\n"
            f"STRICT RULES: You must ONLY reference the verified facts below. DO NOT invent skills, certifications, companies, or test scores.\n\n"
            f"VERIFIED FINDINGS:\n"
            f"- Demonstrated Competencies: {', '.join(demonstrated) if demonstrated else 'None'}\n"
            f"- Developing Competencies: {', '.join(developing) if developing else 'None'}\n"
            f"- Role Requirement Gaps: {', '.join(gaps) if gaps else 'None'}\n"
            f"- Role Alignment Score: {gap_analysis.role_alignment_score if gap_analysis and gap_analysis.role_alignment_score is not None else 'Insufficient evidence'}\n"
            f"- Top Recommendation: {recommendations[0].title if recommendations else 'Practice coding assessments'}\n\n"
            f"Format as: Summary of Demonstrated Strengths, Key Development Areas, and Immediate Action Plan."
        )

        try:
            url = f"{self.api_url}/v1beta/models/gemini-2.5-flash:generateContent?key={self.api_key}"
            payload = {
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {"temperature": 0.2, "maxOutputTokens": 400},
            }

            async with httpx.AsyncClient(timeout=6.0) as client:
                res = await client.post(url, json=payload)
                if res.status_code == 200:
                    data = res.json()
                    candidates = data.get("candidates", [])
                    if candidates and "content" in candidates[0]:
                        parts = candidates[0]["content"].get("parts", [])
                        if parts and "text" in parts[0]:
                            return parts[0]["text"].strip()
        except Exception as e:
            logger.warning(f"Gemini explanation generation fallback: {e}")

        return fallback_briefing


gemini_explainer = GeminiExplainer()
