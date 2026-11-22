# MaVi AI Interview — Phase 3.2: Security Remediation & Backward Compatibility Hardening Report

**Date:** 2026-11-11  
**Baseline Commit:** `8e7dd281088f3bb0a0213a25294230006bd1f67f`  
**Phase Status:** COMPLETE — All Verified Phase 3.1 Findings Remediated & Verified  

---

## 1. Executive Summary

Phase 3.2 targeted and remediated all verified security, data-consistency, validation, and backward-compatibility findings identified during the Phase 3.1 read-only audit, without initiating Phase 4 work or disturbing platform authentication, Gemini prompts, evaluation rubrics, or database topology.

### Key Remediations Delivered
1. **Eliminated Client-Side Candidate Profile Spoofing & Override Bypass:** Server endpoints (`GET /api/v1/interview-configurations`, `GET /api/v1/interview-configurations/recommended`, `POST /api/v1/interview-configurations/validate`, and `POST /api/v1/interviews/start`) now derive candidate identity (`careerTrack`, `experienceLevel`, `targetRoleId`, `targetRole`, `customRoleTitle`, `functionalDomain`) strictly from the authenticated user's persisted MongoDB `Profile` and MySQL `user_profiles` rows. Any conflicting client override is rejected with **HTTP 400**.
2. **Closed Unauthenticated Validation Route:** `POST /api/v1/interview-configurations/validate` moved from `optionalAuthenticate` to `authenticate` + `requirePermission('interview.create')`, returning **HTTP 401** for missing/invalid tokens.
3. **Preserved Unclassified (`UNSPECIFIED`) Profiles & Legacy Compat:** Eliminated hardcoded `{ careerTrack: 'TECHNICAL', experienceLevel: 'FRESHER', targetRoleId: 'role_swe_general' }` fallback synthesis across backend services, engine methods, and [InterviewPage.jsx](file:///c:/Users/mayur/Desktop/MaviAI-INterview/frontend/src/pages/InterviewPage.jsx). Un-onboarded candidates remain `UNSPECIFIED` with `onboardingRequired: true` and zero Phase 3 configurations rather than being falsely labeled `TECHNICAL` / `FRESHER`.
4. **Fixed Legacy Category Validation Inconsistency:** Removed the permissive 2–100 character string bypass in [interview.validator.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/validators/interview.validator.js) and updated [`isValidCategory`](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/utils/interviewConfigEngine.js) to accept all 19 canonical `INTERVIEW_CATEGORIES` plus all 26 Phase 3 `INTERVIEW_TYPES` (`id`, `label`, `geminiCategory`) while rejecting arbitrary strings and preserving legacy topics without mapping them to unrelated Phase 3 types.
5. **Resolved MySQL `up.job_family` Column Discrepancy:** Replaced non-existent `up.job_family` SQL column selection in [`getCandidateProfile`](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/services/interviewConfiguration.service.js) with `up.functional_domain, up.functional_domain AS job_family`, matching the actual MySQL `user_profiles` schema cleanly with zero SQL errors.
6. **Verified Global Roles & Interviewer Isolation:** Confirmed `CANONICAL_ROLES` remain strictly `CANDIDATE`, `RECRUITER`, and `ADMIN`, with verified interviewer profiles (`interviewer_profiles`) excluded from `recruiter.*` and `admin.*` permissions.

---

## 2. Scope & Constraints Compliance

- **No Phase 4 implementation started.**
- **Authentication architecture preserved:** No new global roles introduced; canonical roles remain strictly `CANDIDATE`, `RECRUITER`, and `ADMIN`.
- **No Coding Playground reintroduced.**
- **Gemini question generation prompts and evaluation rubrics untouched.**
- **Onboarding workflows & database engines (MongoDB + MySQL + Supabase Auth) preserved.**

---

## 3. Detailed Remediation Architecture

### 3.1 Server-Owned Candidate Profile & Override Prevention

- **[interviewConfigEngine.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/utils/interviewConfigEngine.js):**
  - Updated [`getAllowedInterviewTypesForProfile`](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/utils/interviewConfigEngine.js), [`getConfigurationsForProfile`](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/utils/interviewConfigEngine.js), and [`getRecommendedConfigurations`](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/utils/interviewConfigEngine.js) to retain `'UNSPECIFIED'` when either `careerTrack` or `experienceLevel` is absent or `'UNSPECIFIED'`, returning `onboardingRequired: true`, `primaryConfiguration: null`, and empty configuration lists instead of inventing `'TECHNICAL'` / `'FRESHER'`.
  - Updated [`validateConfiguration`](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/utils/interviewConfigEngine.js) to:
    1. Derive `careerTrack`, `experienceLevel`, `targetRoleId`, `targetRole`, `customRoleTitle`, and `functionalDomain` exclusively from the server-owned `profile`.
    2. Reject `'UNSPECIFIED'` profiles with HTTP 400 before configuration calibration.
    3. Validate track compatibility and experience restrictions (`disallowedExperienceLevels` followed by `allowedExperienceLevels`, ensuring both bespoke guardrail messages and `allowedExperienceLevels` invariants hold).
    4. Validate difficulty, duration, and question count against `EXPERIENCE_CALIBRATION`.
    5. Explicitly reject client payload override tampering on `careerTrack`, `experienceLevel`, `targetRoleId`, `targetRole`, `customRoleTitle`, `functionalDomain`/`jobFamily`, and `configurationId` with HTTP 400.
- **[interviewConfiguration.routes.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/routes/interviewConfiguration.routes.js) & [interviewConfiguration.controller.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/controllers/interviewConfiguration.controller.js):**
  - Enforced `authenticate, requirePermission('interview.create')` on `POST /api/v1/interview-configurations/validate`.
  - Forwarded `req.user?.role` to `interviewConfigurationService.listConfigurations()`.
- **[interviewConfiguration.service.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/services/interviewConfiguration.service.js):**
  - `listConfigurations` now ignores query parameter overrides (`?track=`, `?experienceLevel=`, `?role=`, `?roleId=`, `?jobFamily=`) for authenticated `CANDIDATE` accounts, binding strictly to persisted DB profile values while keeping filter queries functional for `ADMIN`/`RECRUITER` or unauthenticated catalog lookups (defaulting omitted anonymous/unclassified values to `'UNSPECIFIED'`).
  - `validateConfiguration(userId, selection)` throws `401 Unauthorized` when `userId` is missing and passes the server-loaded profile to `interviewConfigEngine.validateConfiguration`.
- **[interview.controller.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/controllers/interview.controller.js) & [interview.service.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/services/interview.service.js):**
  - `startInterview` resolves identity strictly from `req.user._id` (ignoring any `req.body.userId`), removes client-bypassable default arguments (`difficulty = null`, `totalQuestions = null`, `durationMinutes = null`), and ALWAYS loads `candidateProfile` via `interviewConfigurationService.getCandidateProfile(userId)`.
  - Configured requests (explicit `interviewType`, `configurationId`, `competencies`, non-legacy Phase 3 modalities, or onboarded candidates targeting track/experience-restricted types like `System Design` even if `interviewType` is omitted) execute `interviewConfigEngine.validateConfiguration(...)` and persist normalized `careerTrack`, `experienceLevel`, `configurationId`, `interviewType`, `competencies`, `targetDurationMinutes`, and `questionFormat`.
  - Legacy topic requests reject any profile/override spoofing attempt while deriving `careerTrack` and `experienceLevel` strictly from the server DB profile (or `'UNSPECIFIED'` when un-onboarded).

### 3.2 Legacy Category Validation Hardening

- **[interviewConfigEngine.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/utils/interviewConfigEngine.js) (`isValidCategory`):** Imports `INTERVIEW_CATEGORIES` from [constants.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/utils/constants.js) and checks both canonical legacy categories (case-insensitive) and Phase 3 `INTERVIEW_TYPES` (`id`, `label`, `geminiCategory`). Never coerces legacy categories like `JavaScript`, `React`, `Node.js`, or `General HR` to unrelated Phase 3 type IDs.
- **[interview.validator.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/validators/interview.validator.js):** Removed the fallback `if (typeof val === 'string' && val.length >= 2 && val.length <= 100) return true;` rule so arbitrary invalid categories fail request validation cleanly with HTTP 400.

### 3.3 MySQL `functional_domain` Column Alignment

- Verified via `DESCRIBE user_profiles` that MySQL `user_profiles` contains `functional_domain` (no `job_family` column exists).
- Updated [`getCandidateProfile`](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/services/interviewConfiguration.service.js) to build a neutral `UNSPECIFIED` shell when MongoDB `Profile` is absent, query MySQL `user_profiles` unconditionally using `up.functional_domain, up.functional_domain AS job_family`, and merge missing MongoDB fields accurately.

### 3.4 Frontend Neutral State & Unclassified Handling

- **[InterviewPage.jsx](file:///c:/Users/mayur/Desktop/MaviAI-INterview/frontend/src/pages/InterviewPage.jsx):**
  - Initialized `setup.careerTrack` and `setup.experienceLevel` to `'UNSPECIFIED'` instead of `'TECHNICAL'` / `'FRESHER'`.
  - Updated recommendation hydration when `primaryConfiguration` is `null`, preserved neutral track badge styling (`UN` / `Profile Track Pending`) for unclassified candidates, omitted spoofed `TECHNICAL`/`FRESHER`/`durationMinutes` payload fields on un-onboarded fallback runs, and fell back cleanly to the legacy category grid whenever `roleAwareConfig.onboardingRequired` or `totalAvailableTypes === 0`.
  - Verified clean compilation via `npm run build` (`vite build` exited 0).

---

## 4. Modified & Created Files

| File | Change Summary | Link |
| :--- | :--- | :--- |
| Backend Engine | Authoritative profile validation, override detection, `UNSPECIFIED` neutrality, `allowedExperienceLevels` + `isValidCategory` | [interviewConfigEngine.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/utils/interviewConfigEngine.js) |
| Config Service | Removed fake `TECHNICAL`/`FRESHER` fallback, fixed MySQL `up.functional_domain`, blocked candidate query overrides | [interviewConfiguration.service.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/services/interviewConfiguration.service.js) |
| Config Routes | Enforced `authenticate` + `requirePermission('interview.create')` on `POST /validate` | [interviewConfiguration.routes.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/routes/interviewConfiguration.routes.js) |
| Config Controller | Forwarded `req.user.role` to `listConfigurations` and safe `req.user?._id` handling | [interviewConfiguration.controller.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/controllers/interviewConfiguration.controller.js) |
| Interview Validator | Removed arbitrary 2–100 char category bypass | [interview.validator.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/validators/interview.validator.js) |
| Interview Controller | Extracted full role/domain override fields while keeping `req.user._id` identity | [interview.controller.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/controllers/interview.controller.js) |
| Interview Service | Always fetches server DB profile, invokes `validateConfiguration` for Phase 3/restricted calls, blocks legacy spoofing | [interview.service.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/services/interview.service.js) |
| Frontend Interview UI | Removed hardcoded `TECHNICAL`/`FRESHER` defaults and renders neutral onboarding state + fallback legacy grid | [InterviewPage.jsx](file:///c:/Users/mayur/Desktop/MaviAI-INterview/frontend/src/pages/InterviewPage.jsx) |
| Phase 3.2 Test Suite | 36-case HTTP + MongoDB + MySQL security & compatibility verification script | [test_phase3_2_security_remediation.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/scripts/test_phase3_2_security_remediation.js) |

---

## 5. Verification Evidence Matrix

### VERIFIED (Executed After Final Edit with Observed Outputs)

1. **Un-onboarded (`UNSPECIFIED`) Profile Neutrality:**
   - Missing MongoDB `Profile` returns `careerTrack: 'UNSPECIFIED'`, `experienceLevel: 'UNSPECIFIED'`, `targetRoleId: null`, `functionalDomain: null`.
   - `GET /api/v1/interview-configurations/recommended` returns HTTP 200 with `onboardingRequired: true`, `primaryConfiguration: null`, `totalAvailableTypes: 0`.
   - `GET /api/v1/interview-configurations?track=TECHNICAL&experienceLevel=SENIOR` ignores query overrides for authenticated candidates (`filtersApplied.careerTrack === 'UNSPECIFIED'`, count `0`).
2. **Authentication & Authorization on `/validate`:**
   - Unauthenticated `POST /api/v1/interview-configurations/validate` returns **HTTP 401**.
   - Malformed JWT on `POST /validate` returns **HTTP 401**.
   - Un-onboarded (`UNSPECIFIED`) candidate on `POST /validate` returns **HTTP 400**.
3. **Spoofing & Override Rejection (`POST /validate` & `POST /interviews/start`):**
   - Non-Technical Fresher spoofing `careerTrack: 'TECHNICAL'`, `experienceLevel: 'LEADERSHIP'`, `targetRoleId`, `functionalDomain`, `customRoleTitle`, or `configurationId` -> **HTTP 400**.
   - Non-Technical Fresher omitting `interviewType` while requesting `System Design` -> **HTTP 400**.
   - Technical Fresher omitting `interviewType` while requesting `Executive Leadership` -> **HTTP 400**.
   - Client supplying `req.body.userId` of another experienced user is ignored (`req.user._id` enforced) -> **HTTP 400**.
   - Non-Technical Fresher spoofing `careerTrack: 'TECHNICAL'` on legacy `General HR` -> **HTTP 400**.
   - Technical Experienced candidate passing incompatible `totalQuestions: 3` or `durationMinutes: 15` on `system_design` -> **HTTP 400**.
4. **MySQL Sync & `functional_domain` Fix:**
   - Un-onboarded Mongo profile + MySQL `user_profiles` (`NON_TECHNICAL`, `SENIOR`, `functional_domain: 'human_resources'`, `target_role_id: 'role_hr_bp'`) resolved cleanly via SQL (error count: `0`) and surfaced accurately in `GET /recommended` (`HTTP 200`).
5. **Legacy Compatibility & Category Hardening:**
   - `isValidCategory` returns `true` for all 19 `INTERVIEW_CATEGORIES` + all 26 `INTERVIEW_TYPES` and `false` for arbitrary strings (`'NotARealCategory999'`, etc.).
   - `POST /api/v1/interviews/start` rejects `'NotARealCategory999'` with **HTTP 400**.
   - Unclassified candidate creates legacy `JavaScript` interview (`HTTP 201`) storing `careerTrack: 'UNSPECIFIED'`, `experienceLevel: 'UNSPECIFIED'`, `configurationId: null`.
   - Onboarded Non-Technical Fresher creates legacy `General HR` interview (`HTTP 201`) deriving `careerTrack: 'NON_TECHNICAL'`, `experienceLevel: 'FRESHER'` from server DB.
6. **Valid Phase 3 Configured Interview Creation:**
   - Valid Technical Experienced `system_design` (`customRoleTitle: 'Platform Engineer'`, `functionalDomain: 'cloud_and_devops'`) passes `POST /validate` (`HTTP 200`) and creates interview (`HTTP 201`) persisting `configurationId: 'cfg_system_design_experienced'`, `interviewType: 'system_design'`, competencies, `targetDurationMinutes: 45`, and `questionFormat: 'CASE_ANALYSIS'`.
7. **Global Role & Interviewer Isolation Integrity:**
   - `CANONICAL_ROLES` strictly contains `{ CANDIDATE, RECRUITER, ADMIN }` (no `INTERVIEWER` global role).
   - MySQL `Candidate` role holds 18 permissions with 0 `recruiter.*` or `admin.*` permissions.
   - Candidate with verified `interviewer_profiles` row in MySQL receives **HTTP 403** on `GET /api/v1/recruiter/stats` and **HTTP 403** on `GET /api/v1/admin/stats` (note: `GET /api/v1/expert-interviewers/profile/me` returned `404 Expert interviewer profile not found` because the synthetic MySQL-only user row was not linked via full onboarding flow, confirming route RBAC passed 401/403 without privilege escalation).
8. **Cross-Module Integration:**
   - Verified HTTP 200 across `GET /api/v1/hr/history`, `GET /api/v1/resume/versions`, `GET /api/v1/interviews?page=1&limit=5`, and `GET /api/v1/community/posts?page=1&limit=5`.
9. **Frontend Build Compilation:**
   - `cd frontend && npm run build` succeeded (`vite build` exit code 0, `dist/assets/InterviewPage-DdVe_jPm.js` built cleanly).

### FAILED
- **None** (0 failures across all post-edit test suites).

### NOT TESTED
- Interactive browser/Playwright end-to-end rendering click-through on [InterviewPage.jsx](file:///c:/Users/mayur/Desktop/MaviAI-INterview/frontend/src/pages/InterviewPage.jsx) (verified via Vite production build compilation and inspection/API alignment; live headless browser click-through not executed in this phase).

### INCONCLUSIVE
- Full verified-interviewer marketplace lookup on `GET /api/v1/expert-interviewers/profile/me` returned `404` for the synthetic test user (confirming no 401/403 block, while full Supabase-linked interviewer registration flow was not re-run in this script).

---

## 6. Automated Regression Test Results (Run After Final Edit)

| Test Suite | Command | Result | Link |
| :--- | :--- | :--- | :--- |
| Phase 3.2 Security & Compat Suite | `cd backend && node scripts/test_phase3_2_security_remediation.js` | **36 passed / 0 failed** | [test_phase3_2_security_remediation.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/scripts/test_phase3_2_security_remediation.js) |
| Phase 3 Role-Aware Config Suite | `cd backend && node scripts/test_phase3_interview_configuration.js` | **64 passed / 0 failed** | [test_phase3_interview_configuration.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/scripts/test_phase3_interview_configuration.js) |
| Start Interview UI & Functional Suite | `cd backend && node scripts/test_start_interview_ui_and_functional.js` | **10 passed / 0 failed** | [test_start_interview_ui_and_functional.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/scripts/test_start_interview_ui_and_functional.js) |
| Phase 1.1 Hardening Suite | `node backend/scripts/test_phase1_1_hardening.js` | **56 passed / 0 failed** | [test_phase1_1_hardening.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/scripts/test_phase1_1_hardening.js) |
| Phase 2.2 Consistency & Security Suite | `cd backend && node scripts/test_phase2_2_final_verification.js` | **71 passed / 0 failed** | [test_phase2_2_final_verification.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/scripts/test_phase2_2_final_verification.js) |
| Frontend Production Build | `cd frontend && npm run build` | **Exit 0 (`12.41s`)** | [InterviewPage.jsx](file:///c:/Users/mayur/Desktop/MaviAI-INterview/frontend/src/pages/InterviewPage.jsx) |

---

## 7. Readiness Verdict for Phase 4

**READY FOR PHASE 4.**  
All Phase 3.1 critical findings are resolved at the backend and frontend layers, server-owned profile authority is strictly enforced, legacy backward compatibility is verified across real MongoDB and MySQL databases, and **237/237 automated backend assertions** across 5 suites plus the frontend production build pass cleanly.
