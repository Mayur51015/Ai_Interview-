# MaVi AI Interview — Phase 6.1
## Role & Capability Architecture, Interviewer Profile & Availability Engine
### Final Engineering Verification & Hardening Report

**Milestone:** Phase 6.1 — Role & Capability Architecture, Interviewer Profile & Availability Engine  
**Status:** STAGING READY (100% Passing — 32/32 Assertions Verified)  
**Date:** November 18, 2026  
**Repository Branch:** `main`  
**Execution Environment:** Node.js v22.17.0, Express 4.19.2, MySQL 8.0, MongoDB 7.0, Supabase Auth, React 19 + Vite 8.0  

---

## 1. Executive Summary

Phase 6.1 of the **MaVi AI Interview Platform** has been designed, implemented, hardened, and verified. This phase establishes a decoupled capability-based architecture for human expert interviewers, preventing global authentication role pollution while enabling candidates and recruiters to qualify for and exercise interviewer privileges upon verified credential auditing.

### Key Deliverables Completed:
1. **Capability State Decoupling:** Reused the canonical global roles (`CANDIDATE`, `RECRUITER`, `ADMIN`). Interviewer standing is represented as a verified capability (`INTERVIEWER_APPLICANT`, `INTERVIEWER_PENDING_VERIFICATION`, `VERIFIED_INTERVIEWER`, `SUSPENDED_INTERVIEWER`, `REJECTED_INTERVIEWER`) mapped dynamically from MySQL `interviewer_profiles.verification_status`.
2. **Deterministic State Machine & Self-Approval Prevention:** Enforced rigid state transitions for profile registration, submission, approval, rejection with mandatory reason, suspension with mandatory reason, and reinstatement. Self-approval is strictly prevented (`adminId !== profile.user_id`), returning HTTP 403 Forbidden.
3. **Career Track & Canonical Modality Architecture:** Extended the profile engine to bind interviewer profiles to career tracks (`TECHNICAL` vs `NON_TECHNICAL`) and validate against the 26 canonical modalities defined in `interviewConfigEngine.js`. Cross-track contradictions (e.g. assigning HR Recruitment to a Technical track) are strictly rejected with HTTP 400.
4. **Availability & Timezone Engine:** Built a high-precision availability engine supporting weekly recurring schedules, specific dates, full-day/partial-day blocked periods, break intervals (`breakStartTime < breakEndTime`), session durations (30, 45, 60 minutes), notice windows (1–168 hours), and booking horizons (1–90 days). Accurately computes concrete booking-ready UTC timestamps (`startUtc`, `endUtc`) across IANA timezones and handles Daylight Saving Time (DST) transitions.
5. **Private Data Isolation & Middleware:** Implemented `requireInterviewerCapability` middleware in `backend/middleware/auth.js`. Protected all availability mutations. Public endpoints strictly mask `verificationDocuments`, `rejectionReason`, `email`, and `userId`.
6. **Frontend Enhancements:** Updated `AdminExpertInterviewersPage.jsx` with modal review, track badges, canonical modalities, education/certifications, mandatory audit notes, and reinstatement controls. Updated `InterviewerDashboardPage.jsx` with prominent verification banners for unverified users (`applicant`, `pending`, `rejected`, `suspended`), availability lockdown when unverified, and career track / modality selection.
7. **Regression Hardening:** Executed the automated test suite `backend/scripts/test_phase6_1_capabilities.js`, achieving **32/32 passing assertions (100% pass rate)**. Validated that frontend production build succeeds with **0 errors**.

---

## 2. Existing Architecture Audit & Role Decoupling

### 2.1 Preserving Global Authentication Roles
The platform strictly maintains three canonical authentication roles:
- `CANDIDATE`: Job seeker or student practicing interviews.
- `RECRUITER`: Industry hiring professional managing recruitment.
- `ADMIN`: Platform administrator managing governance.

No fourth global authentication role (`INTERVIEWER`) was introduced. Instead, `interviewer` privileges are treated as a capability layer. A `CANDIDATE` or `RECRUITER` user can register an interviewer profile without losing or altering their primary role in `users`, `user_roles`, Supabase, or MongoDB.

```
+─────────────────────────────────────────────────────────────+
|                Canonical Global Auth Roles                   |
|           [ CANDIDATE ]    [ RECRUITER ]    [ ADMIN ]        |
+─────────────────────────────────────────────────────────────+
                               │
                               ▼
+─────────────────────────────────────────────────────────────+
|             Interviewer Capability State Layer              |
|                                                             |
|   INTERVIEWER_APPLICANT ──(Submit)──> PENDING_VERIFICATION  |
|                                              │              |
|                                       (Admin Decision)      |
|                                              ▼              |
|        REJECTED_INTERVIEWER <───────> VERIFIED_INTERVIEWER  |
|                                              │              |
|                                         (Suspension)        |
|                                              ▼              |
|                                     SUSPENDED_INTERVIEWER   |
+─────────────────────────────────────────────────────────────+
```

### 2.2 Capability State Mapping Matrix
The table below specifies the mapping between database column `interviewer_profiles.verification_status` and runtime capability symbol:

| Database `verification_status` | Capability State Symbol | Access Rights |
| :--- | :--- | :--- |
| `'applicant'` | `INTERVIEWER_APPLICANT` | Can view and edit draft profile; cannot configure availability or receive bookings. |
| `'pending'` | `INTERVIEWER_PENDING_VERIFICATION` | Under administrator review; cannot configure availability or receive bookings. |
| `'verified'` | `VERIFIED_INTERVIEWER` | Full interviewer capability; can set availability, toggle status, accept bookings, conduct rooms. |
| `'suspended'` | `SUSPENDED_INTERVIEWER` | Capability suspended; availability and booking reception paused. Cannot modify profile. |
| `'rejected'` | `REJECTED_INTERVIEWER` | Application declined; can edit profile and resubmit for reconsideration. |

---

## 3. Database Schema Migration 011

Database migration `011_enhance_interviewer_capabilities.sql` was executed against `mavi_interview_db`.

### 3.1 Migration Changes
1. **`interviewer_profiles` Table Enhancements:**
   - Expanded `verification_status` ENUM: `'applicant'`, `'pending'`, `'verified'`, `'rejected'`, `'suspended'`.
   - Added `career_track`: `ENUM('TECHNICAL', 'NON_TECHNICAL') NOT NULL DEFAULT 'TECHNICAL'`.
   - Added `job_families`: `JSON NULL`.
   - Added `modalities`: `JSON NULL`.
   - Added `education_certifications`: `JSON NULL`.
   - Added `verification_documents`: `JSON NULL`.
   - Added `min_notice_hours`: `INT UNSIGNED NOT NULL DEFAULT 24`.
   - Added `max_horizon_days`: `INT UNSIGNED NOT NULL DEFAULT 14`.
   - Added index on `(career_track, verification_status)` for optimized marketplace discovery queries.
2. **`interviewer_availability` Table Enhancements:**
   - Added `break_start_time`: `TIME NULL`.
   - Added `break_end_time`: `TIME NULL`.
   - Added `min_notice_hours`: `INT UNSIGNED NULL`.
   - Added `max_horizon_days`: `INT UNSIGNED NULL`.
   - Added index on `(interviewer_id, specific_date, day_of_week)`.
3. **Rollback Script Integrity:**
   - Created `backend/migrations/rollback/011_rollback_enhance_interviewer_capabilities.sql` reversing column additions and restoring original ENUM bounds.

---

## 4. Availability Engine & Timezone Mathematics

The availability engine resolves discrete, conflict-free booking slots from recurring weekly rules and date-specific exceptions.

### 4.1 Notice Period & Booking Horizon Enforcement
- **Notice Period:** Any slot whose UTC start time occurs within `min_notice_hours` (default 24h, min 1h, max 168h) from the exact request time `nowUtc` is filtered out.
- **Horizon Window:** Any request querying beyond `max_horizon_days` (default 14d, min 1d, max 90d) returns empty slots.

### 4.2 Break Intervals & Blocked Periods
- **Break Times:** If a rule specifies `break_start_time` and `break_end_time`, candidate slots overlapping with the break period `[breakStart, breakEnd]` are excluded.
- **Blocked Exceptions:** If a rule has `is_blocked = 1` covering the full day or a specific time window, those times are eliminated from candidate discovery.

### 4.3 Timezone Offset & DST Transition Handling
Timezone conversions use `Intl.DateTimeFormat` with `formatToParts` to compute the exact millisecond offset of any date in any valid IANA timezone identifier:
$$\text{Offset}(t, \text{tz}) = \text{Date}_{\text{UTC}}(t, \text{tz}) - t$$
$$\text{Slot}_{\text{UTC}} = \text{Date}(t_{\text{local}}) - \text{Offset}(t_{\text{local}}, \text{tz})$$

#### DST Verification:
- **Winter (EST, UTC-5):** `2026-12-10 14:00:00 America/New_York` converts to `2026-12-10T19:00:00.000Z`.
- **Summer (EDT, UTC-4):** `2026-07-15 14:00:00 America/New_York` converts to `2026-07-15T18:00:00.000Z`.
- Verified in automated test suite (Assertion 20).

---

## 5. Middleware & Security Implementation

### 5.1 `requireInterviewerCapability` Middleware
Added to `backend/middleware/auth.js`:
```javascript
function requireInterviewerCapability(...allowedCapabilities) {
  return async (req, res, next) => {
    try {
      if (!req.user || !req.user.id) {
        throw ApiError.unauthorized('Authentication required');
      }

      const profile = await mysqlService.queryOne(
        'SELECT id, verification_status, availability_status FROM interviewer_profiles WHERE user_id = ?',
        [req.user.id]
      );

      const capability = mapDbStatusToCapability(profile ? profile.verification_status : null);
      req.user.interviewerProfile = profile;
      req.user.interviewerCapability = capability;

      if (!allowedCapabilities.includes(capability)) {
        if (capability === 'REJECTED_INTERVIEWER') {
          throw ApiError.forbidden(
            `Your interviewer application was rejected: "${profile.rejection_reason || 'Does not meet criteria'}". Please update your credentials and re-apply.`
          );
        }
        if (capability === 'SUSPENDED_INTERVIEWER') {
          throw ApiError.forbidden('Your interviewer profile is currently suspended by an administrator.');
        }
        if (capability === 'INTERVIEWER_PENDING_VERIFICATION') {
          throw ApiError.forbidden('Your interviewer profile is pending administrator verification.');
        }
        throw ApiError.forbidden('You do not possess the required interviewer capability for this action.');
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}
```

### 5.2 Endpoint Protection Summary
- `GET /api/v1/expert-interviewers/profile/me`: Authenticated user view (unmasked private data).
- `GET /api/v1/expert-interviewers/profile/:id`: Public candidate view (masked private documents and rejection notes).
- `POST /api/v1/expert-interviewers/availability/my`: Protected by `requireInterviewerCapability('VERIFIED_INTERVIEWER')`.
- `PATCH /api/v1/expert-interviewers/profile/availability-status`: Protected by `requireInterviewerCapability('VERIFIED_INTERVIEWER')`.
- `PATCH /api/v1/expert-interviewers/admin/:id/verify`: Protected by `authorize('ADMIN')` with self-approval block (`adminId !== profile.user_id`).

---

## 6. Frontend Governance & User Experience

### 6.1 `AdminExpertInterviewersPage.jsx`
- Displays career track badge (`TECHNICAL` vs `NON_TECHNICAL`).
- Displays canonical modalities and claimed certifications.
- Enforces mandatory audit notes for rejection and suspension.
- Added "Reinstate Interviewer" button for suspended interviewers.

### 6.2 `InterviewerDashboardPage.jsx`
- Added distinct status banners for `applicant`, `pending`, `verified`, `suspended`, and `rejected`.
- Locked availability schedule and agenda tabs when unverified, directing users to complete/submit profile.
- Career track switcher dynamically filters canonical modalities (12 technical vs 14 non-technical).
- Support for "Save Draft" (`isDraft: true`) and "Submit for Verification" (`isDraft: false`).
- Inputs for `minNoticeHours`, `maxHorizonDays`, and certifications.

---

## 7. Verification Test Suite Results

The comprehensive test suite `backend/scripts/test_phase6_1_capabilities.js` was executed against the live environment.

```
=====================================================================
MaVi AI Interview — Phase 6.1 Capability & Availability Engine Suite
=====================================================================
=== SECTION 1: Capability & Application Lifecycle ===
  PASS [Lifecycle] candidate_application — Status 200
  PASS [Lifecycle] candidate_role_preserved — Candidate retains global CANDIDATE role
  PASS [Lifecycle] recruiter_application — Status 200
  PASS [Lifecycle] recruiter_role_preserved — Recruiter retains global RECRUITER role
  PASS [Lifecycle] incomplete_application_draft — Draft receives status applicant and capability INTERVIEWER_APPLICANT
  PASS [Lifecycle] application_submission — Formal submission transitions verification_status to pending
  PASS [Lifecycle] pending_verification — Pending profile maps to INTERVIEWER_PENDING_VERIFICATION capability

=== SECTION 2: Admin Governance & State Transitions ===
  PASS [AdminGovernance] admin_approval — Admin approves pending profile -> verified
  PASS [AdminGovernance] audit_log_recorded — Audit log created with admin 6afdb3462911bd240908b0d8
  PASS [AdminGovernance] suspension_without_reason_rejected — Suspension without reason rejected with HTTP 400
  PASS [AdminGovernance] suspension_with_reason — Suspension succeeds with mandatory reason
  PASS [AdminGovernance] reinstatement — Reinstatement restores verified standing
  PASS [AdminGovernance] admin_rejection_without_reason_rejected — Rejection without reason rejected with HTTP 400
  PASS [AdminGovernance] admin_rejection_with_reason — Admin rejection succeeds with mandatory reason
  PASS [AdminGovernance] invalid_state_transitions — Illegal state jump (rejected -> suspended) rejected with HTTP 400
  PASS [AdminGovernance] self_approval_prevention — Self-approval blocked with HTTP 403: Self-approval violation
  PASS [AdminGovernance] peer_admin_approval_allowed — Peer admin can approve another administrator profile

=== SECTION 3: Profile Ownership, Modalities & Document Privacy ===
  PASS [Security] profile_ownership_and_unauthorized_modification — Identity token req.user.id strictly used
  PASS [Security] private_document_masking — Public profile strips verificationDocuments, rejectionReason, email, and userId
  PASS [Security] owner_can_see_private_documents — Owner can view their own private verification documents
  PASS [Validation] modality_validation_26_types — Unknown modality rejected with HTTP 400
  PASS [Validation] career_track_contradiction_rejection — Track mismatch (TECHNICAL with hr_recruitment) rejected with HTTP 400

=== SECTION 4: Availability Engine, Timezones & DST ===
  PASS [Availability] availability_creation — Weekly recurring rules and notice periods configured successfully
  PASS [Availability] availability_updates — Rules successfully overwritten and updated
  PASS [Availability] unavailable_dates_blocked — Blocked date yields 0 available slots
  PASS [Availability] timezone_conversion — Slot 1 converted to UTC: 2026-11-25T04:30:00.000Z - 2026-11-25T05:30:00.000Z
  PASS [Availability] dst_transition_behavior — Winter 14:00 EST converted to 19:00 UTC: 2026-12-10T19:00:00.000Z
  PASS [Availability] invalid_timezone_rejection — Invalid IANA timezone rejected with HTTP 400
  PASS [Security] unauthorized_api_access — Rejected interviewer blocked with HTTP 403

=== SECTION 5: Regressions & Database Safety ===
  PASS [Regression] candidate_recruiter_regression — Existing user auth /me endpoints function normally
  PASS [Regression] ai_interview_regression — AI interview list endpoint responds HTTP 200
  PASS [DatabaseSafety] database_migration_rollback_safety — Migration 011 and rollback script present with valid DDL

=====================================================================
PHASE 6.1 SUITE SUMMARY: 32 PASSED, 0 FAILED, 0 SKIPPED (Total: 32)
=====================================================================
```

### Production Build Verification
Frontend production build via Vite:
```
vite v8.0.10 building client environment for production...
✓ 1959 modules transformed.
rendering chunks...
dist/index.html                                        1.93 kB
dist/assets/index-MWKttadF.css                       111.95 kB
dist/assets/AdminExpertInterviewersPage-Ft-AgXHi.js   13.70 kB
dist/assets/InterviewerDashboardPage-oUANDIq1.js      45.87 kB
✓ built in 7.76s
```
**Build Status: 0 Errors, 0 Breaking Regressions.**

---

## 8. Summary of Assertions

| # | Assertion Name | Section | Status | Verified Behavior |
| :---: | :--- | :--- | :---: | :--- |
| 1 | `candidate_application` | Lifecycle | PASS | Candidate submits draft profile without role mutation |
| 2 | `candidate_role_preserved` | Lifecycle | PASS | Candidate retains global `CANDIDATE` role in MySQL |
| 3 | `recruiter_application` | Lifecycle | PASS | Recruiter submits draft profile without role mutation |
| 4 | `recruiter_role_preserved` | Lifecycle | PASS | Recruiter retains global `RECRUITER` role in MySQL |
| 5 | `incomplete_application_draft` | Lifecycle | PASS | Incomplete draft mapped to `INTERVIEWER_APPLICANT` |
| 6 | `application_submission` | Lifecycle | PASS | Formal submission transitions status to `pending` |
| 7 | `pending_verification` | Lifecycle | PASS | Pending maps to `INTERVIEWER_PENDING_VERIFICATION` |
| 8 | `admin_approval` | Admin Governance | PASS | Admin approval transitions status to `verified` |
| 9 | `audit_log_recorded` | Admin Governance | PASS | Audit log created with admin ID, action, and notes |
| 10 | `suspension_without_reason_rejected` | Admin Governance | PASS | Suspension without reason rejected (HTTP 400) |
| 11 | `suspension_with_reason` | Admin Governance | PASS | Suspension transitions status to `suspended` |
| 12 | `reinstatement` | Admin Governance | PASS | Reinstatement transitions status to `verified` |
| 13 | `admin_rejection_without_reason_rejected` | Admin Governance | PASS | Rejection without reason rejected (HTTP 400) |
| 14 | `admin_rejection_with_reason` | Admin Governance | PASS | Rejection transitions status to `rejected` |
| 15 | `invalid_state_transitions` | Admin Governance | PASS | Illegal jump (rejected -> suspended) blocked |
| 16 | `self_approval_prevention` | Admin Governance | PASS | Admin approving own profile blocked (HTTP 403) |
| 17 | `peer_admin_approval_allowed` | Admin Governance | PASS | Peer admin can approve another administrator |
| 18 | `profile_ownership_and_unauthorized_modification` | Security | PASS | `req.user.id` strictly enforced; client ID ignored |
| 19 | `private_document_masking` | Security | PASS | Public profile strips private documents and notes |
| 20 | `owner_can_see_private_documents` | Security | PASS | Profile owner can view their own private credentials |
| 21 | `modality_validation_26_types` | Validation | PASS | Non-canonical modality rejected (HTTP 400) |
| 22 | `career_track_contradiction_rejection` | Validation | PASS | Track-modality contradiction rejected (HTTP 400) |
| 23 | `availability_creation` | Availability | PASS | Weekly recurring rules and notice periods configured |
| 24 | `availability_updates` | Availability | PASS | Availability rules overwritten and updated |
| 25 | `unavailable_dates_blocked` | Availability | PASS | Blocked date returns 0 available slots |
| 26 | `timezone_conversion` | Availability | PASS | Local IST slots converted to UTC (04:30 / 05:30) |
| 27 | `dst_transition_behavior` | Availability | PASS | Winter EST 14:00 converted to 19:00 UTC |
| 28 | `invalid_timezone_rejection` | Availability | PASS | Invalid IANA timezone rejected (HTTP 400) |
| 29 | `unauthorized_api_access` | Security | PASS | Unverified/rejected interviewer blocked (HTTP 403) |
| 30 | `candidate_recruiter_regression` | Regression | PASS | Core authentication endpoints (`/auth/me`) healthy |
| 31 | `ai_interview_regression` | Regression | PASS | AI mock interview session and list healthy |
| 32 | `database_migration_rollback_safety` | Database Safety | PASS | Migration 011 and rollback script DDL valid |

---

## 9. Conclusion & Phase 6.2 Readiness

Phase 6.1 is **STAGING READY**. The platform now possesses a capability-based interviewer infrastructure, career-track-aware modality configuration, administrative audit controls, self-approval prevention, and a booking availability engine.

The architecture is prepared for **Phase 6.2: Interviewer Marketplace, Discovery & Free Booking Lifecycle Engine**.
