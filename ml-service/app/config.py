import os
from pathlib import Path
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    SERVICE_NAME: str = "mavi-skill-intelligence-engine"
    SERVICE_VERSION: str = "1.0.0"
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development")
    PORT: int = int(os.getenv("PORT", 8000))
    HOST: str = os.getenv("HOST", "0.0.0.0")

    # Service-to-service internal authentication key
    INTERNAL_SERVICE_KEY: str = os.getenv("INTERNAL_SERVICE_KEY", "mavi_internal_ml_secret_key_2026")

    # Embedding Model
    EMBEDDING_MODEL_NAME: str = os.getenv("EMBEDDING_MODEL_NAME", "sentence-transformers/all-MiniLM-L6-v2")
    USE_GPU: bool = os.getenv("USE_GPU", "false").lower() == "true"

    # Default evidence weights (starting assumptions, configurable)
    WEIGHT_CODING: float = float(os.getenv("WEIGHT_CODING", 0.35))
    WEIGHT_TECH_INTERVIEW: float = float(os.getenv("WEIGHT_TECH_INTERVIEW", 0.30))
    WEIGHT_PROJECT: float = float(os.getenv("WEIGHT_PROJECT", 0.20))
    WEIGHT_RESUME: float = float(os.getenv("WEIGHT_RESUME", 0.15))

    # Gemini API for natural-language explainer
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")
    GEMINI_API_URL: str = os.getenv("GEMINI_API_URL", "https://generativelanguage.googleapis.com")

    # Standard Disclaimers
    DISCLAIMER_TEXT: str = (
        "This competency analysis and skill-gap report is an evidence-based diagnostic tool "
        "designed to guide personal learning and interview preparation. It must never be presented "
        "or relied upon as a definitive hiring decision or guaranteed measure of professional ability."
    )

    # Base Paths
    BASE_DIR: Path = Path(__file__).resolve().parent
    DATA_DIR: Path = BASE_DIR / "data"

    class Config:
        env_file = ".env"
        extra = "allow"


settings = Settings()
