import json
import re
from typing import Dict, List, Optional
from pathlib import Path
from ..config import settings
from ..models.skill_models import TaxonomySkill


class SkillNormalizer:
    def __init__(self, taxonomy_path: Optional[Path] = None, aliases_path: Optional[Path] = None):
        self.taxonomy_path = taxonomy_path or (settings.DATA_DIR / "skill_taxonomy.json")
        self.aliases_path = aliases_path or (settings.DATA_DIR / "skill_aliases.json")
        self.skills_by_id: Dict[str, TaxonomySkill] = {}
        self.alias_to_id: Dict[str, str] = {}
        self._load_data()

    def _load_data(self):
        with open(self.taxonomy_path, "r", encoding="utf-8") as f:
            data = json.load(f)
            for item in data.get("skills", []):
                skill = TaxonomySkill(
                    skill_id=item["skill_id"],
                    canonical_name=item["canonical_name"],
                    category=item["category"],
                    aliases=[a.lower() for a in item.get("aliases", [])],
                    related_skills=item.get("related_skills", []),
                    prerequisites=item.get("prerequisites", []),
                    taxonomy_version=item.get("taxonomy_version", "1.0.0"),
                )
                self.skills_by_id[skill.skill_id] = skill
                self.alias_to_id[skill.canonical_name.lower()] = skill.skill_id
                for alias in skill.aliases:
                    self.alias_to_id[alias.lower()] = skill.skill_id

        if self.aliases_path.exists():
            with open(self.aliases_path, "r", encoding="utf-8") as f:
                extra_aliases = json.load(f)
                for alias, skill_id in extra_aliases.items():
                    if skill_id in self.skills_by_id:
                        self.alias_to_id[alias.lower().strip()] = skill_id

    def normalize(self, term: str) -> Optional[TaxonomySkill]:
        if not term or not isinstance(term, str):
            return None
        cleaned = term.lower().strip()
        # Direct alias lookup
        if cleaned in self.alias_to_id:
            skill_id = self.alias_to_id[cleaned]
            return self.skills_by_id.get(skill_id)

        # Strip version numbers or noise: e.g. "React 19" -> "React", "Python 3.12" -> "Python"
        stripped = re.sub(r"\bv?\d+(\.\d+)*\b", "", cleaned).strip()
        if stripped in self.alias_to_id:
            skill_id = self.alias_to_id[stripped]
            return self.skills_by_id.get(skill_id)

        # Avoid equating Java and JavaScript
        if cleaned in ["java", "core java"]:
            return self.skills_by_id.get("lang_java")
        if cleaned in ["javascript", "js", "ecmascript"]:
            return self.skills_by_id.get("lang_javascript")

        return None

    def get_skill_by_id(self, skill_id: str) -> Optional[TaxonomySkill]:
        return self.skills_by_id.get(skill_id)

    def list_all_skills(self) -> List[TaxonomySkill]:
        return list(self.skills_by_id.values())

    def get_all_categories(self) -> List[str]:
        return sorted(list({s.category for s in self.skills_by_id.values()}))


skill_normalizer = SkillNormalizer()
