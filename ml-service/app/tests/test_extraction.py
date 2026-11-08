import pytest
import sys
from pathlib import Path

# Add project root
sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent))

from app.services.skill_extractor import skill_extractor
from app.services.skill_normalizer import skill_normalizer
from app.models.schemas import EvidenceSourceType


def test_extraction_basic():
    text = "Full Stack developer experienced in Python, React, and PostgreSQL."
    extracted = skill_extractor.extract_from_text(text)
    skill_ids = [e.skill_id for e in extracted]

    assert "lang_python" in skill_ids
    assert "fe_react" in skill_ids
    assert "db_postgresql" in skill_ids


def test_empty_text():
    assert skill_extractor.extract_from_text("") == []
    assert skill_extractor.extract_from_text("   \n\t  ") == []
    assert skill_extractor.extract_from_text(None) == []


def test_ambiguous_terms_disambiguation():
    # 'React' as an emotion vs 'React' as a framework
    non_tech = "When stakeholders react to changes, the team stays calm and will go home."
    extracted_non_tech = skill_extractor.extract_from_text(non_tech)
    skill_ids = [e.skill_id for e in extracted_non_tech]
    assert "fe_react" not in skill_ids
    assert "lang_golang" not in skill_ids

    # 'React' in technical context
    tech_text = "Experienced React developer with React hooks and Vue.js background."
    extracted_tech = skill_extractor.extract_from_text(tech_text)
    tech_ids = [e.skill_id for e in extracted_tech]
    assert "fe_react" in tech_ids

    # 'Go' in technical context
    go_text = "Engineered microservices using Golang and Docker."
    extracted_go = skill_extractor.extract_from_text(go_text)
    go_ids = [e.skill_id for e in extracted_go]
    assert "lang_golang" in go_ids


def test_java_vs_javascript_distinction():
    java_text = "Core Java developer with Spring Boot expertise."
    js_text = "Modern JavaScript engineer with ES6 and Node.js."

    extracted_java = [e.skill_id for e in skill_extractor.extract_from_text(java_text)]
    extracted_js = [e.skill_id for e in skill_extractor.extract_from_text(js_text)]

    assert "lang_java" in extracted_java
    assert "lang_javascript" not in extracted_java

    assert "lang_javascript" in extracted_js
    assert "lang_java" not in extracted_js


def test_duplicate_skills_deduplication():
    repeated_text = "Proficient in Python, python, PYTHON, and Python 3.12."
    extracted = skill_extractor.extract_from_text(repeated_text)
    assert len([e for e in extracted if e.skill_id == "lang_python"]) == 1


if __name__ == "__main__":
    test_extraction_basic()
    test_empty_text()
    test_ambiguous_terms_disambiguation()
    test_java_vs_javascript_distinction()
    test_duplicate_skills_deduplication()
    print("All extraction tests passed!")
