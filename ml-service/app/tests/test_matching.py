import pytest
import sys
from pathlib import Path

# Add project root
sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent))

from app.services.semantic_matcher import semantic_matcher
from app.services.skill_normalizer import skill_normalizer


def test_normalization():
    assert skill_normalizer.normalize("JS").skill_id == "lang_javascript"
    assert skill_normalizer.normalize("NodeJS").skill_id == "be_nodejs"
    assert skill_normalizer.normalize("Postgres").skill_id == "db_postgresql"
    assert skill_normalizer.normalize("ReactJS").skill_id == "fe_react"
    assert skill_normalizer.normalize("K8s").skill_id == "devops_kubernetes"
    assert skill_normalizer.normalize("Java").skill_id == "lang_java"
    assert skill_normalizer.normalize("JavaScript").skill_id == "lang_javascript"


def test_semantic_match():
    matches = semantic_matcher.match("react", top_k=3)
    matched_ids = [m.skill_id for m in matches]
    assert "fe_react" in matched_ids

    # Query for database caching
    cache_matches = semantic_matcher.match("in-memory database caching", top_k=5)
    cache_ids = [m.skill_id for m in cache_matches]
    assert any(s in cache_ids for s in ["db_redis", "sys_caching"])


def test_threshold_filtering():
    # Very high threshold should filter out unrelated terms
    unrelated_matches = semantic_matcher.match("baking sourdough bread", threshold=0.85)
    assert len(unrelated_matches) == 0


if __name__ == "__main__":
    test_normalization()
    test_semantic_match()
    test_threshold_filtering()
    print("All matching tests passed!")
