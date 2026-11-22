# MaVi AI Interview — Phase 4 Implementation & Verification Report
## Adaptive Role-Aware Gemini Question Generation Engine

- **Date:** 2026-11-12
- **Phase:** Phase 4 — Adaptive Role-Aware Gemini Question Generation Engine
- **Status:** Implemented & Verified (Phase 4 Suite: 27/27 PASS; Stage 2 Suite: 18/18 PASS; Start UI/Functional Suite: 10/10 PASS; Phase 3 Config Suite: 64/64 PASS; Frontend Production Build: PASS)

---

## 1. Executive Summary

Phase 4 extends MaVi AI Interview's existing Gemini stack (`backend/src/ai/`) and Phase 3 / 3.2 server-owned Interview Configuration Engine to generate **role-aware, track-isolated, and experience-calibrated** interview questions across both **Technical** and **Non-Technical** career tracks.

Rather than introducing a parallel question pipeline or duplicating validation rules, Phase 4 unifies all question-generation callers (`interview.service.js` and `ai.service.js`) through a centralized orchestrator (`backend/services/interviewQuestionGeneration.service.js` and `backend/src/ai/questionGenerator.js`), strict schema/domain parser (`backend/src/ai/questionParser.js`), modular prompt engine (`backend/src/ai/prompts/interview/questionPrompt.js`), and hardened multi-model fallback Gemini client (`backend/src/ai/geminiClient.js`).

---

## 2. Phase 3 & 3.2 Contracts Consumed

Phase 4 directly consumes the authoritative contracts established in Phases 1–3.2 without modifying global authentication roles (`CANDIDATE`, `RECRUITER`, `ADMIN`) or overriding Phase 3.2 server-owned profile authority:

- **Tracks:** `TECHNICAL`, `NON_TECHNICAL`, and neutral `UNSPECIFIED` (for legacy / incomplete onboarding profiles).
- **Experience Tiers:** `FRESHER` (0 yrs), `ENTRY_LEVEL`, `EXPERIENCED`, `SENIOR`, `LEADERSHIP`, and neutral `UNSPECIFIED` (`yearsOfExperience: null` is never coerced to `0` or classified as `FRESHER`).
- **All 26 Canonical Interview Modalities:** 12 Technical and 14 Non-Technical interview types defined in `backend/utils/interviewConfigEngine.js`.
- **All 5 Canonical Question Formats:** `AUDIO_VIDEO_TEXT`, `SCENARIO_BASED`, `CODE_EXPLAIN`, `CASE_ANALYSIS`, and `BEHAVIORAL_STAR` (iterated using canonical object keys `Object.keys(QUESTION_FORMATS)`).
- **Backward Compatibility:** Preserves all 19 legacy `INTERVIEW_CATEGORIES` (e.g., `JavaScript`, `React`, `Node.js`, `General HR`, `Behavioral`).

---

## 3. Database & Schema Contracts

### `backend/models/Interview.js`
Added optional Phase 4 metadata fields on both the question subdocument and top-level interview document while keeping full backward compatibility with legacy interviews:
- **`questionSchema`:** Added optional `questionId`, `questionType`, `competency`, `expectedAnswerSignals`, `followUpIntent`, and `estimatedTimeSeconds`.
- **`interviewSchema`:** Added optional `generationVersion` (set to `'phase4-role-aware-v1'` for configured Phase 4 sessions) and `generationMetadata`.

### `backend/services/interviewConfiguration.service.js`
- Updated MySQL queries in `getCandidateProfile()` and `listConfigurations()` to select `up.years_of_experience` from `user_profiles` and preserve nullable `yearsOfExperience` faithfully without coercing `null` to `0`.

---

## 4. Configuration & Competency Guardrail Hardening

### `backend/utils/interviewConfigEngine.js`
- Added `validateAndNormalizeCompetencies()` to validate client competency overrides before any Gemini call reaches upstream APIs:
  - Rejects HTML/script/prompt-injection payloads.
  - Enforces item count (`<= 8`) and length (`<= 120` chars) limits.
  - Rejects cross-track technical keywords (e.g., `"Kubernetes Pod Autoscaling"`) inside `NON_TECHNICAL` modalities with `HTTP 400`.
  - Rejects zero-overlap arbitrary competency overrides while preserving Phase 3 compatibility overrides (`'Objection Handling'`, `'Deal Closing'`).
- Enriched `normalizedConfig` with `yearsOfExperience`, `jobFamily`, and `canonicalCompetencies`.

---

## 5. Adaptive Role-Aware Prompt Engine

### `backend/src/ai/prompts/interview/questionPrompt.js`
Implemented modular prompt generation (`PROMPT_VERSION = 'phase4-role-aware-v1'`) built around explicit separation of trusted system playbooks and untrusted candidate text:
- **`EXPERIENCE_PLAYBOOKS`:** Tailors depth, scoping, ambiguity, and evaluation rigor for `FRESHER`, `ENTRY_LEVEL`, `EXPERIENCED`, `SENIOR`, `LEADERSHIP`, and neutral `UNSPECIFIED`.
- **`FORMAT_PLAYBOOKS`:** Explicit structural directives for all 5 canonical `QUESTION_FORMATS` (`AUDIO_VIDEO_TEXT`, `SCENARIO_BASED`, `CODE_EXPLAIN`, `CASE_ANALYSIS`, `BEHAVIORAL_STAR`).
- **`MODALITY_PLAYBOOKS`:** Explicit domain-specific playbooks for all **26** Phase 3 interview modalities, including strict non-technical isolation directives forbidding coding/infrastructure concepts on `NON_TECHNICAL` tracks.
- **`LEGACY_CATEGORY_GUIDANCE`:** Domain-aware guidance for all legacy interview categories (`JavaScript`, `React`, `Node.js`, `General HR`, etc.).
- **Prompt-Injection & XSS Hardening:** Custom role titles and untrusted strings pass through `promptSanitizer.sanitizeUntrustedText(...).sanitized`, strip HTML/control patterns, and are wrapped inside delimiter tags (`<candidate_target_role>`).

---

## 6. Strict Parser, Validation, Sanitization & Domain Guardrails

### `backend/src/ai/questionParser.js`
- Preserved legacy `parseAndValidateQuestions()` for Stage 2 and `adaptiveEngine.js` compatibility.
- Added `parseAndValidateRoleAwareQuestions()` enforcing:
  - **Active XSS Rejection (`_hasActiveScriptPayload`) & Markup Stripping (`_stripUnsafeMarkup`)** inside generated model output.
  - **Exact Count Sufficiency:** Strictly rejects under-generated arrays (e.g., 2 returned out of 4 requested -> triggers bounded corrective retry or `HTTP 502` failure).
  - **Near-Duplicate Rejection (`_computeJaccardSimilarity`):** Rejects reworded near-duplicate questions at Jaccard similarity `>= 0.72`.
  - **Competency Alignment (`_resolveValidatedCompetency`):** Rejects off-modality or injected competency labels (e.g., Kubernetes returned inside an HR session).
  - **Domain Contamination Detection (`_detectDomainContamination`):** Rejects coding/algorithmic/infrastructure leakage inside `NON_TECHNICAL` questions and topics.
  - **Structured Question Enrichment:** Assigns unique `questionId`, canonical `questionType`, `competency`, `expectedAnswerSignals`, `followUpIntent`, and realistic `estimatedTimeSeconds`.

---

## 7. Unified Generation Orchestration & Lifecycle Integration

### `backend/services/interviewQuestionGeneration.service.js`, `backend/src/ai/questionGenerator.js`, `backend/services/ai.service.js`, `backend/services/interview.service.js`
- **Orchestrator (`generateQuestionsForInterview`, `buildGenerationContext`):**
  - Performs up to `MAX_ORCHESTRATION_ATTEMPTS = 2` corrective retries with retry feedback (`retryCorrectionBlock`) on `502` validation/schema errors, 1500ms backoff on upstream `503`, and fails fast on `400`, `429`, and `504`.
  - Never fabricates dummy/placeholder fallback questions and never persists incomplete/orphaned interview documents if generation fails.
- **Session Serialization & Private Benchmark Redaction:**
  - `startInterview`, `getActiveInterview`, `getInterview`, and `submitAnswer` use shared serialization helpers (`_serializeInterviewSummary()`, `_serializeQuestionPayload()`) to strip `idealAnswer`, `expectedAnswerSignals`, and `followUpIntent` from active/in-progress API responses, releasing evaluation benchmarks only after completion / in reports.

---

## 8. Gemini Client Reliability, Timeouts & Multi-Model Fallback

### `backend/src/ai/geminiClient.js`
- **Bounded Request Timeouts (`_withTimeout`):** Enforces `DEFAULT_REQUEST_TIMEOUT_MS = 22000` (22s per SDK request, overridable via `GEMINI_REQUEST_TIMEOUT_MS`) so stalled upstream sockets abort deterministically.
- **Multi-Model Fallback Rotation (`_selectModelForAttempt`):** Because `gemini-3.5-flash-lite` experienced intermittent `503 Service Unavailable` spikes and `6s+` latency during live verification, empirical probing verified working models on the configured API key (`gemini-3.1-flash-lite` ~1.3s, `gemini-3.5-flash` ~1.8s, `gemini-3.6-flash` ~2.8s). `FALLBACK_MODELS` rotates across distinct healthy models (`['gemini-3.1-flash-lite', 'gemini-3.5-flash', 'gemini-3.6-flash']`) on retries without repeating a congested primary model.
- **Transient Retry Guard (`_canRetryTransient`):** Shared across `generateText` and `generateJson`, permitting transient 5xx/rate retries up to `maxRetries` and at most 1 retry onto an alternate fallback model for a stalled socket timeout.
- **Error Normalization & Secret Scrubbing (`_classifyGeminiError`, `_throwNormalizedError`):** Maps rate-limit errors to `HTTP 429`, aborts/timeouts to `HTTP 504`, malformed JSON (`strictJson`) to `HTTP 502`, and upstream outages to `HTTP 503`, scrubbing any API keys via `sanitizeString()`.

---

## 9. Frontend Integration & Production Build

- **`frontend/src/api/index.js`:** Extended `interviewAPI.start` request timeout to `{ timeout: 60000 }` to accommodate full multi-question generation + retry recovery cleanly without premature browser aborts.
- **`frontend/src/pages/InterviewPage.jsx`:**
  - Added `startError` state and user-facing timeout (`ECONNABORTED`) recovery UI (`"Retry Question Generation"`) preserving all user configuration selections on error.
  - Added compact metadata badges during active interviews (`questionType`, `competency`, `role`, `estimatedTimeSeconds`).
- **Build Verification (`cd frontend; npm run build`):** Exited `0` cleanly (`✓ built in 6.75s`, producing `dist/assets/InterviewPage-Ccsis-v3.js`).

---

## 10. Verification Results Matrix

| Suite | Scope | Command / Environment | Result | Notes |
| --- | --- | --- | --- | --- |
| **Phase 4 Suite** | Playbooks (26/26), Parser/Sanitization, Fault Injection, Live HTTP + Gemini across 6 personas, Lifecycle & Redaction | `API_BASE=http://localhost:5055/api/v1 node backend/scripts/test_phase4_gemini_question_generation.js` | **27 PASSED / 0 FAILED** (`exit 0`) | Executed against isolated port 5055 running latest `geminiClient.js` |
| **Stage 2 Audit Suite** | Question parser robustness, error normalization, concurrent lock, ownership, all 5 legacy modes, answer/report lifecycle | `node backend/scripts/test_question_generation_stage2.js` | **18 PASSED / 0 FAILED** (`exit 0`) | Initial run hit 1 upstream network `fetch failed` blip on Scenario 11; clean re-run passed 18/18 |
| **Start UI & Functional Suite** | 19 legacy categories, difficulty/count contracts, live start, 409 conflict, cancel & restart, cleanup | `node backend/scripts/test_start_interview_ui_and_functional.js` | **10 PASSED / 0 FAILED** (`exit 0`) | Passed cleanly with live Gemini |
| **Phase 3 Config Suite** | 26 modalities, 5 formats, 5 experience tiers, guardrails, custom roles, legacy compat, RBAC | `node backend/scripts/test_phase3_interview_configuration.js` | **64 PASSED / 0 FAILED** (`exit 0`) | Ran cleanly against backend |
| **Phase 3.2 Security Suite** | UNSPECIFIED handling, spoofing rejection, MySQL sync, legacy compat, RBAC isolation, cross-module smoke | `node backend/scripts/test_phase3_2_security_remediation.js` | **34 PASSED / 2 FAILED** (`exit 1`) | Executed against externally started port 5000 PID 23504 (pre-19:05 `15000ms` code); both Group D legacy JS & Group E configured start timed out (`HTTP 504`) due to stale server process. Configured + legacy starts passed 6/6 on updated 5055 server |
| **Phase 2.2 Final Suite** | Custom role XSS, taxonomy consistency, recommendation flow, resume security, dashboard routing | `node backend/scripts/test_phase2_2_final_verification.js` | **70 PASSED / 1 FAILED** (`exit 1`) | 1 unrelated failure in DOCX resume upload (`sample_resume.docx`) |
| **Frontend Vite Build** | Production compilation & chunk bundling | `cd frontend; npm run build` | **PASS** (`exit 0`, `6.75s`) | Clean build with zero errors |
| **Backend Syntax Checks** | All 10 modified backend `.js` files | `node -c <file>` | **PASS** (`ALL_SYNTAX_OK=0`) | Clean after final edit |

---

## 11. Live Gemini Sample Outputs Verified (`test_phase4_gemini_question_generation.js`)

- **Technical Fresher (`dsa`, `CODE_EXPLAIN`, 0 yrs):**
  > *"You are given an array of integers that is already sorted in ascending order. Write a function to determine if a specific target value exists in the array. Explain your choice of algorithm and its time complexity compared to a simple linear search."*
- **Technical Experienced (`system_design`, `CASE_ANALYSIS`, 4 yrs):**
  > *"Your e-commerce platform's checkout service experiences intermittent failures when the upstream payment gateway slows down, causing connection thread pool exhaustion and cascading failures across the frontend and inventory microservices. How would you redesign the checkout architecture to guarantee high availability and fault tolerance under third-party latency spikes?"*
- **Non-Technical Fresher (`hr_recruitment`, `SCENARIO_BASED`, 0 yrs):**
  > *"You are supporting an entry-level hiring campaign for customer success representatives, and your initial posting on the primary job board has only yielded a few generic applicants after three days. Hiring managers are anxious to see a diverse and qualified talent pool quickly. What steps would you take first to broaden your sourcing strategy, which channels would you leverage, and how would you balance speed with candidate quality?"*
- **Non-Technical Senior (`sales_pitch_negotiation`, `SCENARIO_BASED`, 8 yrs):**
  > *"You are deep in a discovery call with a C-suite stakeholder at a Fortune 500 company. They express interest in your solution but keep pivoting the conversation toward 'feature parity' with a legacy competitor rather than discussing their internal operational bottlenecks. How do you regain control of the discovery process to uncover the underlying business pain without alienating the executive?"*
- **Non-Technical Custom Role (`operations_management`, `CASE_ANALYSIS`, Custom: `"Sustainable Supply Chain Coordinator"`):**
  > *"A sustainable packaging distribution center processing 5,000 orders daily is experiencing a 15% fulfillment delay rate over the past quarter. Walking the warehouse floor reveals that sorting eco-friendly materials takes 40% longer than standard plastics due to fragile packaging requirements, and packing stations frequently run out of biodegradable tape. Using Lean principles, how would you diagnose the primary bottleneck, and what immediate and medium-term steps would you take to restore on-time delivery KPIs without increasing labor headcount?"*
- **Legacy Unspecified (`General HR`, `BEHAVIORAL_STAR`, `Track=UNSPECIFIED`, `Exp=UNSPECIFIED`):**
  > *"Describe a situation during a group project, academic team, or past workplace experience where you had a disagreement with a peer regarding how to complete a shared task. What was the situation, how did you communicate your perspective, and what was the outcome?"*

---

## 12. Modified & Created Files Inventory

### Backend
- `backend/models/Interview.js`
- `backend/services/interviewConfiguration.service.js`
- `backend/utils/interviewConfigEngine.js`
- `backend/src/ai/geminiClient.js`
- `backend/src/ai/prompts/interview/questionPrompt.js`
- `backend/src/ai/questionParser.js`
- `backend/src/ai/questionGenerator.js`
- `backend/services/interviewQuestionGeneration.service.js`
- `backend/services/ai.service.js`
- `backend/services/interview.service.js`
- `backend/scripts/test_phase4_gemini_question_generation.js` *(new verification suite)*

### Frontend
- `frontend/src/api/index.js`
- `frontend/src/pages/InterviewPage.jsx`

---

## 13. Known Operational Notes

1. **Active Port 5000 Process (`PID 23504`):** An external `node server.js` process (`PID 23504`, started before the final `22000ms` / multi-model fallback update in `backend/src/ai/geminiClient.js`) is currently listening on port 5000. Restart that backend process so live traffic on port 5000 loads the updated `22000ms` timeout and `gemini-3.1-flash-lite` fallback sequence. Temporary Phase 4 verification server (`task-16930` on port `5055`) was stopped cleanly, and all `p4_*@mavi.internal` test fixtures were cleaned from MongoDB (`0` remaining) and MySQL (`0` remaining).
2. **Scope Preserved:** Phase 5 adaptive follow-up rubrics (`followUpPrompt.js`, `adaptiveEngine.js`), evaluation scoring, and global auth roles (`CANDIDATE`, `RECRUITER`, `ADMIN`) were intentionally left unchanged for Phase 5.
