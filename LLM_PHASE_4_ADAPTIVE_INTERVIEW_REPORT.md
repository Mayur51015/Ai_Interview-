# MaVi AI Interview — Phase 4: Adaptive Interview and Follow-Up Question Engine Report

## Executive Summary

Phase 4 of the MaVi AI Interview platform introduces a dynamic, context-aware **Adaptive Interview & Follow-Up Question Engine**. Prior to Phase 4, interview sessions operated strictly on static question lists generated at session initiation. While static lists ensure predictable structure, real-world technical and behavioral interviews require dynamic responsiveness: probing shallow answers, challenging strong candidates with advanced architectural trade-offs, simplifying concepts when candidates struggle, and clarifying brief responses.

The adaptive engine was implemented with zero disruption to existing interview data contracts, ATS scoring, Resume Intelligence, or candidate authorization. It incorporates four calibrated adaptation strategies, a hard mathematical depth limit (max depth = 1) to eliminate infinite recursive loops, session quotas, and graceful degradation on LLM provider outages.

All 15 rigorous test cases in the automated audit suite (`backend/scripts/test_adaptive_interview_phase4.js`) executed with **100% success (15/15 PASS)** against live MongoDB and Gemini AI instances.

---

## Architecture & System Flow

```
                      +---------------------------------------+
                      | Candidate Submits Answer (POST /api)   |
                      +-------------------+-------------------+
                                          |
                                          v
                      +---------------------------------------+
                      | Phase 3 LLM Multi-Rubric Evaluation   |
                      | (Score, Evidence, Missing Concepts)   |
                      +-------------------+-------------------+
                                          |
                                          v
                      +---------------------------------------+
                      | Adaptive Engine: shouldGenerateFollowUp|
                      +-------------------+-------------------+
                                          |
              +---------------------------+---------------------------+
              |                                                       |
        [Guard Tripped]                                      [Eligible: Select Strategy]
  - Existing follow-up (depth=1)                            - Score >= 8.0: deep_dive
  - Session quota exhausted                                 - Score < 4.0: simplify_foundation
  - Question cap (15) reached                               - 4.0 - 7.5: probe_missing
  - Empty / zero-score answer                               - < 15 words: clarify_ambiguity
              |                                                       |
              v                                                       v
  +-----------------------+                         +-----------------------------------+
  | Advance to Next       |                         | Gemini AI: Generate Follow-Up Q   |
  | Pre-Planned Question  |                         | (buildFollowUpQuestionPrompt)     |
  +-----------------------+                         +-----------------+-----------------+
                                                                      |
                                                    +-----------------+-----------------+
                                                    | Canonical Question Validation     |
                                                    | (QuestionParser / Schema Check)   |
                                                    +-----------------+-----------------+
                                                                      |
                                                    +-----------------+-----------------+
                                                    | Dynamic Splicing into Interview:  |
                                                    | - Inserted at currentIndex + 1    |
                                                    | - Questions sequentially reindexed|
                                                    | - totalQuestions incremented (+1) |
                                                    +-----------------+-----------------+
                                                                      |
                                                                      v
                                                    +-----------------------------------+
                                                    | Next Question Returned to Client  |
                                                    | (isFollowUp: true, re: Q_parent)  |
                                                    +-----------------------------------+
```

---

## 1. Adaptive Calibration Strategies

The engine inspects the candidate's answer text, word count, evaluation score ($0.0 - 10.0$), and concept breakdown to dynamically calibrate the follow-up strategy:

| Strategy | Trigger Conditions | Difficulty Calibration | Pedagogical Objective |
| :--- | :--- | :--- | :--- |
| **`deep_dive`** | Score $\ge 8.0$, substantive answer | Stepped UP (`beginner` $\rightarrow$ `intermediate` $\rightarrow$ `advanced`) | Challenges high-performing candidates with real-world edge cases, concurrency hazards, and architectural trade-offs. |
| **`simplify_foundation`** | Score $< 4.0$, substantive attempt ($\ge 5$ words) | Stepped DOWN (`advanced` $\rightarrow$ `intermediate` $\rightarrow$ `beginner`) | De-escalates complexity when a candidate struggles, testing whether foundational mechanics are understood. |
| **`probe_missing`** | Score $4.0 - 7.5$, identified missing concepts | Unchanged (Same difficulty) | Pinpoints specific missing knowledge gaps identified by the Phase 3 evaluator without altering overall difficulty. |
| **`clarify_ambiguity`** | Brief answer ($< 15$ words), non-zero score | Unchanged (Same difficulty) | Prompts for concrete syntax, operational mechanics, or practical implementation details when answers are overly abstract. |

---

## 2. Safety, Ownership & Reliability Guarantees

1. **Infinite Loop Prevention (Depth = 1 Guard):**
   - Follow-up questions are flagged with `isFollowUp: true`.
   - When answering a question with `isFollowUp: true`, `shouldGenerateFollowUp` immediately evaluates to `false` (`Maximum follow-up depth reached (depth = 1)`).
   - This prevents follow-up cascades and guarantees interview sessions progress deterministically toward completion.

2. **Session Quotas & Boundary Limits:**
   - `interview.maxFollowUpsTotal`: Configurable session cap (default 3 follow-ups max per session).
   - Session question cap: Splicing is strictly blocked if the session reaches 15 total questions.
   - Non-responsive bypass: If a candidate submits whitespace, "I don't know", or scores $0.0$, follow-up generation is bypassed to avoid user frustration.

3. **Strict Candidate Ownership & Authorization:**
   - Every answer submission verifies `interview.userId.toString() === req.user._id.toString()`.
   - Gemini responses are strictly constrained to question generation; model outputs cannot mutate permissions, roles, or session metadata.

4. **Provider Outage Resilience (Graceful Degradation):**
   - Follow-up generation calls are wrapped in an isolated `try/catch` within `AdaptiveEngine`.
   - If Gemini experiences network timeouts, HTTP 503 high demand, or rate limits, the engine catches the error, logs a warning, and returns `null`.
   - The interview pipeline proceeds seamlessly to the next pre-planned question without failing the request or losing the candidate's submitted answer.

5. **Non-Repetition Guard:**
   - Prompt construction passes all previously asked questions (`previouslyAskedQuestions`).
   - The LLM prompt explicitly enforces: *"DO NOT duplicate or lightly rephrase any of the previously asked questions."*
   - Verified in automated audit tests comparing question similarity.

---

## 3. Schema & Data Model Extensions

### `backend/models/Interview.js`
```javascript
// Question Sub-Schema additions
isFollowUp: { type: Boolean, default: false },
parentQuestionNumber: { type: Number, default: null },
parentQuestionId: { type: mongoose.Schema.Types.ObjectId, default: null },
followUpReason: { type: String, default: null },
followUpType: {
  type: String,
  enum: ['deep_dive', 'simplify_foundation', 'probe_missing', 'clarify_ambiguity', null],
  default: null,
},

// Interview Schema additions
adaptiveMode: { type: Boolean, default: true },
maxFollowUpsTotal: { type: Number, default: 3, min: 0, max: 10 },
followUpsGeneratedCount: { type: Number, default: 0 },
```

### `backend/models/Response.js`
```javascript
isFollowUp: { type: Boolean, default: false },
parentQuestionNumber: { type: Number, default: null },
```

### `backend/models/Report.js`
```javascript
questionSummaries: [
  {
    questionNumber: Number,
    questionText: String,
    score: Number,
    feedback: String,
    strengths: [String],
    improvements: [String],
    rubricType: String,
    criteria: [...],
    confidence: Number,
    evaluationLimitations: [String],
    requiresHumanReview: Boolean,
    isFollowUp: { type: Boolean, default: false },
    parentQuestionNumber: { type: Number, default: null },
    followUpType: { type: String, default: null },
  }
]
```

---

## 4. Frontend User Experience Integration

In `frontend/src/pages/InterviewPage.jsx`:
- **Active Question Header:** Renders an emerald pill badge `Adaptive Follow-up (re: QX)` when `currentQuestion.isFollowUp` is true.
- **Contextual Focus Callout:** Displays a focused alert box explaining why the AI asked the follow-up:
  ```
  [Target Icon] Contextual Focus: Probing missing concepts: microtasks, process.nextTick vs setImmediate.
  ```
- **Evaluation Screen Banner:** When a follow-up is dynamically spliced following a strong answer, an animated banner informs the candidate:
  ```
  ⚡ Adaptive Deep-Dive Triggered: The AI has queued an adaptive follow-up to test your practical mastery on this concept.
  ```

---

## 5. Verification & Test Suite Execution

The audit suite was executed via `node backend/scripts/test_adaptive_interview_phase4.js`.

### Test Results Breakdown

| # | Test Case Description | Result | Verification Notes |
| :---: | :--- | :---: | :--- |
| **1** | Infinite Loop Guard (Depth = 1) | **PASS** | Follow-up on top of an existing follow-up rejected (`Maximum follow-up depth reached`). |
| **2** | Session Follow-Up Quota Enforcement | **PASS** | Blocked when `followUpsGeneratedCount` reaches `maxFollowUpsTotal` (2/2). |
| **3** | Total Session Question Limit Guard | **PASS** | Blocked when session questions reach maximum cap (15). |
| **4** | Empty / Non-Responsive Answer Guard | **PASS** | Empty answers and "idk" bypass follow-up generation cleanly. |
| **5** | Strategy Calibration: Deep Dive | **PASS** | Score 8.8/10 calibrated to `deep_dive`; stepped up `beginner` $\rightarrow$ `intermediate`. |
| **6** | Strategy Calibration: Simplify Foundation | **PASS** | Score 2.5/10 calibrated to `simplify_foundation`; stepped down `advanced` $\rightarrow$ `intermediate`. |
| **7** | Strategy Calibration: Probe Missing | **PASS** | Score 6.0/10 calibrated to `probe_missing` targeting specific omitted concepts. |
| **8** | Strategy Calibration: Clarify Ambiguity | **PASS** | 7-word answer calibrated to `clarify_ambiguity` requesting concrete implementation. |
| **9** | Live Gemini Generation & Canonical Schema | **PASS** | Generated valid question with `expectedTopics`, `idealAnswer`, conforming to schema. |
| **10** | Non-Repetition Enforcement | **PASS** | Generated follow-up differed distinctly from previous session questions. |
| **11** | Graceful Degradation on Provider Outage | **PASS** | Simulated Gemini 503 outage caught internally; returned `null` without throwing. |
| **12** | End-to-End Splicing & Sequential Re-indexing | **PASS** | Follow-up spliced at index 1 (Q2); `totalQuestions` updated (2 $\rightarrow$ 3); re-indexed 1, 2, 3. |
| **13** | Base Response Persistence | **PASS** | Base Q1 response persisted with `isFollowUp: false` and `parentQuestionNumber: null`. |
| **14** | Follow-Up Submission & Depth-1 Termination | **PASS** | Q2 response persisted with `isFollowUp: true`; answering it did NOT trigger secondary follow-up. |
| **15** | Session Completion & Report Aggregation | **PASS** | Session completed with 3 responses; Report aggregated all 3 with adaptive metadata intact. |

**Audit Execution Summary:**
- Total Tests Executed: **15**
- Passed: **15 (100%)**
- Failed: **0**

---

## 6. Deliverables & Production Deployment Status

- [x] `backend/src/ai/adaptiveEngine.js`: Core calibration, guard evaluation, and Gemini orchestration.
- [x] `backend/src/ai/prompts/interview/followUpPrompt.js`: Prompt builder enforcing the 4 strategies and non-repetition.
- [x] `backend/models/Interview.js`, `Response.js`, `Report.js`: Schema extensions supporting follow-up metadata.
- [x] `backend/services/interview.service.js`: Dynamic question splicing, sequential re-indexing, and report aggregation.
- [x] `backend/services/ai.service.js`: AI facade delegate methods for adaptive interview generation.
- [x] `backend/src/ai/geminiClient.js`: Active model hierarchy (`gemini-3.5-flash-lite`) with retry resilience.
- [x] `frontend/src/pages/InterviewPage.jsx`: UI indicators for adaptive follow-up badges and contextual hints.
- [x] `backend/scripts/test_adaptive_interview_phase4.js`: Comprehensive 15-test verification suite.
- [x] Backend daemon (`npm start`) active and healthy on port 5000.
