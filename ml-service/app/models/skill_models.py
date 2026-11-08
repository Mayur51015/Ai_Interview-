from dataclasses import dataclass, field
from typing import List, Dict, Optional, Any
from datetime import datetime


@dataclass
class TaxonomySkill:
    skill_id: str
    canonical_name: str
    category: str
    aliases: List[str] = field(default_factory=list)
    related_skills: List[str] = field(default_factory=list)
    prerequisites: List[str] = field(default_factory=list)
    taxonomy_version: str = "1.0.0"


@dataclass
class JobRoleRequirement:
    skill_id: str
    importance: str  # "CRITICAL", "HIGH", "MEDIUM", "LOW"
    min_proficiency: float
    weight: float = 1.0


@dataclass
class JobRoleProfile:
    role_id: str
    title: str
    description: str
    required_skills: List[JobRoleRequirement] = field(default_factory=list)
    recommended_skills: List[JobRoleRequirement] = field(default_factory=list)
