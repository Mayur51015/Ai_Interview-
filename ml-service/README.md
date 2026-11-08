# MaVi ML-01: Intelligent Skill Gap Detection & Competency Intelligence Engine

FastAPI-powered machine learning microservice that extracts, normalizes, analyzes, and predicts candidate skill competencies and role alignment across multi-source evidence.

## Architecture

- **Framework**: Python 3.11+, FastAPI, Pydantic v2
- **NLP / Embeddings**: Sentence Transformers (`sentence-transformers/all-MiniLM-L6-v2`) with fallback vectorizer
- **Skill Extraction**: Hybrid rule-based, greedy multi-word taxonomy matcher with context disambiguation
- **Evidence Calibration**: Multi-source weighted scoring proposal (35% Coding, 30% Tech Interview, 20% Projects, 15% Resume) with dynamic denominator adjustment for missing evidence
- **Role Alignment**: 7 supported initial role profiles (Full Stack, Frontend, Backend, Python, Java, Data Analyst, Software Engineer)

## API Endpoints (Protected by `X-Internal-Service-Key`)

- `POST /internal/v1/skills/extract` - Extracts verified skills from text
- `POST /internal/v1/skills/match` - Semantic vector similarity matching against taxonomy
- `POST /internal/v1/skills/analyze` - Full candidate competency analysis, gap detection & recommendations
- `POST /internal/v1/skills/recommend` - Generates prioritized platform learning activities
- `GET /internal/v1/skills/roles` - Lists active target job profiles
- `GET /internal/v1/health` - Service health & model status

## Local Execution

```bash
cd ml-service
python -m venv venv
source venv/bin/activate  # or venv\Scripts\activate on Windows
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

## Running Evaluation Suite

```bash
python app/evaluation/evaluate.py
```
