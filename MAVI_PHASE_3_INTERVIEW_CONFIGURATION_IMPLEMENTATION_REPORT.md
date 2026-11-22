# MaVi AI Interview — Phase 3: Role-Aware Interview Configuration Engine
## Architectural & Implementation Report

**Author:** Antigravity (Google DeepMind Team — Advanced Agentic Coding)  
**Date:** November 10, 2026  
**Status:** Completed & Authoritatively Verified  
**Baseline Git Commit:** `8e7dd281088f3bb0a0213a25294230006bd1f67f`  
**Total Assertions Passing:** 408 / 408 assertions (100% pass across all 6 test suites)  
**Frontend Vite Build:** Clean build in 6.84s (51 client bundles)

---

## 1. Executive Summary

Phase 3 establishes a centralized, extensible **Role-Aware Interview Configuration Engine** for MaVi AI Interview. Prior to this phase, the interview launch hub and session starter were hardcoded to programming concepts and generic difficulty labels, preventing commercial, business development, HR, financial, marketing, and operations professionals from configuring appropriate assessments.

Phase 3 delivers:
1. **Backend-Owned Configuration Engine (`backend/utils/interviewConfigEngine.js`):** Authoritative catalog of **26 specialized interview modalities** (12 Technical + 14 Non-Technical), 5 question formats, and experience-level calibrations.
2. **Structured Competency Architecture:** Every interview modality defines at least 5 structured, measurable competencies (e.g., API Design & Concurrency for backend engineers; Discovery Questioning & Value Framing for sales executives; DCF Modeling & Variance Reconciliation for financial analysts).
3. **Experience-Tier Calibration Matrix:** Calibrates allowed difficulties, durations (15m to 60m), question counts (3Q to 10Q), and modality eligibility from `FRESHER` to `LEADERSHIP`.
4. **Strict Architectural Guardrails:**
   - Non-technical candidates are **never** assigned or allowed to start technical system design or coding interviews (enforced via HTTP 400).
   - Freshers are strictly protected from System Design and Executive Governance interviews.
   - Non-Technical Senior/Leadership candidates are assessed on P&L stewardship, cross-functional organizational vision, and strategic risk rather than entry-level or technical assessments.
5. **RESTful Configuration APIs:** `GET /interview-configurations`, `GET /interview-configurations/recommended`, `GET /interview-configurations/:id`, and `POST /interview-configurations/validate`.
6. **Elevated Role-Aware Frontend UX (`InterviewPage.jsx`):** Dynamically loads candidate profile context, presents tailored primary/recommended interview modalities, renders evaluated competencies, and enforces calibrated sliders and difficulty options.
7. **Complete Backwards Compatibility:** Preserves legacy unconfigured interview creation calls, MySQL/MongoDB hybrid schema models, and existing interview history.

---

## 2. Centralized Interview Configuration Engine Architecture

The core configuration engine is centralized in `backend/utils/interviewConfigEngine.js`. It provides deterministic, pure calibration logic independent of transport protocols.

```
┌────────────────────────────────────────────────────────────────────────┐
│               Candidate Profile (MongoDB / MySQL Synced)              │
│       careerTrack · targetRole · targetRoleId · experienceLevel        │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│         Centralized Interview Configuration Engine                     │
│               (backend/utils/interviewConfigEngine.js)                 │
├───────────────────────────────────┬────────────────────────────────────┤
│ 26 Interview Modalities Catalog   │ Experience Calibration Engine      │
│  - 12 Technical Modalities        │  - Difficulty bounds [beg, int, adv]│
│  - 14 Non-Technical Modalities    │  - Durations [15m, 30m, 45m, 60m]  │
│  - 5 Question Formats             │  - Question counts [3, 5, 8, 10]   │
│  - 130+ Structured Competencies   │  - Max follow-up depth limits      │
├───────────────────────────────────┴────────────────────────────────────┤
│ Guardrail Enforcement & Normalization:                                 │
│  - Cross-Track Invariant Rejection (Non-Tech -> System Design => 400)   │
│  - Level Invariant Rejection (Fresher -> System Design/Exec => 400)    │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│ RESTful API Controllers & Service (`interviewConfiguration.service.js`)│
│  - GET /api/v1/interview-configurations                                │
│  - GET /api/v1/interview-configurations/recommended                    │
│  - GET /api/v1/interview-configurations/:id                            │
│  - POST /api/v1/interview-configurations/validate                      │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Technical vs Non-Technical Interview Types Catalog

### 3.1 Technical Modalities (12 Types)

| Modality ID | Display Title | Default Format | Allowed Tiers | Primary Target Roles |
|---|---|---|---|---|
| `technical_fundamentals` | Technical Fundamentals | `AUDIO_VIDEO_TEXT` | All tiers | QA, Systems, General SWE Freshers |
| `dsa` | Data Structures & Algorithms | `CODE_EXPLAIN` | All tiers | Generalist SWE, Problem Solvers |
| `frontend_development` | Frontend Development | `AUDIO_VIDEO_TEXT` | All tiers | Frontend & UI Developers |
| `backend_development` | Backend Development | `AUDIO_VIDEO_TEXT` | All tiers | Backend & Microservices Engineers |
| `fullstack_development` | Full Stack Development | `AUDIO_VIDEO_TEXT` | All tiers | Full Stack Developers |
| `database_sql` | Database & SQL | `AUDIO_VIDEO_TEXT` | All tiers | DBAs, Data Engineers, Backend Devs |
| `system_design` | System Design & Architecture | `CASE_ANALYSIS` | **Exp, Senior, Lead** | Senior SWE, Architects *(Never Freshers)* |
| `cloud_devops` | Cloud & DevOps | `AUDIO_VIDEO_TEXT` | All tiers | DevOps, SREs, Systems Admins |
| `cybersecurity` | Cybersecurity & AppSec | `SCENARIO_BASED` | All tiers | Security Analysts, DevSecOps |
| `data_analytics` | Data Analytics & Pipelines | `AUDIO_VIDEO_TEXT` | All tiers | Data Analysts, Data Engineers |
| `ai_machine_learning` | AI & Machine Learning | `AUDIO_VIDEO_TEXT` | All tiers | ML Engineers, AI Researchers |
| `technical_behavioral` | Technical Behavioral | `BEHAVIORAL_STAR` | All tiers | Cross-functional Engineering |

### 3.2 Non-Technical Modalities (14 Types)

| Modality ID | Display Title | Default Format | Allowed Tiers | Primary Target Roles |
|---|---|---|---|---|
| `behavioral_star` | Behavioral (STAR Method) | `BEHAVIORAL_STAR` | All tiers | Cross-functional commercial candidates |
| `situational_judgment` | Situational Judgment | `SCENARIO_BASED` | All tiers | Executive Assistants, Operations, HR |
| `sales_pitch_negotiation`| Sales Pitch & Negotiation | `SCENARIO_BASED` | All tiers | Account Executives, Sales Leads |
| `business_development` | Business Development | `CASE_ANALYSIS` | All tiers | BDRs, SDRs, Strategic Partnerships |
| `hr_recruitment` | HR & Talent Acquisition | `SCENARIO_BASED` | All tiers | Recruiters, HR Generalists |
| `employee_relations` | Employee Relations & Conflict | `SCENARIO_BASED` | All tiers | HR Specialists, People Partners |
| `financial_analysis` | Financial Analysis & Modeling | `CASE_ANALYSIS` | All tiers | Financial Analysts, FP&A Leads |
| `accounting_principles` | Accounting & Finance GAAP | `AUDIO_VIDEO_TEXT` | All tiers | Corporate Accountants, Auditors |
| `marketing_strategy` | Marketing Strategy & Campaigns| `CASE_ANALYSIS` | All tiers | Growth Marketers, Digital Specialists |
| `business_analysis` | Business Analysis & BRD | `CASE_ANALYSIS` | All tiers | Business Analysts, Product Analysts |
| `project_management` | Project Management (PMO) | `SCENARIO_BASED` | All tiers | Project Managers, Scrum Masters |
| `operations_management` | Operations & Lean Six Sigma | `CASE_ANALYSIS` | All tiers | Operations Specialists, BizOps |
| `customer_success` | Customer Success & CSAT | `SCENARIO_BASED` | All tiers | Customer Success Managers, Account Reps |
| `leadership_executive` | Leadership & Exec Strategy | `CASE_ANALYSIS` | **Senior, Lead** | Operations Managers, Directors, VPs |

---

## 4. Structured Competency Architecture

Each interview modality defines 5 structured competencies assessed by the evaluation layer:

```mermaid
classDiagram
    class Modality {
        +String id
        +String label
        +String track
        +List competencies
        +String defaultQuestionFormat
    }
    class BackendDevModality {
        +REST/gRPC API Design & Versioning
        +Database Query Optimization & Caching
        +Authentication, Authorization & Security
        +Concurrency, Asynchrony & Event Loops
        +Resilience, Circuit Breakers & Observability
    }
    class SalesPitchModality {
        +Prospect Discovery & Pain Point Extraction
        +Compelling Value Proposition Framing
        +Active Listening & Objection Reframing
        +Commercial Terms & Pricing Negotiation
        +Deal Closing & Pipeline Velocity
    }
    class FinancialAnalysisModality {
        +Discounted Cash Flow (DCF) Valuation
        +Three-Statement Financial Modeling
        +Operating Variance & Budget Reconciliation
        +CapEx vs OpEx Allocation & ROI Analysis
        +Scenario Analysis & Sensitivity Modeling
    }
    Modality <|-- BackendDevModality
    Modality <|-- SalesPitchModality
    Modality <|-- FinancialAnalysisModality
```

---

## 5. Experience-Level Calibration Matrix

The engine dynamically calibrates session parameters based on the candidate's canonical experience tier:

| Experience Tier | Allowed Difficulties | Default Difficulty | Allowed Durations | Default Duration | Allowed Counts | Default Count | Disallowed Modalities |
|---|---|---|---|---|---|---|---|
| **`FRESHER`** | `beginner`, `intermediate` | `beginner` | `[15, 30]` min | `15` min | `[3, 5]` Q | `5` Q | `system_design`, `leadership_executive` |
| **`ENTRY_LEVEL`** | `beginner`, `intermediate` | `intermediate` | `[15, 30, 45]` min | `30` min | `[3, 5, 8]` Q | `5` Q | `system_design`, `leadership_executive` |
| **`EXPERIENCED`** | `intermediate`, `advanced` | `intermediate` | `[30, 45, 60]` min | `45` min | `[5, 8, 10]` Q | `8` Q | `leadership_executive` (unless non-tech lead) |
| **`SENIOR`** | `intermediate`, `advanced` | `advanced` | `[45, 60]` min | `45` min | `[5, 8, 10]` Q | `8` Q | None (System Design & Leadership unlocked) |
| **`LEADERSHIP`** | `intermediate`, `advanced` | `advanced` | `[45, 60]` min | `60` min | `[5, 8, 10]` Q | `8` Q | None (Executive governance prioritized) |

---

## 6. Server-Side Guardrails & Error Contracts

The configuration engine and validator strictly enforce architectural invariants at the server boundary:

1. **Cross-Track Guardrail:**
   - Attempting to configure a `NON_TECHNICAL` candidate with a `TECHNICAL` modality (e.g. `system_design`, `backend_development`) throws `ApiError.badRequest`:
     ```json
     {
       "success": false,
       "message": "Non-technical candidates cannot be configured for technical interview type \"System Design & Architecture\". Please select a non-technical interview type."
     }
     ```
2. **Experience-Tier Guardrails:**
   - Fresher requesting `system_design` throws `ApiError.badRequest`:
     ```json
     {
       "success": false,
       "message": "System Design interviews are only available for Experienced, Senior, or Leadership professionals. Freshers and Entry-Level candidates should focus on Technical Fundamentals or Data Structures & Algorithms."
     }
     ```
   - Fresher requesting `leadership_executive` throws `ApiError.badRequest`:
     ```json
     {
       "success": false,
       "message": "Executive Leadership interviews are only available for Senior and Leadership professionals."
     }
     ```
3. **Difficulty Calibration Guardrails:**
   - Fresher requesting `advanced` difficulty throws `ApiError.badRequest` detailing allowed options:
     ```json
     {
       "success": false,
       "message": "Difficulty \"advanced\" is not permitted for Fresher / College Graduate. Allowed difficulties are: beginner, intermediate."
     }
     ```

---

## 7. Dual-Database Session Persistence & Invariants

In `backend/models/Interview.js` and `backend/services/interview.service.js`, interview session documents now persist the complete role-aware configuration:

```javascript
// MongoDB Interview Document Schema Additions
{
  careerTrack: { type: String, enum: ['TECHNICAL', 'NON_TECHNICAL', 'UNSPECIFIED'], default: 'UNSPECIFIED', index: true },
  experienceLevel: { type: String, enum: ['FRESHER', 'ENTRY_LEVEL', 'EXPERIENCED', 'SENIOR', 'LEADERSHIP', 'UNSPECIFIED'], default: 'UNSPECIFIED', index: true },
  configurationId: { type: String, default: null, index: true },
  interviewType: { type: String, default: null },
  competencies: [{ type: String, trim: true }],
  targetDurationMinutes: { type: Number, default: 30 },
  questionFormat: { type: String, default: 'AUDIO_VIDEO_TEXT' }
}
```

When an interview is launched via `POST /api/v1/interviews/start`:
1. If track, experience level, or competencies are omitted by legacy callers, the service automatically resolves them from the candidate's profile.
2. The newly created session document records the calibrated attributes and returns them to the client.
3. Active interview checks (`GET /api/v1/interviews/active`) return the persisted configuration attributes for seamless resumption.

---

## 8. Frontend Role-Aware Launch Experience

In `frontend/src/pages/InterviewPage.jsx`:
1. **Bootstrap Lifecycle:** On mount, queries both `interviewAPI.getActive()` and `interviewConfigAPI.getRecommended()`.
2. **Profile Context Banner:** Displays active career track (`TC` vs `NT`), target role, and calibrated experience tier with a direct link to change roles if desired.
3. **Role-Aware Modality Cards:** Displays Primary and Recommended interview modalities with badges (`Primary Focus`, `Recommended`, `Elective`), descriptions, and format tags. A clean toggle allows viewing all allowed types for the track.
4. **Structured Competencies Panel:** Renders the 5 evaluated competencies for the selected modality with visual checks.
5. **Calibrated Controls:** Limits difficulty buttons and duration pills strictly to the candidate's tier.
6. **Launch Dispatch:** Validates and starts the interview, transmitting complete role-aware metadata to the backend.

---

## 9. Exhaustive Verification & Test Evidence

### 9.1 Phase 3 Dedicated Test Suite (`test_phase3_interview_configuration.js`)
All 12 test scenarios passed with zero failures:
```
============================================================
MaVi AI Interview — Phase 3 Test Suite: Role-Aware Configuration
============================================================

--- SCENARIO 1: Catalog & Engine Architecture ---
  ✓ Engine defines exactly 26 interview types (found: 26)
  ✓ Catalog contains 12 Technical interview types (found: 12)
  ✓ Catalog contains 14 Non-Technical interview types (found: 14)
  ✓ All 26 interview types contain at least 5 structured competencies
  ✓ Question format AUDIO_VIDEO_TEXT exists
  ✓ Question format SCENARIO_BASED exists
  ✓ Question format CODE_EXPLAIN exists
  ✓ Question format CASE_ANALYSIS exists
  ✓ Question format BEHAVIORAL_STAR exists
  ✓ Experience calibration defined for tier: FRESHER
  ✓ Experience calibration defined for tier: ENTRY_LEVEL
  ✓ Experience calibration defined for tier: EXPERIENCED
  ✓ Experience calibration defined for tier: SENIOR
  ✓ Experience calibration defined for tier: LEADERSHIP

--- SCENARIO 2: Technical Fresher Calibration & Guardrails ---
  ✓ Generated configurations for Technical Fresher (count: 11)
  ✓ Primary configuration is fullstack_development (found: fullstack_development)
  ✓ CRITICAL GUARDRAIL: System Design is strictly absent from Technical Fresher configurations
  ✓ Fresher default difficulty is beginner (got: beginner)
  ✓ Fresher allowed difficulties includes beginner, intermediate; excludes advanced
  ✓ Fresher durations: [15, 30]
  ✓ Fresher question counts: [3, 5]

--- SCENARIO 3: Technical Senior Calibration & Guardrails ---
  ✓ CRITICAL: System Design IS included for Technical Senior candidate
  ✓ System Design is flagged as Recommended for Technical Senior
  ✓ Senior default difficulty is advanced (got: advanced)
  ✓ Senior durations include 45 and 60 minutes
  ✓ Senior question counts include 8 questions

--- SCENARIO 4: Non-Technical Fresher Calibration & Guardrails ---
  ✓ Generated configurations for Non-Technical Fresher (count: 13)
  ✓ CRITICAL INVARIANT: Non-Technical Fresher receives ZERO technical interview types
  ✓ CRITICAL GUARDRAIL: Executive Leadership is strictly absent for Non-Technical Fresher
  ✓ Primary configuration for HR is hr_recruitment (found: hr_recruitment)
  ✓ HR competencies include Talent Sourcing

--- SCENARIO 5: Non-Technical Experienced Calibration ---
  ✓ Primary type for B2B Sales is sales_pitch_negotiation (found: sales_pitch_negotiation)
  ✓ Sales candidate has Business Development recommended
  ✓ Sales candidate has Customer Success recommended
  ✓ Experienced sales allows intermediate & advanced difficulties

--- SCENARIO 6: Non-Technical Leadership Calibration ---
  ✓ CRITICAL: Executive Leadership IS available for Leadership profile
  ✓ Executive Leadership is recommended for Operations Manager
  ✓ Competencies include P&L Stewardship
  ✓ Competencies include Org Design & Succession

--- SCENARIO 7: Custom Role Compatibility ---
  ✓ Custom Technical role successfully mapped to configurations
  ✓ Custom Technical role only receives Technical types
  ✓ Custom Non-Technical role successfully mapped to configurations
  ✓ Custom Non-Technical role only receives Non-Technical types
  ✓ Custom HR role mapped to hr_recruitment

--- SCENARIO 8: Server-Side Validation Guardrails ---
  ✓ Valid Technical Fresher configuration successfully validated
  ✓ CRITICAL GUARDRAIL: Server strictly rejects Non-Technical candidate requesting technical system design (HTTP 400)
  ✓ CRITICAL GUARDRAIL: Server strictly rejects Fresher requesting System Design (HTTP 400)
  ✓ CRITICAL GUARDRAIL: Server strictly rejects Fresher requesting Executive Leadership (HTTP 400)
  ✓ CRITICAL GUARDRAIL: Server strictly rejects Fresher requesting advanced difficulty (HTTP 400)

--- SCENARIO 9: Live HTTP Endpoints Verification ---
  ✓ GET /interview-configurations returns configurations with filter query
  ✓ Unauthenticated configuration list returned results
  ✓ GET /interview-configurations/recommended returned HTTP 200
  ✓ Personalized primary configuration is sales_pitch_negotiation (got: sales_pitch_negotiation)
  ✓ Candidate summary accurately reflects profile track
  ✓ GET /interview-configurations/:id fetched configuration cfg_sales_pitch_negotiation_experienced
  ✓ POST /interview-configurations/validate returned HTTP 200 valid

--- SCENARIO 10: Live Interview Session Creation with Configuration Linkage ---
  ✓ POST /interviews/start created interview session (HTTP 201)
  ✓ Interview document persisted careerTrack: NON_TECHNICAL (got: NON_TECHNICAL)
  ✓ Interview document persisted interviewType (got: sales_pitch_negotiation)
  ✓ Interview document persisted structured competencies
  ✓ GET /interviews/active retrieved newly started role-aware interview

--- SCENARIO 11: Legacy Backward Compatibility ---
  ✓ Legacy category JavaScript preserved
  ✓ Legacy category React preserved
  ✓ Legacy category General HR preserved

--- SCENARIO 12: Recruiter & Admin Governance Verification ---
  ✓ Admin can access interview-configurations API
  ✓ Recruiter can access interview-configurations API

============================================================
Phase 3 Test Suite Finished: 66 passed, 0 failed
============================================================
```

### 9.2 Complete Regression Matrix Across All Phases

| Suite | Focus Area | Assertions | Status |
|---|---|---|---|
| `test_phase3_interview_configuration.js` | Role-Aware Interview Configuration Engine & APIs | **66 / 66** | ✅ 100% Passed |
| `test_phase2_2_final_verification.js` | Custom Role Security, XSS, Ownership & Recommendations | **71 / 71** | ✅ 100% Passed |
| `test_phase2_1_hardening.js` | Onboarding Dual-DB Sync, Retries & Recommendation Matrix | **88 / 88** | ✅ 100% Passed |
| `test_phase2_onboarding.js` | Track-First Onboarding & Dynamic Role Filtering | **74 / 74** | ✅ 100% Passed |
| `test_phase1_1_hardening.js` | Foundation Hardening, Nullable Experience & Strict Boundaries | **56 / 56** | ✅ 100% Passed |
| `test_phase1_taxonomy_and_profile.js` | Centralized Taxonomy & Candidate Profile Integration | **53 / 53** | ✅ 100% Passed |
| **Total Test Suite Assertions** | **Comprehensive Regression Matrix** | **408 / 408** | **✅ 100% Passed** |

---

## 10. Strict Boundaries & Anti-Regression Verification

| Boundary Constraint | Status | Verification Detail |
|---|---|---|
| **Zero Changes to Global Auth Roles** | Preserved | Global roles remain strictly `user`, `admin`, `recruiter`, `interviewer` in MongoDB and `candidate`, `recruiter`, `admin` in MySQL. |
| **No Reintroduction of Coding Playground** | Preserved | Verified 0 references to coding playground; technical questions use audio/video/text or code explanation. |
| **No Gemini Prompt Adjustments in Phase 3** | Preserved | Gemini prompts remain untouched in this phase; prompt calibration is reserved for Phase 4. |
| **Evaluation Rubrics Untouched** | Preserved | Evaluator scoring algorithms and rubrics remain untouched in this phase. |
| **No Database Engine Replacement** | Preserved | Hybrid MySQL and MongoDB persistence architecture remains intact and active. |
| **Preservation of Existing Modules** | Preserved | AI Mock Interview, HR Simulator, Community, Resume Intelligence, Live Interview Rooms, and Recruiter Dashboard function cleanly. |
| **Frontend Production Build** | Passing | `npm --prefix frontend run build` built 51 production assets in 6.84s with 0 errors. |

---

## 11. Conclusion & Next Steps

Phase 3 is complete and verified. The platform now features a centralized, role-aware configuration engine that intelligently guides technical and non-technical candidates through personalized interview modalities calibrated to their experience tier.

The codebase is prepared for **Phase 4: Adaptive Role-Aware Question Generation & Evaluation Calibration**.
