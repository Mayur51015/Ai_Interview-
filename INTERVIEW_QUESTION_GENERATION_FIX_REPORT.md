# STAGE 2 — AI Interview Question Generation & Parsing Repair: Final Audit Report

**System:** MaVi AI Interview Platform  
**Module:** AI Interview Engine & Session Management  
**Status:** FULLY RESOLVED & EMPIRICALLY VERIFIED  
**Date:** November 9, 2026  
**Auditor:** Senior Backend Engineer, AI Integration Engineer & Full-Stack Architect  

---

## 1. Executive Summary & Root Cause Analysis

### 1.1 The Production Failure
When candidates attempted to start an AI interview session via the Candidate Dashboard (`frontend/src/pages/InterviewPage.jsx`), the application issued an authenticated POST request:

```http
POST /api/v1/interviews/start
Content-Type: application/json

{
  "category": "JavaScript",
  "role": "Full Stack Developer",
  "difficulty": "beginner",
  "totalQuestions": 5
}
```

The server responded with:
```http
HTTP/1.1 500 Internal Server Error
Content-Type: application/json

{
  "success": false,
  "statusCode": 500,
  "message": "Failed to parse AI-generated interview questions"
}
```

### 1.2 End-to-End Execution Trace
Tracing the complete request pipeline revealed four compounding defects across the orchestration chain:

```mermaid
flowchart TD
    UI["Candidate UI (InterviewPage.jsx)"] -->|"POST /api/v1/interviews/start"| Route["interview.routes.js"]
    Route --> Controller["interview.controller.js"]
    Controller --> Svc["interview.service.js"]
    Svc -->|"count: totalQuestions"| AISvc["ai.service.js"]
    AISvc -->|"Param Mismatch: totalQuestions=5"| QGen["questionGenerator.js"]
    QGen -->|"maxOutputTokens: 900"| Gem["geminiClient.js"]
    Gem -->|"Gemini 3.5 API Call"| API["Google Generative AI"]
    API -->|"800+ Thinking Tokens (finishReason: MAX_TOKENS)"| Gem
    Gem -->|"Truncated Output: [... {"| QGen
    QGen -->|"JSON.parse() Throws SyntaxError"| Err["ApiError.internal: Failed to parse..."]
    Err -->|"HTTP 500"| UI
```

### 1.3 Identified Root Causes

1. **Thinking Token Exhaustion & Output Truncation (Primary Culprit):**
   `questionGenerator.js` called `geminiClient.generateProText({ prompt, temperature: 0.2, maxOutputTokens: 900 })`.
   Modern Google Gemini models (e.g. `gemini-3.5-flash`) utilize internal chain-of-thought reasoning (`thoughtSignature`), which consumes ~800 tokens before emitting the first user-visible output token. Consequently, the remaining ~100 tokens were exhausted midway through generating question 1 or 2, causing the candidate response to terminate with `finishReason: "MAX_TOKENS"`.

2. **Brittle String-Slicing Parser:**
   In `questionGenerator.js`:
   ```javascript
   const jsonStart = text.indexOf('[');
   const jsonEnd = text.lastIndexOf(']') + 1;
   const payload = jsonStart !== -1 && jsonEnd !== -1 ? text.substring(jsonStart, jsonEnd) : text;
   const questions = JSON.parse(payload);
   ```
   When the output was truncated before the closing bracket `]`, `jsonEnd` evaluated to `0`, passing the incomplete string to `JSON.parse()`. This threw `SyntaxError: Unexpected end of JSON input`, which was caught and masked as `ApiError.internal('Failed to parse AI-generated interview questions')`.

3. **Parameter Destructuring Mismatch:**
   In `backend/services/interview.service.js`:
   ```javascript
   const questions = await aiService.generateInterviewQuestions({
     category,
     role,
     difficulty,
     count: totalQuestions, // passed 'count'
   });
   ```
   In `backend/services/ai.service.js`:
   ```javascript
   async generateInterviewQuestions({ category, role, difficulty, totalQuestions = 5 }) {
     return questionGenerator.generateInterviewQuestions({ category, role, difficulty, count: totalQuestions });
   }
   ```
   `ai.service.js` destructured `totalQuestions` (which was `undefined` because caller passed `count`), causing `totalQuestions` to fall back to the default of `5` regardless of what the user requested.

4. **Schema Case-Sensitivity Conflict:**
   In `backend/models/Interview.js`, `questionSchema.difficulty` enforces a strict lowercase enum:
   ```javascript
   difficulty: {
     type: String,
     enum: ['beginner', 'intermediate', 'advanced'],
     default: 'beginner',
   }
   ```
   Gemini frequently returns title-cased values (e.g. `"difficulty": "Beginner"` or `"Intermediate"`), causing Mongoose document validation errors upon persistence.

5. **Identical Fragility in Answer Evaluation:**
   `backend/src/ai/answerEvaluator.js` suffered from the exact same token limits (`maxOutputTokens: 700` and `800`) with naive bracket finding, creating risk of HTTP 500 errors during answer submission and overall report generation.

---

## 2. Architecture & Design of the Question Parser Engine

We engineered a centralized, resilient parser in `backend/src/ai/questionParser.js`:

### 2.1 Multi-Stage Normalization Pipeline

```mermaid
flowchart LR
    Raw["Raw AI Output"] --> Strip["Strip Markdown Fences"]
    Strip --> Direct{"Direct JSON.parse?"}
    Direct -->|Success| Unwrap["Unwrap Containers"]
    Direct -->|Fail| Boundary{"Boundary Slicing"}
    Boundary -->|Success| Unwrap
    Boundary -->|Fail| Repair["Truncation Repair (_repairTruncatedArray)"]
    Repair --> Unwrap
    Unwrap --> Normalize["Normalize Schema & Lowercase Enums"]
    Normalize --> Dedupe["Deduplicate & Sequential Index"]
    Dedupe --> Valid["Validated Question Objects"]
```

### 2.2 Key Resiliency Features

1. **Markdown & Conversation Stripping:** Safely strips ```` ```json ```` and conversational preambles/epilogues without regex corruption.
2. **Structural Container Unwrapping:** Handles direct arrays (`[...]`), nested containers (`{ "questions": [...] }`, `{ "interviewQuestions": [...] }`, `{ "data": [...] }`), and single question objects.
3. **Algorithmic Truncation Recovery (`_repairTruncatedArray`):** When token limits truncate output, the parser iteratively searches backward for the last valid object boundary `}` and safely appends `]` to recover all complete questions generated prior to truncation, discarding only the incomplete trailing fragment.
4. **Strict Schema Mapping & Fallbacks:** Maps property aliases (`question`, `prompt`, `question_text`), defaults missing `expectedTopics` from category, maps `idealAnswer`, and enforces lowercase enum validation against `['beginner', 'intermediate', 'advanced']`.
5. **Deduplication:** Normalizes text and eliminates duplicate questions within the same session.

---

## 3. Gemini Model Integration & Token Budgeting

### 3.1 Model Hierarchy & Active Endpoints
Empirical probe verified available Google Gemini models for the production API key:
- `DEFAULT_MODEL`: `gemini-3.5-flash`
- `FALLBACK_MODELS`: `['gemini-3.5-flash', 'gemini-3.5-flash-lite']`
- `DEEP_MODEL`: `gemini-3.5-flash`

### 3.2 Token Allocation Matrix
| Operation | Previous `maxOutputTokens` | New `maxOutputTokens` | Mode |
|---|---|---|---|
| **Question Generation** | 900 (Truncation Risk) | **4096** | `application/json` |
| **Answer Evaluation** | 700 (Truncation Risk) | **2048** | `application/json` |
| **Overall Report Analysis** | 800 (Truncation Risk) | **3072** | `application/json` |
| **General Text** | 512 | **2048** | Text |

### 3.3 Error Code & Candidate Safety Handling
- `candidate.finishReason === 'SAFETY'`: Automatically translated into `ApiError.badRequest('The requested prompt triggered AI safety filters. Please refine the role or category.')`.
- `candidate.finishReason === 'MAX_TOKENS'`: Logged with warning; triggers automatic truncation recovery.
- HTTP 429 / Quota / `RESOURCE_EXHAUSTED`: Automatically triggers retry with exponential jitter; if exhausted, mapped to `ApiError.tooManyRequests` (HTTP 429).
- Network Timeout / `AbortError`: Mapped to `ApiError.gatewayTimeout` (HTTP 504).

---

## 4. Session Lifecycle, Concurrency & Ownership Safety

1. **In-Flight Concurrency Deduplication:**
   Implemented `this.inFlightStarts = new Set()` in `InterviewService`. Simultaneous double-click requests for the same candidate are rejected immediately with HTTP 409 Conflict, preventing duplicate Gemini calls and race conditions.
2. **Corrupted Session Auto-Recovery:**
   If a candidate has an in-progress session with 0 questions (e.g. from an ancient corrupted run), `startInterview` automatically cancels the dead record rather than trapping the candidate.
3. **Active Interview Detection API:**
   Exposed `GET /api/v1/interviews/active` (protected by `interview.read.own`). Returns the candidate's active session and current question.
4. **Candidate Ownership Validation:**
   `submitAnswer`, `completeInterview`, `cancelInterview`, and `getReport` verify `interview.userId.toString() === req.user._id.toString()`, throwing `ApiError.forbidden` (HTTP 403) on unauthorized access.

---

## 5. Frontend Enhancements (`InterviewPage.jsx`)

1. **Active Session Detection on Mount:** Automatically polls `interviewAPI.getActive()`. If an in-progress interview exists, displays a prominent banner detailing the role, category, and current question progress.
2. **One-Click Session Actions:** Candidate can click **"Resume Interview"** to jump directly into the active session without re-starting, or **"Cancel Session"** to discard it and configure a fresh interview.
3. **Button Disabling & Loading State:** The "Start Interview" button is disabled while loading and while an active session exists to prevent race conditions.
4. **Defensive Rendering:** All question displays use null-safe navigation (`question?.questionText || 'Loading question...'`).
5. **Clean Production Build:** Verified via `vite build` (1956 modules transformed, 0 errors).

---

## 6. Empirical Verification & Test Suite Results

The comprehensive test suite `backend/scripts/test_question_generation_stage2.js` was executed directly against MongoDB and the live Gemini GenAI API.

### 6.1 Audit Execution Table

| Scenario # | Test Scenario | Verified Condition | Status |
|:---:|---|---|:---:|
| **1** | **Valid Gemini JSON** | Parses valid JSON array, maps all schema fields, preserves expectedTopics | **PASS** |
| **2** | **Markdown-Wrapped JSON** | Strips ```` ```json ```` code fences, normalizes difficulty to lowercase | **PASS** |
| **3** | **Surrounding Conversational Text** | Extracts `[ ... ]` array from surrounding polite text and greetings | **PASS** |
| **4** | **Empty Response** | Throws typed `ApiError.internal` on empty/blank AI response without crashing | **PASS** |
| **5** | **Malformed Response** | Safely rejects invalid tokens/XML without uncaught exceptions | **PASS** |
| **6** | **Truncated Response Recovery** | `_repairTruncatedArray` recovers complete question from truncated stream | **PASS** |
| **7** | **Missing Question Fields** | Safely defaults `expectedTopics`, `idealAnswer`, and `difficulty` from context | **PASS** |
| **8** | **Invalid Question Types** | Filters out `null`, numbers, and short strings (< 5 chars); preserves valid objects | **PASS** |
| **9** | **Gemini Quota Error Simulation** | Maps 429 / `RESOURCE_EXHAUSTED` to `ApiError.tooManyRequests` (HTTP 429) | **PASS** |
| **10** | **Gemini Timeout Simulation** | Maps `AbortError` / timeout to `ApiError.gatewayTimeout` (HTTP 504) | **PASS** |
| **11** | **Successful Session Creation** | Generates 3 questions with Gemini AI, stores in MongoDB, returns current question | **PASS** |
| **12** | **Failed Generation Safety** | Conflict/failure aborts before database write; leaves 0 orphaned records | **PASS** |
| **13** | **Duplicate Start Deduplication** | In-flight concurrency lock prevents duplicate simultaneous generation | **PASS** |
| **14** | **Candidate Ownership Validation** | Unauthorized candidate submitting answer rejected with HTTP 403 Forbidden | **PASS** |
| **15** | **All 5 Interview Modes** | Technical, Behavioral, Role-Based, Custom, HR Simulator all generate valid questions | **PASS** |
| **16** | **Answer Submission** | Submits answer, Gemini evaluates score (0-10), relevance, clarity, completeness | **PASS** |
| **17** | **Interview Completion** | Completes all questions, calculates aggregate score, updates performance metrics | **PASS** |
| **18** | **Report Generation** | Comprehensive report generated with strengths, weaknesses, recommendations, feedback | **PASS** |

```
================================================================
AUDIT EXECUTION SUMMARY
================================================================
TOTAL SCENARIOS TESTED : 18
PASSED                 : 18
FAILED                 : 0
================================================================
```

---

## 7. Modified & Created Files Summary

- [backend/src/ai/questionParser.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/src/ai/questionParser.js) *(Created)*: Centralized resilient parser & normalizer.
- [backend/src/ai/geminiClient.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/src/ai/geminiClient.js) *(Modified)*: Updated model hierarchy (`gemini-3.5-flash`), 4096 maxOutputTokens, candidate finishReason checks, typed error mapping.
- [backend/src/ai/questionGenerator.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/src/ai/questionGenerator.js) *(Modified)*: Integrated QuestionParser and structured JSON mode.
- [backend/src/ai/prompts/interview/questionPrompt.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/src/ai/prompts/interview/questionPrompt.js) *(Modified)*: Strict schema guidelines, lowercase difficulty instructions.
- [backend/src/ai/answerEvaluator.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/src/ai/answerEvaluator.js) *(Modified)*: Resilient parsing, token budget expanded to 2048/3072 tokens.
- [backend/services/ai.service.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/services/ai.service.js) *(Modified)*: Fixed parameter mapping (`count || totalQuestions`).
- [backend/services/interview.service.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/services/interview.service.js) *(Modified)*: In-flight deduplication, lowercase enum normalization, `idealAnswer` preservation, `getActiveInterview`.
- [backend/controllers/interview.controller.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/controllers/interview.controller.js) *(Modified)*: Added `getActiveInterview` endpoint handler.
- [backend/routes/interview.routes.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/routes/interview.routes.js) *(Modified)*: Added `GET /api/v1/interviews/active` route before `/:id`.
- [frontend/src/api/index.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/frontend/src/api/index.js) *(Modified)*: Added `interviewAPI.getActive()`.
- [frontend/src/pages/InterviewPage.jsx](file:///c:/Users/mayur/Desktop/MaviAI-INterview/frontend/src/pages/InterviewPage.jsx) *(Modified)*: In-progress session banner, resume/cancel controls, defensive question rendering, disabled states.
- [backend/scripts/test_question_generation_stage2.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/scripts/test_question_generation_stage2.js) *(Created)*: Complete 18-scenario automated audit test suite.
