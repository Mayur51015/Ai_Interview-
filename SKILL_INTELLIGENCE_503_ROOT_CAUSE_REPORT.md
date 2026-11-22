# MaVi AI Interview — Skill Intelligence HTTP 503 Root Cause Investigation & Verification Report

**Incident / Issue:** `POST http://localhost:5173/api/v1/skills/analyze` returning `HTTP 503 Service Unavailable`  
**Frontend Stack Trace Origin:**
- `frontend/src/api/index.js:249` (`skillAPI.analyze`)
- `frontend/src/components/dashboard/candidate/SkillIntelligenceHub.jsx:117` (`loadSkillIntelligence`, `isTrigger = true`)
- `frontend/src/components/dashboard/candidate/SkillIntelligenceHub.jsx:143` (`console.error('Failed to load skill intelligence:', err)`)
- `frontend/src/components/dashboard/candidate/SkillIntelligenceHub.jsx:169` (`handleReanalyze`)
- `frontend/src/components/dashboard/candidate/CandidateDashboard.jsx:216` (`<SkillIntelligenceHub candidate={candidate} />`)
**Status:** **RESOLVED & HARDENED (41/41 Automated Assertions Passed, 36/36 Phase 6.3.2 Regression Assertions Passed, Frontend Production Build 0 Errors)**  
**Verification Date:** November 20, 2026

---

## 1. Executive Summary & Exact Root Cause

### Confirmed Root Cause
The `HTTP 503 Service Unavailable` error returned to the frontend was **NOT** an Express crash, MongoDB failure, or MySQL query timeout. Rather, it was triggered when the backend Express service (`http://localhost:5000`) attempted to invoke the upstream **Python FastAPI ML Microservice** (`http://localhost:8000/internal/v1/skills/analyze`) while the FastAPI process was stopped/unbound.

```mermaid
sequenceDiagram
    autonumber
    actor Candidate as Candidate Browser
    participant Vite as Vite Dev Proxy (:5173)
    participant Express as Express Gateway (:5000)
    participant MongoMySQL as MongoDB / MySQL
    participant MLService as FastAPI ML Engine (:8000)

    Candidate->>Vite: POST /api/v1/skills/analyze { targetRole: "Full Stack Developer" }
    Vite->>Express: Proxy to /api/v1/skills/analyze
    Express->>Express: Authenticate JWT (req.user = Candidate)
    Express->>MongoMySQL: Aggregate Candidate Evidence (Resumes, Interviews, Projects)
    MongoMySQL-->>Express: Evidence Payload
    Express->>MLService: POST http://localhost:8000/internal/v1/skills/analyze
    Note over MLService: IF SERVICE OFFLINE / UNBOUND
    MLService--xExpress: fetch failed (ECONNREFUSED)
    Note over Express: SkillService._callMlService catches ECONNREFUSED<br/>throws ApiError.serviceUnavailable(...)
    Express->>Candidate: HTTP 503 Service Unavailable
    Note over Candidate: SkillIntelligenceHub previously displayed<br/>transient toast without persistent error UI
```

### Empirical Runtime Evidence
1. **Network Probe:** Prior to starting the service, `Get-NetTCPConnection -LocalPort 8000` returned `No matching MSFT_NetTCPConnection objects found`.
2. **Direct Reproduction:** Calling `fetch('http://localhost:5000/api/v1/skills/analyze')` threw:
   ```
   fetch failed (cause: ConnectTimeout / ECONNREFUSED)
   ApiError.serviceUnavailable: ML Skill Intelligence Service unavailable: fetch failed
   ```
3. **Health Check Once Started:** Starting the FastAPI service (`python -m uvicorn app.main:app --host 0.0.0.0 --port 8000`) and querying `http://localhost:8000/internal/v1/health` immediately returned:
   ```json
   {
     "status": "HEALTHY",
     "service": "mavi-ml-skill-engine",
     "version": "1.0.0",
     "taxonomy_size": 50,
     "roles_count": 7,
     "embedding_model": "sentence-transformers/all-MiniLM-L6-v2",
     "embedding_engine": "sentence-transformers"
   }
   ```
   Once port 8000 was bound and healthy, `POST /api/v1/skills/analyze` returned **HTTP 200 OK** with valid `skillProfile` and `gapAnalysis`.

---

## 2. Request Flow & Architectural Gaps Identified

### Request Path Tracing
1. **Frontend:** User loads Candidate Dashboard (`CandidateDashboard.jsx:216`) or clicks "Re-Analyze Skills" in `SkillIntelligenceHub.jsx:169`.
2. **API Client:** `skillAPI.analyze` in `frontend/src/api/index.js:249` executes Axios `api.post('/skills/analyze', data)`.
3. **Vite Proxy:** Forwarded from `http://localhost:5173/api/v1/skills/analyze` to `http://localhost:5000/api/v1/skills/analyze`.
4. **Express Middleware:**
   - Security headers, CORS, rate limiting, and JWT authentication (`authenticate` middleware).
   - Validates user identity and maps `req.user.id` (UUID) to MySQL and MongoDB candidate documents.
5. **Express Controller:** `skillController.analyzeSkills` validates input (`targetRole` under 100 characters, weights between 0.0 and 1.0) and calls `skillService.analyzeCandidate`.
6. **Express Service:** `skillService.collectCandidateEvidence` gathers latest ATS resume data, mock technical interview evaluations, and portfolio projects from MongoDB and MySQL.
7. **Inter-Service Bridge:** `skillService._callMlService('/internal/v1/skills/analyze', 'POST', payload)` attaches `X-Internal-Service-Key` header and sends HTTP request to `http://localhost:8000`.

### Gaps Identified & Remediated
| Component | Prior Implementation Deficiency | Engineering Remediation |
|---|---|---|
| **Express Upstream Client** | `_callMlService` had **no bounded timeout**. If ML service stalled or took long to download embeddings, requests could hang indefinitely. | Added `AbortSignal.timeout(15000)` (15s bounded timeout) to node fetch options. |
| **Transient Faults** | No retry mechanism for transient network glitches (`ECONNRESET`, `ETIMEDOUT`, 502/503/504). | Added controlled 1-retry with 750ms backoff on transient network faults before failing. |
| **Error Contract & Headers** | `ApiError.serviceUnavailable` returned simple string; no machine-readable codes or HTTP `Retry-After` header. | Enhanced `ApiError.serviceUnavailable` with structured metadata (`code: 'ML_SERVICE_UNAVAILABLE'`, `retryAfter: 10`, `retryable: true`) and Express `errorHandler` now sets `Retry-After: 10` header. |
| **Concurrent Deduplication** | `analyzeCandidate` had no in-flight promise deduplication (only `getProfile` and `getGaps` did). Rapid clicking spawned parallel heavy ML runs and duplicate DB writes. | Implemented in-flight Promise deduplication in `analyzeCandidate` via `_inFlightAnalyses` keyed by `${candidateId}:${targetRole}`. |
| **Frontend UI State** | `SkillIntelligenceHub.jsx` had no `error` state, no persistent error banner, and no dedicated UI when 503 occurred. Only a vanishing toast was shown. | Added structured `error` state, full-card Warning state for cold starts with Retry button, dismissible inline warning banner for cached views, and button disabled states during analysis. |

---

## 3. Implementation Details

### 3.1 Backend Service Hardening (`backend/services/skill.service.js`)
- Added bounded 15-second timeout via `AbortSignal.timeout(15000)`.
- Added controlled retry loop for transient 502/503/504 and `ECONNRESET` errors.
- Added structured `ApiError.serviceUnavailable` with `retryAfter` and machine-readable `ML_SERVICE_UNAVAILABLE` or `ML_SERVICE_TIMEOUT` codes.
- Added in-flight deduplication in `analyzeCandidate`:
```javascript
const candidateKey = `${candidateId}:${targetRole}${weightOverrides ? `:${JSON.stringify(weightOverrides)}` : ''}`;
if (this._inFlightAnalyses.has(candidateKey)) {
  logger.info(`Deduplicating in-flight ML Skill analysis for candidate ${candidateKey}`);
  return await this._inFlightAnalyses.get(candidateKey);
}

const executionPromise = (async () => {
  // Aggregate evidence, invoke ML service, persist MongoDB profiles
})();

this._inFlightAnalyses.set(candidateKey, executionPromise);
try {
  return await executionPromise;
} finally {
  this._inFlightAnalyses.delete(candidateKey);
}
```

### 3.2 Error Middleware & Headers (`backend/middleware/errorHandler.js` & `backend/utils/apiError.js`)
- Updated `ApiError.serviceUnavailable(message, errors, retryAfter = 10)`.
- Updated `errorHandler`:
```javascript
if (err instanceof ApiError) {
  if (err.statusCode === 503) {
    res.setHeader('Retry-After', String(err.retryAfter || 10));
  }
  return ApiResponse.error(res, err.statusCode, safeMessage, err.errors ? sanitizeObject(err.errors) : []);
}
```

### 3.3 Frontend Resilient UI State (`SkillIntelligenceHub.jsx`)
- Introduced `error` state capturing error classification (`service_unavailable`, `bad_request`, `timeout`, `network`).
- If no cached records exist and 503 occurs: renders a dedicated, reassuring Error Card stating that the ML engine is warming up and interview records remain safe, accompanied by a prominent **"Retry Analysis Now"** button.
- If cached data exists but re-analysis fails: displays a non-intrusive, dismissible warning banner above the metrics showing the cached assessment and offering a 1-click **"Retry"** option.
- Controls are strictly disabled (`disabled={analyzing || loading}`) to prevent accidental burst clicks.

---

## 4. Test Verification & Empirical Results

### 4.1 Skill Intelligence Resilience & Fault Suite (`test_skill_intelligence_503_fix.js`)
Execution: `cd backend; node scripts/test_skill_intelligence_503_fix.js`  
Result: **41/41 Passed (100%), 0 Failed**

```
===============================================================
  SKILL INTELLIGENCE HTTP 503 ROOT CAUSE & RESILIENCE VERIFICATION
===============================================================

  ✓ [PASS] Authentic candidate user found in MySQL

--- TEST 1: FastAPI ML Microservice Health Check ---
  ✓ [PASS] ML service responds HTTP 200 to /internal/v1/health
  ✓ [PASS] ML service status is HEALTHY (received: HEALTHY)
  ✓ [PASS] Taxonomy loaded with 50 skills
  ✓ [PASS] Role profiles loaded with 7 roles
  ✓ [PASS] Active embedding engine: sentence-transformers

--- TEST 2: POST /api/v1/skills/analyze Execution ---
  ✓ [PASS] POST /skills/analyze returned HTTP 200 (actual: 200)
  ✓ [PASS] Response envelope has success: true
  ✓ [PASS] Response includes unique analysisId
  ✓ [PASS] Response confirms targetRole: Full Stack Developer
  ✓ [PASS] Skill profile includes competencies array
  ✓ [PASS] Skill profile has totalSkillsEvaluated metric
  ✓ [PASS] Gap analysis has roleAlignmentScore
  ✓ [PASS] Returns actionable recommendations list
  ✓ [PASS] Returns standardized candidate diagnostic disclaimer

--- TEST 3: GET /api/v1/skills/gaps Retrieval ---
  ✓ [PASS] GET /skills/gaps returned HTTP 200 (actual: 200)
  ✓ [PASS] GET /skills/gaps success envelope
  ✓ [PASS] Gaps data matches requested role
  ✓ [PASS] Evaluated requirements array present

--- TEST 4: GET /api/v1/skills/recommendations Retrieval ---
  ✓ [PASS] GET /skills/recommendations returned HTTP 200 (actual: 200)
  ✓ [PASS] GET /skills/recommendations success envelope
  ✓ [PASS] Recommendations array returned
  ✓ [PASS] No deprecated Coding Playground route targets in recommendations

--- TEST 5: Input Validation & Security Constraints ---
  ✓ [PASS] targetRole > 100 chars rejected with HTTP 400 (actual: 400)
  ✓ [PASS] weightOverride > 1.0 rejected with HTTP 400 (actual: 400)

--- TEST 6: Authentication & Authorization Protection ---
  ✓ [PASS] Missing token rejected with HTTP 401 (actual: 401)
  ✓ [PASS] Forged token rejected with HTTP 401 (actual: 401)

--- TEST 7: In-Flight Concurrent Request Deduplication ---
  ✓ [PASS] Simultaneous call 1 and 2 share identical analysisId
  ✓ [PASS] Simultaneous call 2 and 3 share identical analysisId
  ✓ [PASS] In-flight analysis map cleanly cleared after resolution

--- TEST 8: Fault Injection & Graceful HTTP 503 Handling ---
  ✓ [PASS] Offline ML service call threw error
  ✓ [PASS] Error status is 503 (actual: 503)
  ✓ [PASS] Error specifies retryAfter: 10 (actual: 10)
  ✓ [PASS] Error includes ML_SERVICE_UNAVAILABLE code
  ✓ [PASS] Express endpoint returned HTTP 503 (actual: 503)
  ✓ [PASS] Express response includes Retry-After: 10 header (actual: 10)
  ✓ [PASS] Error response envelope success is false
  ✓ [PASS] Error envelope status is 503
  ✓ [PASS] Error envelope contains structured code
  ✓ [PASS] Error indicates client is retryable

--- TEST 9: Bounded Timeout & Recovery Verification ---
  ✓ [PASS] Service recovered to HTTP 200 after fault restoration (actual: 200)

===============================================================
  VERIFICATION RESULTS: 41 PASSED, 0 FAILED
===============================================================
```

### 4.2 Phase 6.3.2 Regression Suite (`test_phase6_3_2_reliability.js`)
Execution: `cd backend; node scripts/test_phase6_3_2_reliability.js`  
Result: **36/36 Passed (100%), 0 Failed**
- Distributed Lifecycle Concurrency: 6/6 passed
- Real Multi-Process Child Concurrency: 4/4 passed
- Private Notes Consistency & Reconciliation: 7/7 passed
- ICE Rate Limiter Runtime & Security: 6/6 passed
- Session Timer & Lockout: 6/6 passed
- Booking Window & Supervisory Override: 6/6 passed
- Clean Test Teardown: 1/1 passed

### 4.3 Frontend Production Build
Execution: `cd frontend; npm run build`  
Result: **Built in 7.35s with 0 errors** (all 1959 modules transformed).

---

## 5. Microservice Lifecycle & Production Recommendations

To prevent the Python FastAPI microservice from becoming unavailable in staging and production environments:

1. **Process Supervision:**
   Use a process manager (such as `pm2`, `supervisord`, or Docker Compose healthchecks) to manage the FastAPI microservice:
   ```yaml
   ml-service:
     build: ./ml-service
     ports:
       - "8000:8000"
     healthcheck:
       test: ["CMD", "curl", "-f", "http://localhost:8000/internal/v1/health"]
       interval: 30s
       timeout: 10s
       retries: 3
       start_period: 40s
     restart: always
   ```
2. **Pre-warming Embeddings:**
   Sentence Transformers embeddings are pre-computed in the background during FastAPI lifespan startup (`main.py:22`). In resource-constrained environments, the built-in Scikit-Learn `TfidfVectorizer` fallback guarantees non-blocking operation without requiring Hugging Face network downloads.
3. **Internal Key Rotation:**
   The `X-Internal-Service-Key` configured in `backend/config/env.js` and `ml-service/app/config.py` enforces service-to-service isolation. Ensure both secrets remain aligned across environment configuration files.
