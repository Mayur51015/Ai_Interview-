import numpy as np
from typing import List, Dict, Tuple, Optional
from ..config import settings
from ..models.schemas import SemanticMatch
from .skill_normalizer import skill_normalizer, SkillNormalizer


class SemanticMatcher:
    def __init__(self, model_name: Optional[str] = None, normalizer: Optional[SkillNormalizer] = None):
        self.model_name = model_name or settings.EMBEDDING_MODEL_NAME
        self.normalizer = normalizer or skill_normalizer
        self.model = None
        self.skill_ids: List[str] = []
        self.skill_texts: List[str] = []
        self.skill_embeddings: Optional[np.ndarray] = None
        self.fallback_vectorizer = None
        self.fallback_matrix = None
        self._init_corpus()

    def _init_corpus(self):
        """Build text representations of all skills in taxonomy for indexing."""
        all_skills = self.normalizer.list_all_skills()
        self.skill_ids = []
        self.skill_texts = []

        for skill in all_skills:
            self.skill_ids.append(skill.skill_id)
            # Combine canonical name, category, and aliases for rich semantic context
            alias_str = ", ".join(skill.aliases)
            text_desc = f"{skill.canonical_name} ({skill.category.replace('_', ' ')}): {alias_str}"
            self.skill_texts.append(text_desc)

    def _load_model(self):
        """Lazy load SentenceTransformer model or fallback to TF-IDF if uninitialized."""
        if self.model is None and self.fallback_vectorizer is None:
            try:
                from sentence_transformers import SentenceTransformer
                self.model = SentenceTransformer(self.model_name)
                # Compute embeddings for all taxonomy skills
                embeddings = self.model.encode(self.skill_texts, normalize_embeddings=True)
                self.skill_embeddings = np.array(embeddings, dtype=np.float32)
            except Exception as e:
                # Resilient Fallback to Scikit-Learn TfidfVectorizer
                from sklearn.feature_extraction.text import TfidfVectorizer
                self.fallback_vectorizer = TfidfVectorizer(ngram_range=(1, 3), analyzer="word")
                self.fallback_matrix = self.fallback_vectorizer.fit_transform(self.skill_texts)

    def match(self, query: str, top_k: int = 5, threshold: float = 0.40) -> List[SemanticMatch]:
        """
        Find top-K semantically matching skills from taxonomy given a query text or phrase.
        """
        if not query or not query.strip():
            return []

        self._load_model()
        cleaned_query = query.strip()

        # 1. Use SentenceTransformers if available
        if self.model is not None and self.skill_embeddings is not None:
            query_vec = self.model.encode([cleaned_query], normalize_embeddings=True)[0]
            # Cosine similarity for normalized vectors is just the dot product
            scores = np.dot(self.skill_embeddings, query_vec)
            top_indices = np.argsort(scores)[::-1][:top_k]

            matches = []
            for idx in top_indices:
                score = float(scores[idx])
                if score >= threshold:
                    s_id = self.skill_ids[idx]
                    skill = self.normalizer.get_skill_by_id(s_id)
                    if skill:
                        matches.append(
                            SemanticMatch(
                                skill_id=skill.skill_id,
                                canonical_name=skill.canonical_name,
                                category=skill.category,
                                similarity_score=round(score, 4),
                                matched_term=cleaned_query,
                            )
                        )
            return matches

        # 2. Use TF-IDF Fallback
        if self.fallback_vectorizer is not None and self.fallback_matrix is not None:
            from sklearn.metrics.pairwise import cosine_similarity
            query_vec = self.fallback_vectorizer.transform([cleaned_query])
            sims = cosine_similarity(query_vec, self.fallback_matrix)[0]
            top_indices = np.argsort(sims)[::-1][:top_k]

            matches = []
            for idx in top_indices:
                score = float(sims[idx])
                if score >= threshold:
                    s_id = self.skill_ids[idx]
                    skill = self.normalizer.get_skill_by_id(s_id)
                    if skill:
                        matches.append(
                            SemanticMatch(
                                skill_id=skill.skill_id,
                                canonical_name=skill.canonical_name,
                                category=skill.category,
                                similarity_score=round(score, 4),
                                matched_term=cleaned_query,
                            )
                        )
            return matches

        return []

    def compute_similarity(self, text_a: str, text_b: str) -> float:
        """Compute semantic cosine similarity between two arbitrary strings."""
        if not text_a or not text_b:
            return 0.0
        self._load_model()

        if self.model is not None:
            vecs = self.model.encode([text_a, text_b], normalize_embeddings=True)
            return float(np.dot(vecs[0], vecs[1]))

        if self.fallback_vectorizer is not None:
            from sklearn.metrics.pairwise import cosine_similarity
            vecs = self.fallback_vectorizer.transform([text_a, text_b])
            return float(cosine_similarity(vecs[0], vecs[1])[0][0])

        return 0.0


semantic_matcher = SemanticMatcher()
