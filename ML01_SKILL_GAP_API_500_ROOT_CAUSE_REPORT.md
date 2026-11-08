# MaVi AI Interview — ML-01 Skill Gap API HTTP 500 Root Cause & Resolution Report

**Date:** November 8, 2026  
**Auditor:** Senior Backend Architect, Machine Learning & NLP Engineer  
**Status:** **RESOLVED & VERIFIED** (14/14 Scenarios Passed, 34/34 Assertions Verified)  
**Deliverable File:** `ML01_SKILL_GAP_API_500_ROOT_CAUSE_REPORT.md`

---

## 1. Executive Summary

A critical issue in the Candidate Dashboard's **Skill Intelligence Hub** caused:
```http
GET /api/v1/skills/gaps?targetRole=Full+Stack+Developer
500 Internal Server Error
```
The browser console pointed to `frontend/src/api/index.js` (line 227) and `SkillIntelligenceHub.jsx` (lines 126 and 148), occurring during initial component mount under React StrictMode double invocation.

### Primary Root Causes Discovered

| # | Component | Root Cause Defect | Impact |
|---|-----------|-------------------|--------|
| **1** | `backend/services/skill.service.js` $\leftrightarrow$ `ml-service/app/models/schemas.py` | **Pydantic Schema Validation Mismatch (HTTP 422 $\rightarrow$ HTTP 500)**: Candidate projects extracted from MySQL profile were dispatched as `{ project_title: ..., description: ..., technologies: [] }`. Pydantic's `ProjectEvidencePayload` strictly required `title: str`, throwing `loc: ["body", "evidence_sources", "projects", 0, "title"], msg: "Field required"`. Express caught the 422 and re-wrapped it as an `ApiError.internal` (HTTP 500). | Crashed all candidate gap evaluations where candidate had a profile headline. |
| **2** | `ml-service/app/api/skill_routes.py` | **Unimported Schema Class (`NameError: CompetencyItem`)**: In lines 143–158 of `skill_routes.py`, `grouped_competencies["job_requirement_gaps"]` instantiated `CompetencyItem(...)`. However, `CompetencyItem` was **omitted from the schema import list** at the top of `skill_routes.py`. Any evaluation containing skill gaps threw `NameError: name 'CompetencyItem' is not defined`. | Crashed any candidate gap analysis that detected gaps. |
| **3** | `backend/services/skill.service.js` | **Dictionary vs. Array Contract Incompatibilities**: Python's FastAPI endpoint returns `competencies` as a `Dict[str, List[CompetencyItem]]` and `category_breakdown` as a `Dict[str, CategorySummary]`. Node's `analyzeCandidate` called `(mlResponse.competencies || []).map(...)` and `(mlResponse.category_breakdown || []).map(...)`, which threw `TypeError: .map is not a function`. | Immediate fatal runtime crash on processing ML response. |
| **4** | `backend/models/SkillGapAnalysis.js` & `CandidateSkillProfile.js` | **Enum Schema Mismatches**: Python returned `importance` as `CRITICAL`, `HIGH`, `MEDIUM`, `LOW` and `match_status` as `MET`, `PARTIAL`, `GAP`, `UNASSESSED`. Mongoose schemas strictly expected `importance: ['CORE', 'IMPORTANT', 'NICE_TO_HAVE']` and `status: ['MET', 'PARTIALLY_MET', 'CRITICAL_GAP', 'UNASSESSED']`. Furthermore, `rec.recommendation_id`, `rec.target_platform_module`, and `rec.action_url` were required by Mongoose but returned under `rec.id`, `rec.action_type`, and `rec.suggested_resource.route` by FastAPI, causing validation rejections. | Fatal Mongoose validation failure on persisting analysis. |
| **5** | `ml-service/app/models/schemas.py` | **Technical Interview Upper Bound Constraint**: `TechnicalInterviewPayload.overall_score` had `le=10.0`. MaVi platform mock interviews store scores out of 100 (e.g., 75, 85). Sending scores $>10.0$ threw HTTP 422. | Crashed candidate evaluations with completed interviews. |
| **6** | `backend/services/skill.service.js` & `SkillIntelligenceHub.jsx` | **Concurrent StrictMode Duplicate Executions**: In development, React StrictMode mounts `SkillIntelligenceHub` twice. Both runs checked MongoDB, found no record, and fired independent parallel analyses to the ML service without locking or deduplication. | Redundant processing and race conditions on simultaneous requests. |

---

## 2. Direct Failing Source Statement & Captured Stack Traces

### Captured Backend Log Trace
```log
2026-11-08 14:04:18 [info]: Invoking ML Skill Intelligence Engine for candidate 6aeb28279f8bf55300c2d8d2 (Role: Full Stack Developer)
2026-11-08 14:04:18 [error]: ML Service request to http://localhost:8000/internal/v1/skills/analyze failed: ML Service responded with HTTP 422: {"detail":[{"type":"missing","loc":["body","evidence_sources","projects",0,"title"],"msg":"Field required","input":{"project_title":"Aspiring Professional","description":"Passionate candidate preparing for technical & behavioral interviews.","technologies":[]}}]}
2026-11-08 14:04:18 [error]: GET /api/v1/skills/gaps?targetRole=Full+Stack+Developer - 500 - 15ms - ML Skill Intelligence Service unavailable: ML Service responded with HTTP 422: {"detail":[{"type":"missing","loc":["body","evidence_sources","projects",0,"title"],"msg":"Field required","input":{"project_title":"Aspiring Professional","description":"Passionate candidate preparing for technical & behavioral interviews.","technologies":[]}}]}
ApiError: ML Skill Intelligence Service unavailable: ML Service responded with HTTP 422: ...
    at SkillService._callMlService (backend/services/skill.service.js:90:22)
    at SkillService.analyzeCandidate (backend/services/skill.service.js:282:24)
    at SkillService.getGaps (backend/services/skill.service.js:468:19)
    at SkillController.getGaps (backend/controllers/skill.controller.js:81:37)
```

---

## 3. End-to-End Architectural Data Flow

```mermaid
sequenceDiagram
    autonumber
    actor Candidate as Candidate Browser
    participant Hub as SkillIntelligenceHub (React)
    participant Ctrl as SkillController (Express)
    participant Svc as SkillService (Node.js)
    participant Mongo as MongoDB
    participant MySQL as MySQL
    participant ML as FastAPI ML Service (Python)

    Candidate->>Hub: Mount Dashboard
    Hub->>Ctrl: GET /api/v1/skills/gaps?targetRole=Full+Stack+Developer (with AbortSignal)
    Ctrl->>Svc: getGaps(candidate, targetRole)
    Svc->>Mongo: Find SkillGapAnalysis (isLatest: true)
    alt Analysis Exists in Cache
        Mongo-->>Svc: Return cached gap document
        Svc-->>Ctrl: Sanitize & Return
        Ctrl-->>Hub: HTTP 200 { success: true, data: ... }
    else No Analysis Found (Cold Start / StrictMode)
        Note over Svc: Check in-flight Promise deduplication map
        Svc->>MySQL: Fetch Profile (headline, bio)
        Svc->>Mongo: Fetch Resumes, CodeSubmissions, Interviews
        Svc->>ML: POST /internal/v1/skills/analyze (payload with normalized fields)
        Note over ML: Normalize skills, match semantics, calculate gaps & recommendations
        ML-->>Svc: HTTP 200 { competencies (Dict), gap_analysis, recommendations }
        Svc->>Svc: Flatten Dicts, calibrate score (0-100), map enums to Mongoose
        Svc->>Mongo: Atomically save CandidateSkillProfile & SkillGapAnalysis
        Svc-->>Ctrl: Return sanitized gapAnalysis
        Ctrl-->>Hub: HTTP 200 { success: true, data: gapAnalysis }
    end
    Hub-->>Candidate: Render Alignment Gauge, Gaps & Recommendations
```

---

## 4. Source Code Modifications Applied

### 4.1 Python ML Service (`ml-service/app/models/schemas.py`)
- Imported `model_validator` from Pydantic.
- Enhanced `ProjectEvidencePayload` with `@model_validator(mode="before")` to automatically map `project_title` to `title` and vice-versa.
- Enhanced `CandidateEvidenceSources` to accept both `coding_assessments` and `coding_submissions`.
- Updated `TechnicalInterviewPayload.overall_score` and `HumanInterviewerPayload` depth scores validation to `ge=0.0, le=100.0`.

### 4.2 Python ML Service (`ml-service/app/api/skill_routes.py`)
- Added missing `CompetencyItem` import to resolve `NameError: name 'CompetencyItem' is not defined`.

### 4.3 Python ML Service (`ml-service/app/services/competency_analyzer.py` & `gap_analyzer.py`)
- Calibrated interview score normalization:
  ```python
  raw_score = interview.overall_score
  tech_prof = min(1.0, max(0.0, (raw_score / 100.0) if raw_score > 10.0 else (raw_score / 10.0)))
  ```
- Provided fallback for unknown target roles defaulting to software engineer or first catalog profile.

### 4.4 Node.js Backend Models (`CandidateSkillProfile.js` & `SkillGapAnalysis.js`)
- Broadened `sourceType` enum in `CandidateSkillProfile` to include `'project'` and `'human_interview'`.
- Broadened `importance` enum in `SkillGapAnalysis` to accept `['CORE', 'IMPORTANT', 'NICE_TO_HAVE', 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW']`.
- Broadened `status` enum to accept `['MET', 'PARTIAL', 'PARTIALLY_MET', 'GAP', 'CRITICAL_GAP', 'UNASSESSED']`.
- Provided safe default fallbacks for `targetPlatformModule` and `actionUrl` in `recommendationItemSchema`.

### 4.5 Node.js Backend Service (`backend/services/skill.service.js`)
- **In-Flight Request Deduplication**: Implemented `_inFlightAnalyses = new Map()` keyed by `${candidateKey}:${targetRole}` so concurrent calls await the exact same evaluation Promise.
- **Robust Field Extraction**: Flattened dictionary responses (`Object.values(mlResponse.competencies).flat()`) to prevent `.map is not a function`.
- **Target Module & URL Mapping**: Mapped Python recommendation items to valid platform modules (`coding_playground`, `technical_interview`, etc.).
- **HTTP 503 vs 500 Handling**: Translated network errors, timeouts, and ECONNREFUSED into `ApiError.serviceUnavailable` (503) instead of unhandled 500.
- **Legacy Record Sanitizers**: Added `_sanitizeProfile` and `_sanitizeGapAnalysis` to ensure missing database fields are populated with clean defaults.

### 4.6 Frontend (`frontend/src/api/index.js` & `SkillIntelligenceHub.jsx`)
- Updated `skillAPI` methods to accept optional `config` parameters (allowing Axios `signal` passing).
- Integrated `AbortController` in `useEffect` to abort stale requests on unmount/re-render under React StrictMode without toast spam.

---

## 5. Comprehensive 14-Scenario Regression Audit Results

The regression suite `backend/scripts/test_skill_gap_investigation_regression.js` was executed against the running backend server (`http://localhost:5000`) and ML service (`http://localhost:8000`).

```
================================================================================
ML-01 SKILL GAP API HTTP 500 — COMPREHENSIVE 14-SCENARIO REGRESSION AUDIT
================================================================================

Connected to MongoDB.

--> Running Scenario 1: New Candidate With No Prior Evidence
[PASS] Test 1: HTTP 200 returned for unassessed candidate (Status: 200)
[PASS] Test 1: Success flag is true (Success: true)
[PASS] Test 1: roleAlignmentScore is safely calibrated to 0 for unassessed candidate (Score: 0)
[PASS] Test 1: Evaluated requirements returned (Count: 14)
[PASS] Test 1: Zero requirements marked as MET without evidence (Met: 0)

--> Running Scenario 2: Candidate With Resume Evidence Only
[PASS] Test 2: HTTP 200 for resume-only candidate (Status: 200)
[PASS] Test 2: HTTP 200 for profile retrieval (Status: 200)
[PASS] Test 2: Resume-only candidate has 0 DEMONSTRATED skills (unverified claims alone do not award mastery) (Demonstrated: 0)
[PASS] Test 2: Resume claims are appropriately classified under NEEDS_ASSESSMENT (Needs Assessment: 1)

--> Running Scenario 3: Candidate With Project Evidence Only
[PASS] Test 3: HTTP 200 with MySQL user profile project evidence (Status: 200)
[PASS] Test 3: Target role preserved (Role: Full Stack Developer)

--> Running Scenario 4: Candidate With Coding Playground Evidence Only
[PASS] Test 4: HTTP 200 with coding assessment evidence (Status: 200)
[PASS] Test 4: HTTP 200 for profile with coding evidence (Status: 200)
[PASS] Test 4: JavaScript competency identified from coding submission (Skill: JavaScript)

--> Running Scenario 5: Candidate With Mock Interview Evidence Only
[PASS] Test 5: HTTP 200 with mock interview score (score > 10.0 handled safely) (Status: 200)

--> Running Scenario 6: Candidate With All 4 Evidence Sources
[PASS] Test 6: HTTP 200 for multi-evidence candidate (Status: 200)
[PASS] Test 6: Multi-source evidence produces positive role alignment score (Score: 18.4%)

--> Running Scenario 7: Missing targetRole query parameter
[PASS] Test 7: Missing targetRole defaults to Full Stack Developer (TargetRole: Full Stack Developer)
[PASS] Test 7: Correct default role returned (Role: Full Stack Developer)

--> Running Scenario 8: Invalid targetRole (Fallback Gracefully)
[PASS] Test 8: HTTP 200 for unknown targetRole with graceful fallback (Status: 200)
[PASS] Test 8: Success true without crashing (Success: true)

--> Running Scenario 9: Unavailable Python Service Error Handling
[PASS] Test 9: _callMlService translates ECONNREFUSED/fetch failure into HTTP 503 ApiError (Threw 503: true)

--> Running Scenario 10: Missing MongoDB Profile Auto-Analysis
[PASS] Test 10: Verified no profile initially in MongoDB (PreCount: 0)
[PASS] Test 10: HTTP 200 on initial profile fetch (on-the-fly generated) (Status: 200)
[PASS] Test 10: Profile persisted in MongoDB with isLatest: true (PostCount: 1)

--> Running Scenario 11: Legacy Incomplete MongoDB Document Sanitization
[PASS] Test 11: HTTP 200 for legacy document (Status: 200)
[PASS] Test 11: evaluatedRequirements defaulted to Array (Type: object)
[PASS] Test 11: recommendations defaulted to Array (Type: object)
[PASS] Test 11: gapBreakdown defaulted to safe object

--> Running Scenario 12: Simultaneous Concurrent Requests (In-Flight Deduplication)
[PASS] Test 12: Both concurrent requests return HTTP 200 (A: 200, B: 200)
[PASS] Test 12: Both requests received identical analysisId from deduplicated Promise (Id: sk_anl_e90a1b8c4d5a)
[PASS] Test 12: Exactly one record saved in database despite simultaneous initial requests (Saved records: 1)

--> Running Scenario 13: Unauthorized Access (No Token)
[PASS] Test 13: HTTP 401 Unauthorized returned without token (Status: 401)

--> Running Scenario 14: Cross-Candidate Access Attempt by Candidate Role
[PASS] Test 14: HTTP 403 Forbidden when candidate attempts recruiter route (Status: 403)

================================================================================
REGRESSION AUDIT SUMMARY
================================================================================
Total Assertions: 34
Passed: 34
Failed: 0

ALL 14 REGRESSION SCENARIOS PASSED WITH 100% SUCCESS.
```

---

## 6. Verification Checklist

- [x] Exact failing source statement and stack trace identified and reported.
- [x] Candidate with no prior evidence handled gracefully (returns HTTP 200, roleAlignmentScore = 0, no 500).
- [x] Candidate with resume evidence only handled gracefully (skills mapped, 0 DEMONSTRATED).
- [x] Candidate with incomplete legacy records handled cleanly via sanitizers.
- [x] All Pydantic schema validation mismatches resolved (`project_title`, coding fields, score bounds).
- [x] React StrictMode double invocation handled cleanly via `AbortController` and in-flight Promise deduplication.
- [x] Downstream ML service downtime cleanly returns HTTP 503 Service Unavailable instead of generic 500.
- [x] Frontend production bundle built cleanly (`npm run build` completed in 7.93s with 0 errors).
- [x] Full automated regression suite created and passing (34/34 assertions passed).
