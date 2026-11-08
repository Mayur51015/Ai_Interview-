from typing import Dict, List, Optional, Tuple, Any
from datetime import datetime, timezone
from ..config import settings
from ..models.schemas import (
    CompetencyClassification,
    EvidenceSourceType,
    SkillEvidenceItem,
    CompetencyItem,
    CategorySummary,
    CandidateEvidenceSources,
)
from .skill_normalizer import skill_normalizer, SkillNormalizer
from .skill_extractor import skill_extractor, SkillExtractor


class CompetencyAnalyzer:
    def __init__(self, normalizer: Optional[SkillNormalizer] = None, extractor: Optional[SkillExtractor] = None):
        self.normalizer = normalizer or skill_normalizer
        self.extractor = extractor or skill_extractor

    def analyze_candidate_competencies(
        self,
        candidate_id: str,
        evidence_sources: CandidateEvidenceSources,
        weight_overrides: Optional[Dict[str, float]] = None,
    ) -> Tuple[Dict[str, CompetencyItem], Dict[str, CategorySummary], Dict[str, float], float]:
        """
        Synthesizes multi-source candidate evidence into calibrated skill competencies.
        Returns:
            - Dict[skill_id, CompetencyItem]
            - Dict[category_id, CategorySummary]
            - Applied weights dict
            - Overall composite confidence
        """
        # Resolve active evidence weights
        weights = {
            "coding": weight_overrides.get("coding", settings.WEIGHT_CODING) if weight_overrides else settings.WEIGHT_CODING,
            "tech_interview": weight_overrides.get("tech_interview", settings.WEIGHT_TECH_INTERVIEW) if weight_overrides else settings.WEIGHT_TECH_INTERVIEW,
            "project": weight_overrides.get("project", settings.WEIGHT_PROJECT) if weight_overrides else settings.WEIGHT_PROJECT,
            "resume": weight_overrides.get("resume", settings.WEIGHT_RESUME) if weight_overrides else settings.WEIGHT_RESUME,
        }

        # Track evidence per skill: { skill_id: { "sources": List[SkillEvidenceItem], "source_types": Set[str] } }
        skill_evidence_map: Dict[str, Dict[str, Any]] = {}

        # -------------------------------------------------------------
        # 1. Process Resume Evidence (15%)
        # -------------------------------------------------------------
        if evidence_sources.resume:
            resume = evidence_sources.resume
            resume_skills = set()

            # Extracted list of skill tokens
            if resume.extracted_skills:
                for token in resume.extracted_skills:
                    matched = self.normalizer.normalize(token)
                    if matched:
                        resume_skills.add(matched.skill_id)

            # Raw text extraction
            if resume.raw_text:
                extracted = self.extractor.extract_from_text(
                    resume.raw_text,
                    source_type=EvidenceSourceType.RESUME,
                    source_reference=resume.file_name or "uploaded_resume",
                )
                for item in extracted:
                    resume_skills.add(item.skill_id)

            # Assign resume evidence
            ats_factor = min(1.0, max(0.4, (resume.ats_score or 75.0) / 100.0))
            for s_id in resume_skills:
                if s_id not in skill_evidence_map:
                    skill_evidence_map[s_id] = {"sources": [], "source_types": set()}

                skill_evidence_map[s_id]["source_types"].add("resume")
                skill_evidence_map[s_id]["sources"].append(
                    SkillEvidenceItem(
                        source_type=EvidenceSourceType.RESUME,
                        source_reference=resume.file_name or "Resume Record",
                        evidence_summary="Extracted from candidate resume work history and listed competencies.",
                        # Resume claim proficiency is inherently unverified without test, calibrated to 0.45-0.65
                        proficiency_score=round(0.55 * ats_factor, 2),
                        confidence=0.60,
                        recency_date=datetime.now(timezone.utc).strftime("%Y-%m-%d"),
                    )
                )

        # -------------------------------------------------------------
        # 2. Process Project Evidence (20%)
        # -------------------------------------------------------------
        if evidence_sources.projects:
            for proj in evidence_sources.projects:
                proj_skills = set()
                for tech in proj.technologies:
                    matched = self.normalizer.normalize(tech)
                    if matched:
                        proj_skills.add(matched.skill_id)

                if proj.description:
                    ext = self.extractor.extract_from_text(
                        proj.description,
                        source_type=EvidenceSourceType.PROJECT,
                        source_reference=proj.title,
                    )
                    for item in ext:
                        proj_skills.add(item.skill_id)

                for s_id in proj_skills:
                    if s_id not in skill_evidence_map:
                        skill_evidence_map[s_id] = {"sources": [], "source_types": set()}

                    skill_evidence_map[s_id]["source_types"].add("project")
                    has_metrics = bool(proj.metrics and len(proj.metrics.strip()) > 5)
                    proj_prof = 0.70 if has_metrics else 0.60

                    skill_evidence_map[s_id]["sources"].append(
                        SkillEvidenceItem(
                            source_type=EvidenceSourceType.PROJECT,
                            source_reference=f"Project: {proj.title}",
                            evidence_summary=f"Applied in portfolio project '{proj.title}' with practical implementation.",
                            proficiency_score=proj_prof,
                            confidence=0.70,
                            recency_date=datetime.now(timezone.utc).strftime("%Y-%m-%d"),
                        )
                    )

        # -------------------------------------------------------------
        # 3. Process Coding Assessments (35% - Highest technical proof)
        # -------------------------------------------------------------
        if evidence_sources.coding_assessments:
            for code in evidence_sources.coding_assessments:
                lang_match = self.normalizer.normalize(code.language)
                dsa_skills = ["dsa_data_structures", "dsa_algorithms"]

                skills_to_credit = []
                if lang_match:
                    skills_to_credit.append(lang_match.skill_id)
                # Coding tests demonstrate DSA problem solving
                skills_to_credit.extend(dsa_skills)

                # Normalized proficiency based on test cases passed
                normalized_score = min(1.0, max(0.0, code.score / 100.0))

                for s_id in skills_to_credit:
                    if s_id not in skill_evidence_map:
                        skill_evidence_map[s_id] = {"sources": [], "source_types": set()}

                    skill_evidence_map[s_id]["source_types"].add("coding")
                    test_ratio = f"{code.passed_tests}/{code.total_tests}" if code.passed_tests is not None and code.total_tests is not None else f"{code.score}%"

                    skill_evidence_map[s_id]["sources"].append(
                        SkillEvidenceItem(
                            source_type=EvidenceSourceType.CODING_ASSESSMENT,
                            source_reference=f"Coding Assessment: {code.problem_title or code.language}",
                            evidence_summary=f"Automated test execution in {code.language} passing {test_ratio} test cases.",
                            proficiency_score=round(normalized_score, 2),
                            confidence=0.90,
                            recency_date=code.attempted_at or datetime.now(timezone.utc).strftime("%Y-%m-%d"),
                        )
                    )

        # -------------------------------------------------------------
        # 4. Process Technical Mock Interviews (30%)
        # -------------------------------------------------------------
        if evidence_sources.technical_interviews:
            for interview in evidence_sources.technical_interviews:
                topic_skills = set()
                if interview.topic_or_category:
                    matched = self.normalizer.normalize(interview.topic_or_category)
                    if matched:
                        topic_skills.add(matched.skill_id)

                if interview.evaluated_skills:
                    for s_token in interview.evaluated_skills:
                        matched = self.normalizer.normalize(s_token)
                        if matched:
                            topic_skills.add(matched.skill_id)

                # Base score scaled from 0-10 or 0-100 to 0.0-1.0
                raw_score = interview.overall_score
                tech_prof = min(1.0, max(0.0, (raw_score / 100.0) if raw_score > 10.0 else (raw_score / 10.0)))

                for s_id in topic_skills:
                    if s_id not in skill_evidence_map:
                        skill_evidence_map[s_id] = {"sources": [], "source_types": set()}

                    skill_evidence_map[s_id]["source_types"].add("tech_interview")
                    skill_evidence_map[s_id]["sources"].append(
                        SkillEvidenceItem(
                            source_type=EvidenceSourceType.TECHNICAL_INTERVIEW,
                            source_reference=f"Mock Interview: {interview.topic_or_category}",
                            evidence_summary=interview.feedback_notes or f"Evaluated technical problem solving with score {raw_score}.",
                            proficiency_score=round(tech_prof, 2),
                            confidence=0.85,
                            recency_date=interview.date or datetime.utcnow().strftime("%Y-%m-%d"),
                        )
                    )

        # -------------------------------------------------------------
        # 5. Process Human Interviewer Verification (When authorized)
        # -------------------------------------------------------------
        if evidence_sources.human_interviews:
            for human in evidence_sources.human_interviews:
                human_skills = set()
                if human.verified_skills:
                    for s_token in human.verified_skills:
                        matched = self.normalizer.normalize(s_token)
                        if matched:
                            human_skills.add(matched.skill_id)

                depth_raw = human.technical_depth_score
                if depth_raw is not None:
                    depth_prof = min(1.0, max(0.0, (depth_raw / 100.0) if depth_raw > 10.0 else (depth_raw / 10.0)))
                else:
                    depth_prof = 0.75
                for s_id in human_skills:
                    if s_id not in skill_evidence_map:
                        skill_evidence_map[s_id] = {"sources": [], "source_types": set()}

                    skill_evidence_map[s_id]["source_types"].add("human_interview")
                    skill_evidence_map[s_id]["sources"].append(
                        SkillEvidenceItem(
                            source_type=EvidenceSourceType.HUMAN_INTERVIEW,
                            source_reference=f"Expert Interviewer: {human.interviewer_name or 'Verified Expert'}",
                            evidence_summary=f"1-on-1 human expert evaluation: technical depth {human.technical_depth_score or 'N/A'}/10.",
                            proficiency_score=round(depth_prof, 2),
                            confidence=0.95,
                            recency_date=datetime.now(timezone.utc).strftime("%Y-%m-%d"),
                        )
                    )

        # -------------------------------------------------------------
        # 6. Synthesize Competencies per Skill
        # -------------------------------------------------------------
        competencies: Dict[str, CompetencyItem] = {}
        total_confidence_sum = 0.0

        for skill_id, data in skill_evidence_map.items():
            skill_def = self.normalizer.get_skill_by_id(skill_id)
            if not skill_def:
                continue

            sources = data["sources"]
            source_types = data["source_types"]

            # Calculate source-specific averages
            source_averages = {}
            for s in sources:
                st = s.source_type.value
                # Map to standard weight keys
                key = "coding" if st == "coding_assessment" else "tech_interview" if st in ["technical_interview", "human_interview"] else st
                if key not in source_averages:
                    source_averages[key] = []
                source_averages[key].append(s.proficiency_score)

            # Adjust denominator for missing sources
            active_weight_sum = 0.0
            weighted_score_sum = 0.0

            for key, prof_list in source_averages.items():
                w = weights.get(key, 0.20)
                active_weight_sum += w
                avg_prof = sum(prof_list) / len(prof_list)
                weighted_score_sum += avg_prof * w

            # Normalized proficiency
            if active_weight_sum > 0:
                composite_proficiency = round(weighted_score_sum / active_weight_sum, 2)
            else:
                composite_proficiency = 0.0

            # Confidence is calibrated by the proportion of potential evidence sources present
            potential_weight_total = weights["coding"] + weights["tech_interview"] + weights["project"] + weights["resume"]
            coverage_ratio = min(1.0, active_weight_sum / potential_weight_total)
            avg_source_confidence = sum(s.confidence for s in sources) / len(sources) if sources else 0.5
            calibrated_confidence = round(coverage_ratio * avg_source_confidence, 2)

            # Classification rules:
            # - DEMONSTRATED: Verified score >= 0.70 with at least 1 verified assessment or multi-source confirmation
            # - DEVELOPING: Partial score (0.40 <= score < 0.70)
            # - NEEDS_ASSESSMENT: Only present in resume/claims without practical assessment, or score < 0.40
            has_verified_assessment = bool(source_types.intersection({"coding", "tech_interview", "human_interview"}))

            if composite_proficiency >= 0.68 and (has_verified_assessment or len(source_types) >= 2):
                classification = CompetencyClassification.DEMONSTRATED
            elif (composite_proficiency >= 0.40 and has_verified_assessment) or (len(source_types) >= 2 and composite_proficiency >= 0.40):
                classification = CompetencyClassification.DEVELOPING
            else:
                classification = CompetencyClassification.NEEDS_ASSESSMENT

            all_standard_sources = {"resume", "project", "coding", "tech_interview"}
            missing_sources = sorted(list(all_standard_sources - set(source_averages.keys())))

            item = CompetencyItem(
                skill_id=skill_id,
                canonical_name=skill_def.canonical_name,
                category=skill_def.category,
                classification=classification,
                composite_proficiency=composite_proficiency,
                confidence=calibrated_confidence,
                supporting_evidence=sources,
                missing_sources=missing_sources,
                last_assessed=sources[-1].recency_date if sources else None,
            )
            competencies[skill_id] = item
            total_confidence_sum += calibrated_confidence

        overall_confidence = round(total_confidence_sum / len(competencies), 2) if competencies else 0.0

        # -------------------------------------------------------------
        # 7. Category Summaries
        # -------------------------------------------------------------
        category_summaries: Dict[str, CategorySummary] = {}
        for skill_def in self.normalizer.list_all_skills():
            cat = skill_def.category
            if cat not in category_summaries:
                category_summaries[cat] = CategorySummary(
                    category_id=cat,
                    category_label=cat.replace("_", " ").title(),
                    total_skills=0,
                    demonstrated_count=0,
                    developing_count=0,
                    needs_assessment_count=0,
                    average_proficiency=0.0,
                )
            category_summaries[cat].total_skills += 1

        prof_by_cat: Dict[str, List[float]] = {}
        for comp in competencies.values():
            cat = comp.category
            if cat not in prof_by_cat:
                prof_by_cat[cat] = []
            prof_by_cat[cat].append(comp.composite_proficiency)

            if comp.classification == CompetencyClassification.DEMONSTRATED:
                category_summaries[cat].demonstrated_count += 1
            elif comp.classification == CompetencyClassification.DEVELOPING:
                category_summaries[cat].developing_count += 1
            elif comp.classification == CompetencyClassification.NEEDS_ASSESSMENT:
                category_summaries[cat].needs_assessment_count += 1

        for cat, prof_list in prof_by_cat.items():
            if prof_list and cat in category_summaries:
                category_summaries[cat].average_proficiency = round(sum(prof_list) / len(prof_list), 2)

        return competencies, category_summaries, weights, overall_confidence


competency_analyzer = CompetencyAnalyzer()
