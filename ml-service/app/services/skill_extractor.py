import re
from typing import List, Dict, Set, Optional, Tuple
from datetime import datetime, timezone
from ..models.schemas import ExtractedSkill, EvidenceSourceType
from .skill_normalizer import skill_normalizer, SkillNormalizer

# Context patterns for ambiguous technology terms
AMBIGUOUS_PATTERNS = {
    "go": [
        r"\bgolang\b",
        r"\bgo\s+(?:developer|backend|programming|language|microservices?|routines?)\b",
        r"\b(?:built|coded|developed)\s+in\s+go\b",
        r"\bgo\s*,\s*(?:python|java|rust|c\+\+|node)\b",
        r"\b(?:python|java|rust|c\+\+|node)\s*,\s*go\b",
    ],
    "react": [
        r"\breact(?:js|\.js)\b",
        r"\breact\s+(?:native|developer|components?|hooks?|frontend|app|ui|framework|library)\b",
        r"\b(?:vue|angular|svelte|next\.?js)\s*(?:and|,|/)\s*react\b",
        r"\breact\s*(?:and|,|/)\s*(?:vue|angular|svelte|next\.?js)\b",
        r"\breact\s*,\s*(?:node|angular|vue|python|javascript|typescript)\b",
        r"\b(?:node|angular|vue|python|javascript|typescript)\s*,\s*react\b",
    ],
    "express": [
        r"\bexpress(?:\.js|js)\b",
        r"\bnode(?:\.js)?\s*(?:/|and|\+)\s*express\b",
        r"\bexpress\s+(?:framework|server|api|router|backend)\b",
    ],
    "c": [
        r"\bc\s*/\s*c\+\+\b",
        r"\bc\s+programming\b",
        r"\bc\s+language\b",
        r"\b(?:c|c\+\+)\s*,\s*(?:java|python|c#)\b",
    ],
}


class SkillExtractor:
    def __init__(self, normalizer: Optional[SkillNormalizer] = None):
        self.normalizer = normalizer or skill_normalizer
        self._build_compiled_matchers()

    def _build_compiled_matchers(self):
        """
        Build pre-compiled regular expressions for all skills and aliases
        sorted by phrase length descending (greedy multi-word matching).
        """
        self.phrase_matchers: List[Tuple[str, str, re.Pattern]] = []

        all_skills = self.normalizer.list_all_skills()
        # Collect terms with their target skill_id
        terms_with_id = []
        for s in all_skills:
            terms_with_id.append((s.canonical_name, s.skill_id))
            for a in s.aliases:
                terms_with_id.append((a, s.skill_id))

        # Sort by length descending so "Spring Boot" matches before "Spring", "Node.js" before "Node"
        terms_with_id.sort(key=lambda x: len(x[0]), reverse=True)

        seen_terms = set()
        for term, s_id in terms_with_id:
            cleaned = term.lower().strip()
            if not cleaned or cleaned in seen_terms:
                continue
            seen_terms.add(cleaned)

            # Skip terms that are handled via ambiguous context rules
            if cleaned in AMBIGUOUS_PATTERNS:
                continue

            # Escape special regex chars like c++, c#, .net
            escaped = re.escape(cleaned)
            # Match with word boundaries, taking care of non-alphanumeric trailing chars like + or #
            if cleaned.endswith(("+", "#")):
                pattern = re.compile(rf"(?i)\b{escaped}(?!\w)")
            elif cleaned.startswith("."):
                pattern = re.compile(rf"(?i)(?<!\w){escaped}\b")
            else:
                pattern = re.compile(rf"(?i)\b{escaped}\b")

            self.phrase_matchers.append((cleaned, s_id, pattern))

    def _extract_ambiguous_skills(self, text: str) -> List[Tuple[str, str, float]]:
        """
        Extract ambiguous tokens only if valid technical context is present.
        Returns list of (skill_id, matched_text, confidence).
        """
        results = []
        lower_text = text.lower()

        for term, patterns in AMBIGUOUS_PATTERNS.items():
            for pat in patterns:
                match = re.search(pat, lower_text)
                if match:
                    if term == "go":
                        results.append(("lang_golang", match.group(0), 0.90))
                    elif term == "react":
                        results.append(("fe_react", match.group(0), 0.92))
                    elif term == "express":
                        results.append(("be_express", match.group(0), 0.90))
                    elif term == "c":
                        results.append(("lang_cpp", match.group(0), 0.85))
                    break
        return results

    def extract_from_text(
        self,
        text: str,
        source_type: EvidenceSourceType = EvidenceSourceType.RESUME,
        source_reference: Optional[str] = None,
        context_hint: Optional[str] = None,
    ) -> List[ExtractedSkill]:
        """
        Extract skills from free-form text using hybrid rule-based and context-aware pattern matching.
        """
        if not text or not isinstance(text, str):
            return []

        clean_text = text.strip()
        if not clean_text:
            return []

        extracted_skills: Dict[str, ExtractedSkill] = {}

        # 1. Ambiguous pattern checks
        for skill_id, matched_text, conf in self._extract_ambiguous_skills(clean_text):
            skill_def = self.normalizer.get_skill_by_id(skill_id)
            if skill_def and skill_id not in extracted_skills:
                # Extract surrounding context for evidence summary
                snippet = self._extract_context_window(clean_text, matched_text)
                extracted_skills[skill_id] = ExtractedSkill(
                    skill_id=skill_id,
                    canonical_name=skill_def.canonical_name,
                    category=skill_def.category,
                    original_text=matched_text,
                    source_type=source_type,
                    source_reference=source_reference,
                    evidence_summary=snippet,
                    extraction_confidence=conf,
                    timestamp=datetime.now(timezone.utc).isoformat(),
                )

        # 2. Main phrase matching
        for term, skill_id, pattern in self.phrase_matchers:
            if skill_id in extracted_skills:
                continue

            match = pattern.search(clean_text)
            if match:
                skill_def = self.normalizer.get_skill_by_id(skill_id)
                if skill_def:
                    matched_str = match.group(0)
                    snippet = self._extract_context_window(clean_text, matched_str)
                    
                    # Compute confidence: direct canonical match = 0.95, alias = 0.85
                    is_canonical = matched_str.lower() == skill_def.canonical_name.lower()
                    conf = 0.95 if is_canonical else 0.88

                    extracted_skills[skill_id] = ExtractedSkill(
                        skill_id=skill_id,
                        canonical_name=skill_def.canonical_name,
                        category=skill_def.category,
                        original_text=matched_str,
                        source_type=source_type,
                        source_reference=source_reference,
                        evidence_summary=snippet,
                        extraction_confidence=conf,
                        timestamp=datetime.now(timezone.utc).isoformat(),
                    )

        return list(extracted_skills.values())

    def _extract_context_window(self, text: str, target: str, window: int = 70) -> str:
        """
        Extract a clean snippet of text surrounding the target token for evidence provenance.
        """
        idx = text.lower().find(target.lower())
        if idx == -1:
            return f"Mentioned: '{target}' in {text[:60]}..."
        start = max(0, idx - window)
        end = min(len(text), idx + len(target) + window)
        prefix = "..." if start > 0 else ""
        suffix = "..." if end < len(text) else ""
        snippet = text[start:end].replace("\n", " ").strip()
        # Clean extra spaces
        snippet = re.sub(r"\s+", " ", snippet)
        return f"{prefix}{snippet}{suffix}"


skill_extractor = SkillExtractor()
