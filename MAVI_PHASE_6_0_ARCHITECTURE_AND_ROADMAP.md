# MaVi AI Interview — Phase 6.0 Architecture Audit, System Design & Implementation Roadmap
## Unified Expert Interviewer, Mock Interview & Human Evaluation Ecosystem

**Document Version:** 1.0.0-PROD-DESIGN  
**Status:** DRAFT / PENDING PHASE 6.1 APPROVAL  
**Platform Version:** MaVi AI Interview v6.0-architecture  
**Baseline Verification:** Phase 5.3 Staging Ready (390/390 Regression Assertions Passing)  
**Date:** November 18, 2026  

---

## Executive Summary & Product Objective

The MaVi AI Interview platform has successfully hardened its foundational systems through Phases 1 to 5.3: career taxonomy, track-first onboarding, role-aware interview configurations, adaptive Gemini question generation, private benchmark protection, multi-process distributed session concurrency, and role-aware answer evaluation with grounded evidence verification.

**Phase 6** establishes the **Unified Professional Interview Ecosystem**, integrating human expertise with AI intelligence into a cohesive, production-grade mock interview marketplace and recruiter assessment platform.

### Core Ecosystem Pillars

1. **AI Mock Interviews:** Autonomous, adaptive, 26-modality interview simulation powered by Gemini and role-aware rubrics (established in Phases 4–5.3).
2. **Human Expert Mock Interviews:** High-fidelity 1-on-1 video interview sessions conducted by verified industry practitioners.
3. **Verified Interviewer Marketplace:** Secure discovery, profile vetting, skill matching, and availability scheduling for industry experts across TECHNICAL and NON_TECHNICAL tracks.
4. **Mock Interview Booking Engine:** Concurrency-guarded, timezone-aware booking lifecycle (request, accept, reschedule, cancel, complete) preventing double-booking and slot collisions.
5. **Live Video Interview Room:** Low-latency WebRTC peer-to-peer audio/video streaming backed by ephemeral RFC 5766 REST API credentials, Socket.io signaling, in-room question management, and private notes.
6. **Human Evaluation Scorecard:** Structured post-interview evaluation leveraging Phase 5's 5-criteria rubrics, separate from AI evaluation records, providing a transparent dual-evaluation view.
7. **Human Reviewer Audit Panel:** Dedicated moderation and dispute resolution console for reviewing AI evaluations flagged with `requiresHumanReview = true` or candidate-contested evaluations.
8. **Recruiter-Led Candidate Assessments:** Structured interview assignment, verified interviewer delegation, candidate comparison dossiers, and hiring decision workflows with strict multi-tenant isolation.

---

## 1. Existing Architecture Audit

A thorough audit of the active codebase confirms that substantial infrastructure is already operational and must be preserved, extended, and integrated without duplicate architectures.

```
┌──────────────────────────────────────────────────────────────────────────────────────────────┐
│                                   MAVI HYBRID ARCHITECTURE                                   │
├────────────────────────────────┬─────────────────────────────┬──────────────────────────────┤
│      Supabase Auth (IdP)       │       MongoDB Engine        │         MySQL Engine         │
├────────────────────────────────┼─────────────────────────────┼──────────────────────────────┤
│ • Primary JWT Issuance         │ • User & Profile Documents  │ • Relational users & roles   │
│ • UUID Identity Provider       │ • Interview Configurations  │ • Role permissions (RBAC)    │
│ • Secure Password & MFA        │ • Question & Benchmark Store│ • Interviewer Profiles       │
│ • Client Session Management    │ • Responses & Rubrics       │ • Interviewer Availability   │
│ • Webhook-driven user sync     │ • Reports & Scorecards      │ • Bookings & Schedule Slots  │
│                                │ • LiveInterviewSessions     │ • Human Evaluations          │
│                                │ • Distributed Session Locks │ • Verification Audit Logs    │
│                                │ • Resume Analysis Data      │ • Recruiter Pipelines        │
└────────────────────────────────┴─────────────────────────────┴──────────────────────────────┘
```

### 1.1 Authentication & Authorization Subsystem
- **Current State:** Handled by [backend/middleware/auth.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/middleware/auth.js). Primary IdP is Supabase Auth issuing RS256 JWT tokens. `authenticate` middleware verifies tokens via Supabase Admin SDK or local JWT fallback, then synchronizes via `userSyncService.syncUser(supaUser)` into MySQL (`users`, `user_roles`, `user_profiles`) and MongoDB (`users`, `profiles`).
- **Canonical Global Roles:** Strictly constrained to three: `CANDIDATE`, `RECRUITER`, and `ADMIN`. Role normalization maps legacy names (`fresher`, `interviewer`, `super admin`) deterministically into these three.
- **Permission Checking:** Granular RBAC permissions exist in MySQL (`permissions`, `role_permissions`). Middleware `requirePermission` verifies specific capabilities.
- **Phase 6 Implication:** We **must not** create a fourth global role (`INTERVIEWER`). Instead, interviewer status must be modeled as a capability and verified profile linked to the existing user.

### 1.2 Candidate and Recruiter Profiles
- **Current State:** 
  - Candidates: Managed by [Profile.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/models/Profile.js) in MongoDB and synced to MySQL `user_profiles`. Includes `careerTrack` (`TECHNICAL`, `NON_TECHNICAL`), `experienceLevel` (6 tiers), `targetRole`, and `skills`.
  - Recruiters: Managed in MySQL `recruiter_profiles`, `recruiter_skills`, and `recruiter_availability`. Verified via `requireVerifiedRecruiter` in `auth.js`.
- **Phase 6 Implication:** An expert interviewer profile (`interviewer_profiles`) already exists in MySQL with verification statuses (`pending`, `verified`, `rejected`, `suspended`). We reuse this directly.

### 1.3 Admin Control Center
- **Current State:** Implemented in [backend/controllers/admin.controller.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/controllers/admin.controller.js) and frontend [AdminDashboardPage.jsx](file:///c:/Users/mayur/Desktop/MaviAI-INterview/frontend/src/pages/AdminDashboardPage.jsx). Features user management, role assignment, platform analytics, and basic interviewer verification via [AdminExpertInterviewersPage.jsx](file:///c:/Users/mayur/Desktop/MaviAI-INterview/frontend/src/pages/AdminExpertInterviewersPage.jsx).
- **Phase 6 Implication:** Admin capabilities must be extended to include the **Human Reviewer Audit Panel** (Task 7) for handling adversarial flags and scoring disputes.

### 1.4 Interview Configuration Engine
- **Current State:** Defined in [backend/utils/interviewConfigEngine.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/utils/interviewConfigEngine.js). Defines 26 canonical modalities across TECHNICAL (12) and NON_TECHNICAL (14) tracks, mapped to validated question counts, durations, and allowed difficulty levels based on the candidate's verified profile tier.
- **Phase 6 Implication:** Human mock interviews and recruiter assessments must reuse these exact 26 modalities and configuration rules to ensure consistency between AI and human evaluations.

### 1.5 Gemini Question Generation & Answer Evaluation
- **Current State:** Implemented in `interviewQuestionGeneration.service.js`, `geminiClient.js`, and `answerEvaluation.service.js`. Questions include competencies, signals, and benchmarks. Answers are evaluated against 5-criteria rubrics in [interviewRubrics.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/src/ai/rubrics/interviewRubrics.js). Reports persist in [Report.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/models/Report.js) with `requiresHumanReview` flags.
- **Phase 6 Implication:** The human evaluator scorecard must reuse the same 5-criteria rubrics and scoring weightings as Phase 5, enabling apples-to-apples comparisons.

### 1.6 Socket.io and WebRTC Real-Time Subsystem
- **Current State:** Implemented in [backend/sockets/liveSignal.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/sockets/liveSignal.js) and [backend/config/webrtc.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/config/webrtc.js). Generates ephemeral Coturn TURN/TURNS credentials via RFC 5766 REST API with time-windowed HMAC-SHA1 tokens. Handles room joining, SDP offer/answer exchange, ICE candidates, and a 60-second disconnect grace period.
- **Room Authorization:** `verifyRoomAccess` in `liveSignal.js` already supports `interviewer_bookings` (expert interviews), `interview_requests` (recruiter matching), and `LiveInterviewSession` (AI practice).
- **Phase 6 Implication:** Infrastructure is production-ready. We must build the in-room interactive interviewer console on top of this signaling layer.

### 1.7 Session Locking & Concurrency
- **Current State:** [InterviewSessionLock.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/models/InterviewSessionLock.js) provides distributed MongoDB locking with TTL indices (120s) for AI session generation. In MySQL, `system_locks` provides database-level mutex primitives.
- **Phase 6 Implication:** For booking scheduling, we must utilize MySQL transactional row-level locking (`SELECT ... FOR UPDATE`) to prevent concurrent double-booking of interviewer time slots.

### 1.8 Database Synchronization & Data Mapping
- **Current State:** `userSync.service.js` and `mysql.service.js` bridge Supabase UUIDs, MySQL integer/UUID IDs, and MongoDB `_id` / `supabaseId`.
- **Phase 6 Implication:** All new records must use the canonical MySQL `users(id)` (UUID) foreign key and resolve MongoDB `userId` via `req.user.mongoId` or `req.user.id`. Client-supplied IDs must never be trusted.

---

## 2. Reusable Module Inventory

Phase 6 leverages existing production-tested modules, ensuring zero architectural duplication:

| Subsystem | Existing File / Module | Phase 6 Role | Modifications Required |
| :--- | :--- | :--- | :--- |
| **Authentication** | `backend/middleware/auth.js` | Enforce canonical roles and RBAC | Add `requireInterviewerCapability` middleware |
| **User Synchronization** | `backend/services/userSync.service.js` | Tri-database identity reconciliation | None (already synchronizes Supabase, MySQL, Mongo) |
| **Interview Configuration** | `backend/utils/interviewConfigEngine.js` | 26 Modalities, durations, difficulty | None (reuse 26 canonical modalities for bookings) |
| **Evaluation Rubrics** | `backend/src/ai/rubrics/interviewRubrics.js` | 5-Criteria weighted rubrics | None (human scorecards map to identical criteria) |
| **AI Evaluation Engine** | `backend/services/answerEvaluation.service.js`| Generates AI baseline scorecards | Connect `requiresHumanReview` to audit queue |
| **Report Model** | `backend/models/Report.js` | Unified candidate scorecard storage | Add `humanEvaluationId` and `dualScorecard` field |
| **WebRTC Credentials** | `backend/config/webrtc.js` | Ephemeral TURN/STUN HMAC tokens | None (fully compliant with RFC 5766) |
| **Socket.io Signaling** | `backend/sockets/liveSignal.js` | Real-time signaling & room access | Add in-room question push & note sync events |
| **Notifications** | `backend/services/notification.service.js` | Real-time email/in-app notifications | Add booking lifecycle notification templates |
| **Interviewer Service** | `backend/services/expertInterviewer.service.js`| Profile, availability & bookings | Harden concurrency locking & pricing support |
| **Live Room Frontend** | `frontend/src/pages/LiveInterviewPage.jsx` | WebRTC video interface | Refactor into modular console with question notes |
| **Interviewer UI** | `frontend/src/pages/InterviewerDashboardPage.jsx`| Interviewer workspace | Integrate scorecard submission & calendar view |
| **Candidate UI** | `frontend/src/pages/CandidateInterviewersPage.jsx`| Marketplace discovery & booking | Add career track filtering & slot selector |
| **Admin UI** | `frontend/src/pages/AdminExpertInterviewersPage.jsx`| Verification queue | Add Reviewer Audit Queue tab |

---

## 3. Role and Capability Authorization Matrix

### 3.1 Preservation of Canonical Global Roles
To protect backward compatibility, security invariants, and database constraints, the three global roles remain inviolate:
- `CANDIDATE`: Default role for all job seekers, students, and professionals.
- `RECRUITER`: Corporate talent acquisition, hiring managers, and recruiting agency users.
- `ADMIN`: Platform operations, moderation, and compliance administrators.

### 3.2 Interviewer as a Verified Capability
An "Interviewer" is **not** a fourth global role. It is a verified capability that can be granted to an authenticated user (`CANDIDATE` or `RECRUITER`) who passes platform vetting.

```
┌────────────────────────────────────────────────────────┐
│              AUTHENTICATED USER ACCOUNT                │
│  Global Role: CANDIDATE (or RECRUITER)                 │
├────────────────────────────────────────────────────────┤
│  Optional Verified Capability: EXPERT INTERVIEWER      │
│  Capability State: VERIFIED_INTERVIEWER                │
│  Profile: interviewer_profiles (MySQL)                 │
│                                                        │
│  ► Can book AI interviews as candidate                 │
│  ► Can receive & conduct expert mock bookings          │
│  ► Can submit official human scorecards                │
└────────────────────────────────────────────────────────┘
```

### 3.3 The Four Interviewer Capability States

1. **`INTERVIEWER_APPLICANT`:** User has initiated an application or draft profile. Not listed publicly; cannot set availability or accept bookings.
2. **`INTERVIEWER_PENDING_VERIFICATION`:** Profile submitted with required credentials (experience, resume, LinkedIn, skills). In review by Admin.
3. **`VERIFIED_INTERVIEWER`:** Approved by Admin. Active in the public marketplace; can configure availability, receive bookings, conduct sessions, and submit evaluations.
4. **`SUSPENDED_INTERVIEWER`:** Administratively disabled due to quality issues, no-shows, or policy violations. Public listing hidden; active bookings cancelled or re-assigned.

### 3.4 Capability Authorization Matrix

| Action / Endpoint | CANDIDATE (Standard) | INTERVIEWER_APPLICANT | VERIFIED_INTERVIEWER | RECRUITER | ADMIN |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Browse Interviewer Marketplace** | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Request Interview Booking** | ✅ | ✅ | ✅ | ❌ | ❌ |
| **Apply for Interviewer Capability** | ✅ | In Progress | Already Active | ✅ | N/A |
| **Manage Availability Rules** | ❌ | ❌ | ✅ | ❌ | ✅ (Oversight) |
| **Accept/Reject/Reschedule Booking** | ❌ | ❌ | ✅ (Own Bookings) | ❌ | ✅ (Supervision) |
| **Join Live Video Interview Room** | ✅ (If Participant) | ❌ | ✅ (If Participant) | ✅ (If Assigned) | ✅ (Moderator) |
| **Submit Human Scorecard** | ❌ | ❌ | ✅ (Assigned Room) | ✅ (Assessment) | ❌ |
| **Admin Verification of Interviewers**| ❌ | ❌ | ❌ | ❌ | ✅ |
| **Access Human Reviewer Audit Panel** | ❌ | ❌ | ❌ | ❌ | ✅ |
| **Create Recruiter Candidate Assessment**| ❌ | ❌ | ❌ | ✅ | ✅ |

---

## 4. Interviewer Verification Lifecycle

```mermaid
stateDiagram-v2
    [*] --> UNREGISTERED
    UNREGISTERED --> INTERVIEWER_APPLICANT: Submit Profile Draft
    INTERVIEWER_APPLICANT --> INTERVIEWER_PENDING_VERIFICATION: Submit Credentials & Documents
    
    state Admin_Review {
        INTERVIEWER_PENDING_VERIFICATION --> VERIFIED_INTERVIEWER: Admin Approves (Meets Criteria)
        INTERVIEWER_PENDING_VERIFICATION --> REJECTED: Admin Rejects (Insufficient Exp / Invalid Proof)
    }
    
    REJECTED --> INTERVIEWER_PENDING_VERIFICATION: Re-apply with updated documents
    
    VERIFIED_INTERVIEWER --> SUSPENDED_INTERVIEWER: Policy Violation / High No-Show Rate
    SUSPENDED_INTERVIEWER --> VERIFIED_INTERVIEWER: Admin Reinstates (Dispute Resolved)
```

### 4.1 Verification Criteria
- Minimum 3 years of verified industry experience in target domain.
- Valid corporate email, LinkedIn profile, or GitHub repository proof.
- Passing profile review (headline, detailed bio, domain specializations, interview types).
- Mandatory agreement to the Interviewer Code of Conduct (anti-harassment, confidentiality, punctuality).

### 4.2 Audit Trail
Every status transition is logged to `interviewer_verification_logs` with:
- `interviewer_id`: Targeted profile ID.
- `admin_id`: Acting administrator's user ID.
- `action`: `'approved'`, `'rejected'`, `'suspended'`, `'reinstated'`.
- `previous_status` and `new_status`.
- `notes` / `rejection_reason`.
- Immutable `created_at` timestamp.

---

## 5. Marketplace User Journeys

```
Candidate Discovery Journey:
[Browse Marketplace] ──► [Filter: Track, Modality, Skills, Rating] ──► [View Public Profile]
                                                                                │
[Confirmed Booking] ◄── [Submit Request] ◄── [Select Date & Slot] ◄────────────┘

Interviewer Lifecycle Journey:
[Interviewer Workspace] ──► [Set Weekly Availability] ──► [Incoming Booking Alert]
                                                                   │
[Submit Scorecard] ◄── [Conduct Live WebRTC Room] ◄── [Accept Booking Slot]
```

### 5.1 Candidate Discovery Journey
1. Candidate navigates to `/candidate/interviewers`.
2. Filters by Career Track (`TECHNICAL` vs `NON_TECHNICAL`), Specific Modality (e.g. `system_design`, `hr_recruitment`, `sales_pitch_negotiation`), Skills (e.g. React, Go, Financial Modeling), Experience Tier, Minimum Rating, and Language.
3. Views interviewer profile cards displaying verified badges, company/designation, total reviews, average rating (1–5 stars), and available slots.
4. Selects a date to view dynamically computed available slots (duration: 30, 45, or 60 minutes).
5. Submits booking request with preparation notes and target interview focus.

### 5.2 Interviewer Booking Journey
1. Interviewer receives in-app and email notification: "New Interview Booking Request".
2. Navigates to `/interviewer/dashboard` to view pending requests with candidate focus areas.
3. Actions: **Accept**, **Reject** (with reason), or **Propose Reschedule** (with alternative date/time).
4. Upon acceptance, the session transitions to `accepted` and a unique `roomId` is provisioned.

---

## 6. Booking State Machine & Concurrency Controls

```mermaid
stateDiagram-v2
    [*] --> PENDING: Candidate submits request
    PENDING --> ACCEPTED: Interviewer accepts
    PENDING --> REJECTED: Interviewer rejects (reason logged)
    PENDING --> CANCELLED: Candidate cancels before acceptance
    
    ACCEPTED --> RESCHEDULE_REQUESTED: Interviewer/Candidate requests change
    RESCHEDULE_REQUESTED --> ACCEPTED: Counter-party accepts new slot
    RESCHEDULE_REQUESTED --> CANCELLED: Counter-party declines reschedule
    
    ACCEPTED --> CANCELLED: Either party cancels (> 2 hours prior)
    ACCEPTED --> IN_PROGRESS: Participant enters room at scheduled time
    
    IN_PROGRESS --> COMPLETED: Interview conducted & scorecard submitted
    IN_PROGRESS --> NO_SHOW: One or both parties fail to attend
```

### 6.1 Concurrency & Double-Booking Protection
To prevent race conditions where two candidates book the same interviewer slot concurrently:
1. Availability slots are evaluated against existing bookings where `status IN ('pending', 'accepted', 'in_progress', 'reschedule_requested')`.
2. When creating a booking, a MySQL transaction acquires an exclusive row-level lock on the interviewer's availability and existing bookings:
   ```sql
   START TRANSACTION;
   SELECT id FROM interviewer_bookings 
   WHERE interviewer_id = ? 
     AND scheduled_date = ? 
     AND status IN ('pending', 'accepted', 'in_progress', 'reschedule_requested')
     AND ((start_time < ? AND end_time > ?) OR (start_time >= ? AND start_time < ?))
   FOR UPDATE;
   -- If count > 0, throw 409 Conflict: "Slot has already been reserved"
   -- Otherwise, INSERT into interviewer_bookings ...
   COMMIT;
   ```
3. A unique composite index `(interviewer_id, scheduled_date, start_time)` ensures hardware-level uniqueness on non-cancelled sessions.

### 6.2 Timezone Normalization
- All availability rules and booking timestamps are stored in UTC format (`scheduled_date` as UTC Date, `start_time` / `end_time` as UTC Time, and `scheduled_at` as UTC Timestamp).
- The client provides its local IANA timezone (e.g. `'America/New_York'`, `'Asia/Kolkata'`).
- The backend converts local requested times to UTC for verification and persistence, and formats UTC times back to candidate/interviewer local timezones in API responses.

---

## 7. Live Video Interview Room Architecture

```
┌────────────────────────────────────────────────────────────────────────┐
│                        LIVE INTERVIEW ROOM                              │
├──────────────────────────────────┬─────────────────────────────────────┤
│        WebRTC Media Plane        │       Socket.io Control Plane       │
├──────────────────────────────────┼─────────────────────────────────────┤
│ • Peer-to-Peer Audio & Video     │ • Room Join Authorization           │
│ • DTLS-SRTP Media Encryption     │ • WebRTC SDP Offer / Answer Sync    │
│ • Ephemeral Coturn HMAC-SHA1     │ • ICE Candidate Exchange            │
│ • STUN / TURN over UDP (Low Lat) │ • 60-second Disconnect Grace Timer  │
│ • TURN over TCP / TLS (Fallback) │ • In-Room Question Checklist Sync   │
│ • Zero recording by default      │ • Private In-Call Notes Autosave    │
└──────────────────────────────────┴─────────────────────────────────────┘
```

### 7.1 Signaling & Connection Flow
1. **Join Authorization:** When a client emits `join-room`, `verifyRoomAccess(user, roomId)` executes on the server:
   - Verifies the user is either the assigned candidate or interviewer for the `bookingId`.
   - Admin users are allowed for moderation/quality oversight.
   - Unauthorized users receive `403 Forbidden` (`code: 'FORBIDDEN'`).
   - If session is `completed`, re-entry is blocked (`code: 'INTERVIEW_COMPLETED'`).
2. **Media Negotiation:**
   - Ephemeral TURN credentials fetched via `GET /api/v1/live/ice-servers`.
   - Participants exchange `offer`, `answer`, and `ice-candidate` through Socket.io room rooms.
3. **Resilience & Disconnect Grace:**
   - If a participant drops, status changes to `TEMPORARILY_DISCONNECTED` and a 60-second timer begins.
   - If the user reconnects within 60s, state restores to `ACTIVE`.
   - If timer expires, session transitions to `DISCONNECTED` and notifies the remaining peer.
4. **In-Room Console:**
   - **Interviewer View:** Video feed, interactive question selector (pulled from the interview configuration), live notes scratchpad (autosaved via Socket), and a "Finish Interview & Open Scorecard" button.
   - **Candidate View:** Video feed, shared code/screen view (if technical), meeting timer, and connection status indicator.
5. **Recording Safety:** Recording is **disabled by default**. Audio/video packets flow peer-to-peer and are never stored on platform servers.

---

## 8. Human Evaluation Scorecard Architecture

### 8.1 Schema Separation (AI vs Human)
To prevent silent corruption of algorithmic data and maintain legal auditability, AI and Human evaluation records are maintained separately:
- **AI Scorecards:** Stored in MongoDB `Report` collection (`evaluationVersion: 'v5.0-role-aware'`).
- **Human Scorecards:** Stored in MySQL `interviewer_evaluations` table and cross-referenced in MongoDB.

```
┌──────────────────────────┐             ┌──────────────────────────┐
│   MongoDB: Report        │             │ MySQL: interviewer_eval  │
├──────────────────────────┤             ├──────────────────────────┤
│ • AI Overall Score (0-10)│             │ • Human Score (0-10)     │
│ • AI 5 Criteria Breakdown│             │ • 5 Criteria Breakdown   │
│ • Transcript Citations   │             │ • Detailed Feedback      │
│ • requiresHumanReview    │◄───LINK────►│ • Strengths & Growth     │
│ • dualScorecardRef       │             │ • Hiring Recommendation  │
│                          │             │ • is_locked: true        │
└──────────────────────────┘             └──────────────────────────┘
```

### 8.2 Human Scorecard Data Contract
1. **Overall Score:** `DECIMAL(3,1)` from 0.0 to 10.0.
2. **Criteria Breakdown:** JSON map of 5 scores matching the modality's rubric from `interviewRubrics.js` (e.g. for System Design: `architecturalSoundness`, `scalabilityAndPerformance`, `reliabilityAndFaultTolerance`, `tradeoffAnalysis`, `communicationAndStructure`).
3. **Qualitative Observations:**
   - `strengths`: Array of verified strengths with concrete examples.
   - `growth_areas`: Specific skill gaps or areas for development.
   - `detailed_feedback`: Narrative evaluation of candidate performance.
   - `recommended_topics`: Suggested preparation resources or topics.
4. **Hiring Recommendation:** Enum: `'strong_hire'`, `'hire'`, `'leaning_hire'`, `'no_hire'`.
5. **Immutability:** Once submitted, `is_locked` is set to `TRUE`. Modifications require an Admin audit override.

### 8.3 Dual-Scorecard Candidate Report
When a candidate or recruiter views the final report, the frontend renders a **Dual-Perspective Scorecard**:
- **Perspective A (AI Engine):** Objective rubric scoring, grounded transcript citations, and algorithmic consistency.
- **Perspective B (Industry Expert):** Practitioner judgment, industry realism, practical trade-offs, and qualitative mentoring notes.

---

## 9. Human Reviewer Audit Panel Workflow

This completes the workflow identified as untested during Phase 5.3:

```
[Adversarial Answer / Score Anomaly]
                 │
                 ▼
[Set requiresHumanReview = true] ──► [Added to Admin Audit Queue]
                                                  │
                                                  ▼
                                     [Admin / Senior Reviewer]
                                     ├─ Inspect Answer Transcript
                                     ├─ Inspect Grounded Evidence
                                     ├─ Review Adversarial Regex Flag
                                     └─ Select Action:
                                          ├─ CONFIRM_ADVERSARIAL (Score 0.0 finalized)
                                          ├─ OVERRIDE_SCORE (Adjust score with rationale)
                                          └─ DISMISS_FLAG (Approve original score)
                                                  │
                                                  ▼
                                     [Persist in evaluation_audit_logs]
                                     [Update Report.requiresHumanReview = false]
```

### 9.1 Review Queue Interface
- Route: `/admin/review-queue` (strictly restricted to `authorize('ADMIN')`).
- Displays flagged interviews with:
  - `interviewId`, `candidateName`, `category`, `role`, `flagReason`.
  - Flag Type: `ADVERSARIAL_INJECTION`, `ZERO_CONFIDENCE_EVIDENCE`, `CANDIDATE_DISPUTE`.
  - Timestamp flagged.

### 9.2 Audit Log Immutability
Every reviewer decision logs an entry in `evaluation_audit_logs`:
- `audit_id`, `interview_id`, `question_number`.
- `reviewer_id` (Admin user UUID).
- `action`: `'CONFIRM_ADVERSARIAL'`, `'OVERRIDE_SCORE'`, `'DISMISS_FLAG'`, `'RE_EVALUATE'`.
- `original_score`, `adjusted_score`.
- `reviewer_notes`: Mandatory rationale for audit traceability.
- The original AI evaluation record is **never deleted**, maintaining full historic transparency.

---

## 10. Recruiter Assessment Workflow

Recruiters need structured tools to evaluate candidates for specific company roles:

```
[Recruiter Hub] ──► [Create Assessment Specification]
                             │
                             ├─ Target Role & Career Track
                             ├─ Select 1-3 Modalities (e.g. System Design + Behavioral)
                             ├─ Set Target Seniority Tier & Allowed Difficulty
                             └─ Assign Candidate from Pipeline
                                       │
                                       ▼
                   [Assign Interviewer Option]
                   ├─ Option A: Recruiter conducts internally via Live Room
                   └─ Option B: Outsource to Marketplace Verified Expert
                                       │
                                       ▼
                   [Candidate Conducts Interview]
                                       │
                                       ▼
                   [Recruiter Pipeline Dossier]
                   ├─ Review Dual Scorecard (AI + Expert)
                   ├─ Compare Candidate Competency Radar
                   └─ Record Hiring Decision (Advance, Hold, Reject)
```

### 10.1 Multi-Tenant Data Isolation
- Recruiter pipelines and candidate assessments are strictly partitioned by `company_id` / `recruiter_id`.
- A recruiter can only view evaluations and reports for candidates who have applied to or been invited by their company.
- Cross-tenant lookups return `403 Forbidden`.

---

## 11. Database and API Design

### 11.1 MySQL Relational Schemas (Migration 011)

```sql
-- ========================================================================
-- Migration: 011_create_phase6_ecosystem_tables.sql
-- ========================================================================

-- 1. Recruiter Assessments (Custom Interview Specifications)
CREATE TABLE IF NOT EXISTS recruiter_assessments (
    id VARCHAR(36) PRIMARY KEY,
    recruiter_id VARCHAR(36) NOT NULL,
    company_name VARCHAR(150) NOT NULL,
    title VARCHAR(150) NOT NULL,
    career_track ENUM('TECHNICAL', 'NON_TECHNICAL') NOT NULL,
    target_role VARCHAR(150) NOT NULL,
    experience_tier ENUM('FRESHER', 'ENTRY_LEVEL', 'EXPERIENCED', 'SENIOR', 'LEADERSHIP') NOT NULL,
    modalities JSON NOT NULL, -- Array of canonical modality IDs
    difficulty VARCHAR(32) NOT NULL DEFAULT 'intermediate',
    assigned_interviewer_id VARCHAR(36) NULL,
    status ENUM('draft', 'active', 'archived') NOT NULL DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_assessment_recruiter FOREIGN KEY (recruiter_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_assessment_interviewer FOREIGN KEY (assigned_interviewer_id) REFERENCES interviewer_profiles(id) ON DELETE SET NULL,
    INDEX idx_assessment_recruiter (recruiter_id),
    INDEX idx_assessment_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Evaluation Audit Logs (Human Reviewer & Dispute Trail)
CREATE TABLE IF NOT EXISTS evaluation_audit_logs (
    id VARCHAR(36) PRIMARY KEY,
    interview_id VARCHAR(64) NOT NULL,
    question_number INT NULL,
    reviewer_id VARCHAR(36) NOT NULL,
    action ENUM('CONFIRM_ADVERSARIAL', 'OVERRIDE_SCORE', 'DISMISS_FLAG', 'RE_EVALUATE') NOT NULL,
    original_score DECIMAL(3,1) NULL,
    adjusted_score DECIMAL(3,1) NULL,
    reason_code VARCHAR(64) NOT NULL,
    reviewer_notes TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_audit_reviewer FOREIGN KEY (reviewer_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_audit_interview (interview_id),
    INDEX idx_audit_reviewer (reviewer_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

*(Note: `interviewer_profiles`, `interviewer_skills`, `interviewer_experience`, `interviewer_availability`, `interviewer_bookings`, `interviewer_evaluations`, and `interviewer_verification_logs` are already active via Migration 007).*

### 11.2 MongoDB Schema Enhancements
- **`models/Report.js`:**
  ```javascript
  // Added to reportSchema:
  humanEvaluationId: { type: String, default: null }, // MySQL interviewer_evaluations ID
  humanScorecard: {
    overallScore: Number,
    criteriaScores: mongoose.Schema.Types.Mixed,
    feedback: String,
    recommendation: String,
    interviewerName: String,
    interviewerTitle: String,
    submittedAt: Date,
  },
  auditResolution: {
    isResolved: { type: Boolean, default: false },
    resolvedBy: String,
    resolvedAt: Date,
    actionTaken: String,
    resolutionNotes: String,
  }
  ```

---

## 12. API Endpoint Specifications

### 12.1 Expert Interviewer Discovery & Profile
- `GET /api/v1/expert-interviewers`: Discover verified interviewers with filters (`track`, `modality`, `skill`, `minRating`, `page`, `limit`).
- `GET /api/v1/expert-interviewers/profile/:id`: Public profile view for verified interviewers.
- `GET /api/v1/expert-interviewers/profile/me`: Interviewer's own profile management.
- `POST /api/v1/expert-interviewers/profile`: Register or update interviewer profile.
- `PATCH /api/v1/expert-interviewers/profile/availability-status`: Toggle `'available'`, `'busy'`, `'offline'`.

### 12.2 Availability & Scheduling
- `GET /api/v1/expert-interviewers/availability/my`: Get current availability configuration.
- `POST /api/v1/expert-interviewers/availability/my`: Configure recurring weekly rules or specific dates.
- `DELETE /api/v1/expert-interviewers/availability/my/:id`: Delete availability rule.
- `GET /api/v1/expert-interviewers/availability/:interviewerId/slots?date=YYYY-MM-DD`: Compute available, unbooked slots for a given date in candidate timezone.

### 12.3 Booking Lifecycle
- `POST /api/v1/expert-interviewers/bookings`: Submit interview request (guarded by row-level concurrency lock).
- `GET /api/v1/expert-interviewers/bookings/candidate`: Candidate booking history.
- `GET /api/v1/expert-interviewers/bookings/interviewer`: Interviewer incoming & scheduled sessions.
- `GET /api/v1/expert-interviewers/bookings/:id`: Booking details with authorization checks.
- `PATCH /api/v1/expert-interviewers/bookings/:id/accept`: Interviewer confirms booking.
- `PATCH /api/v1/expert-interviewers/bookings/:id/reject`: Interviewer declines booking with reason.
- `PATCH /api/v1/expert-interviewers/bookings/:id/reschedule`: Propose new date/time slot.
- `PATCH /api/v1/expert-interviewers/bookings/:id/respond-reschedule`: Accept/reject reschedule.
- `PATCH /api/v1/expert-interviewers/bookings/:id/cancel`: Cancel session (requires reason).

### 12.4 Live Room & WebRTC
- `GET /api/v1/live/ice-servers`: Retrieve ephemeral RFC 5766 HMAC credentials.
- `GET /api/v1/live/session/:roomId`: Retrieve session metadata and verify participant authorization.
- `POST /api/v1/live/session/:roomId/notes`: Autosave interviewer private notes.
- `POST /api/v1/live/session/:roomId/complete`: Signal session completion and close room.

### 12.5 Scorecards & Reviews
- `POST /api/v1/expert-interviewers/evaluations`: Submit post-interview human scorecard.
- `GET /api/v1/expert-interviewers/evaluations/booking/:bookingId`: Retrieve evaluation for booking.
- `POST /api/v1/expert-interviewers/reviews`: Candidate submits rating (1–5 stars) & review for interviewer.

### 12.6 Reviewer Audit Panel (Admin Only)
- `GET /api/v1/admin/review-queue`: List interviews requiring human review.
- `POST /api/v1/admin/review-queue/:interviewId/resolve`: Submit audit decision (`CONFIRM_ADVERSARIAL`, `OVERRIDE_SCORE`, `DISMISS_FLAG`).

### 12.7 Recruiter Assessments
- `POST /api/v1/recruiter/assessments`: Create new role assessment specification.
- `GET /api/v1/recruiter/assessments`: List company assessments.
- `POST /api/v1/recruiter/assessments/:id/assign`: Assign candidate and optional marketplace interviewer.

---

## 13. Frontend Route and Component Structure

### 13.1 SaaS Navigation Integration (Collapsible Sidebar)
In compliance with Task 10, navigation integrates directly into the existing collapsible left sidebar. No new horizontal navbars or flashy design elements will be introduced.

```
┌──────────────────────────────────────┐
│  MaVi AI Interview Sidebar           │
├──────────────────────────────────────┤
│  [Main Navigation]                   │
│  • Dashboard                         │
│  • Practice Interviews (AI)          │
│  • Expert Mock Interviews (Market)   │ ◄── Candidate Route
│  • My Bookings                       │ ◄── Candidate Route
│  • Performance Reports               │
│                                      │
│  [Interviewer Workspace]             │ (Rendered if VERIFIED_INTERVIEWER)
│  • Interviewer Console               │ ◄── /interviewer/dashboard
│  • Availability Settings             │ ◄── /interviewer/availability
│  • Session History                   │
│                                      │
│  [Recruiter Hub]                     │ (Rendered if RECRUITER)
│  • Candidate Pipeline                │
│  • Role Assessments                  │ ◄── /recruiter/assessments
│  • Interview Schedules               │
│                                      │
│  [Admin Control Center]              │ (Rendered if ADMIN)
│  • User Management                   │
│  • Interviewer Verifications         │ ◄── /admin/expert-interviewers
│  • Evaluation Review Queue           │ ◄── /admin/review-queue
│  • Platform Audit Logs               │
└──────────────────────────────────────┘
```

### 13.2 Component Breakdown
- `frontend/src/pages/CandidateInterviewersPage.jsx`: Filterable marketplace grid with date slot selector modal.
- `frontend/src/pages/InterviewerDashboardPage.jsx`: Multi-tab workspace (Overview, Schedule, Bookings, Completed, Feedback).
- `frontend/src/pages/LiveInterviewPage.jsx`: Clean video room layout with audio/video toggles, countdown timer, question picker, and note panel.
- `frontend/src/pages/AdminReviewQueuePage.jsx`: Reviewer audit dashboard for resolving flagged AI evaluations.
- `frontend/src/pages/RecruiterAssessmentsPage.jsx`: Recruiter assessment creator and candidate scorecard comparison table.

---

## 14. Security and Privacy Threat Assessment

We evaluate the Phase 6 ecosystem against the **STRIDE** threat model:

| Threat Category | Specific Attack Vector | Platform Countermeasure / Architectural Invariant |
| :--- | :--- | :--- |
| **Spoofing** | Attacker impersonates a verified interviewer or unauthorized peer in a video room. | • Supabase JWT validation on every API and Socket handshake.<br>• `verifyRoomAccess` strictly validates participant UUIDs against booking records.<br>• Ephemeral HMAC-SHA1 WebRTC credentials expire after 3600 seconds. |
| **Tampering** | Candidate modifies booking time directly or submits forged evaluation score. | • Server-side parameter validation via Joi / express-validator.<br>• Evaluations can only be submitted by the assigned interviewer.<br>• `is_locked = TRUE` prevents post-submission score alteration. |
| **Repudiation** | Interviewer denies cancelling a session or Admin denies approving an unqualified user. | • Every cancellation requires an audit reason stored in MySQL.<br>• `interviewer_verification_logs` and `evaluation_audit_logs` record admin ID and timestamp immutably. |
| **Information Disclosure** | Candidate inspects network traffic to see upcoming questions or private benchmarks. | • Upcoming questions and benchmarks are stripped server-side prior to API delivery.<br>• Peer-to-peer WebRTC media is encrypted with DTLS-SRTP.<br>• Cross-tenant recruiter lookups return 403 Forbidden. |
| **Denial of Service** | Malicious bot spams booking creation or availability calculations. | • Rate limiters: `invitationLimiter`, `candidateDiscoveryLimiter`.<br>• Row-level database locks with short query timeouts.<br>• Session TTL indices automatically release abandoned locks. |
| **Elevation of Privilege** | Candidate self-promotes to Interviewer or attempts to verify their own profile. | • Role derivation is strictly server-side from MySQL `user_roles`.<br>• Admin endpoints protected by `authorize('ADMIN')` and database permission checks. |
| **Privacy & Recording** | Unauthorized recording of candidate audio/video during interviews. | • Recording disabled by default.<br>• Audio/video streams run peer-to-peer and are never routed through recording media servers without explicit consent. |

---

## 15. Phase 6 Implementation Breakdown

To ensure safe, incremental delivery without regressions, Phase 6 is partitioned into eight focused workstreams:

```mermaid
flowchart TD
    W1["6.1: Capabilities & Profile Engine"] --> W2["6.2: Booking State Machine & Concurrency"]
    W2 --> W3["6.3: Live Room WebRTC & In-Room Console"]
    W3 --> W4["6.4: Human Scorecard & Dual Synthesis"]
    W4 --> W5["6.5: Human Reviewer Audit Panel"]
    W5 --> W6["6.6: Recruiter Assessment Integration"]
    W6 --> W7["6.7: Frontend Experience & UI Unification"]
    W7 --> W8["6.8: Regression Hardening & Staging Release"]
```

### Workstream Breakdown

1. **Phase 6.1 — Role & Capability Architecture, Interviewer Profile & Availability Engine:**
   - Implement `requireInterviewerCapability` middleware.
   - Refactor `expertInterviewer.service.js` for strict error handling and input sanitization.
   - Verified interviewer listing and timezone-aware dynamic slot calculation.

2. **Phase 6.2 — Mock Interview Booking Concurrency & State Machine Engine:**
   - Implement transactional row-level locking on booking requests to prevent race conditions.
   - Complete booking lifecycle: Accept, Reject, Reschedule, Cancel, Complete, No-Show.
   - Automated notification triggers for all booking state transitions.

3. **Phase 6.3 — Live Room WebRTC Signaling Hardening & In-Room Interviewer Console:**
   - Enhance `liveSignal.js` with structured question push, timer synchronization, and private notes.
   - In-room participant reconnection handling and 60-second grace recovery.
   - Enforce room termination upon session conclusion.

4. **Phase 6.4 — Human Scorecard Submission & Dual-Evaluation Report Synthesis:**
   - Implement human evaluation scorecard submission matching Phase 5's 5-criteria rubrics.
   - Extend MongoDB `Report` schema with `dualScorecard` view.
   - Prevent post-submission evaluation tampering (`is_locked = TRUE`).

5. **Phase 6.5 — Human Reviewer Audit Panel (Flagged Sessions & Dispute Resolution):**
   - Implement Admin Review Queue API (`/api/v1/admin/review-queue`).
   - Implement audit decision workflows (`CONFIRM_ADVERSARIAL`, `OVERRIDE_SCORE`, `DISMISS_FLAG`).
   - Persist all decisions to `evaluation_audit_logs`.

6. **Phase 6.6 — Recruiter Assessment & Candidate Pipeline Integration:**
   - Execute Migration 011 (`recruiter_assessments`).
   - Implement recruiter assessment creation and candidate assignment.
   - Enforce multi-tenant organization boundary checks.

7. **Phase 6.7 — Frontend Experience & Persona Dashboards:**
   - Update `CandidateInterviewersPage.jsx` with track filters and slot booking modal.
   - Update `InterviewerDashboardPage.jsx` with schedule manager and scorecard modal.
   - Build `AdminReviewQueuePage.jsx` and recruiter assessment creation views.
   - Integrate into left collapsible sidebar.

8. **Phase 6.8 — End-to-End Regression Hardening, Load Testing & Staging Release:**
   - Execute the 390-assertion regression suite from Phases 2–5.3.
   - Execute new Phase 6 automated test suite (target: $\ge 80$ assertions).
   - Verify zero data leakage, clean DB isolation, and successful frontend production build.

---

## 16. Test Strategy and Acceptance Criteria

Every workstream will be validated with dedicated automated test scripts:

| Workstream | Test Script | Target Assertions | Core Acceptance Criteria |
| :--- | :--- | :---: | :--- |
| **6.1: Capabilities** | `test_phase6_1_capabilities.js` | $\ge 25$ | Capability states enforced; unverified profiles hidden; timezone slot math validated. |
| **6.2: Booking** | `test_phase6_2_booking_concurrency.js`| $\ge 30$ | Concurrent double-booking rejected with 409 Conflict; state transitions validated. |
| **6.3: Live Room** | `test_phase6_3_live_room_security.js` | $\ge 20$ | Unauthorized access blocked (403); completed room blocked; disconnect grace works. |
| **6.4: Scorecard** | `test_phase6_4_human_scorecard.js` | $\ge 25$ | Rubric criteria match Phase 5; locking prevents edits; dual-scorecard synthesized. |
| **6.5: Audit Panel**| `test_phase6_5_reviewer_audit.js` | $\ge 20$ | Adversarial flag appears in queue; override logs audit trail; report updated. |
| **6.6: Recruiter** | `test_phase6_6_recruiter_pipeline.js` | $\ge 20$ | Cross-tenant lookups blocked; assessment assigned to marketplace interviewer. |
| **Baseline Regression**| Consolidated Suites (2.2, 3.2, 4.1.1, 5.0, 5.2, 5.3) | **390 / 390** | **100% pass rate maintained across all legacy test suites.** |

---

## 17. Migration and Rollback Strategy

### 17.1 Forward Migration Plan
1. **Migration 011:** Execute `backend/migrations/011_create_phase6_ecosystem_tables.sql` to create `recruiter_assessments` and `evaluation_audit_logs`.
2. **MongoDB Indexing:** Ensure compound index on `interviews`: `{ userId: 1, status: 1 }` and `reports`: `{ interviewId: 1 }`.
3. **Zero Downtime:** Schema additions use `IF NOT EXISTS` and nullable foreign keys; existing Phase 1–5.3 queries remain fully functional during deployment.

### 17.2 Rollback Plan
If an unrecoverable failure occurs during Phase 6 deployment:
1. Revert application code to baseline commit `8e7dd281088f3bb0a0213a25294230006bd1f67f`.
2. Execute rollback script:
   ```sql
   DROP TABLE IF EXISTS evaluation_audit_logs;
   DROP TABLE IF EXISTS recruiter_assessments;
   ```
3. MongoDB documents created under Phase 6 will be safely isolated via test user cleanup script `clean_test_db.js`.
4. Run consolidated regression suite to verify complete restoration to Phase 5.3 operational baseline.

---

## 18. Release Recommendation

The Phase 6.0 Architecture Audit and Implementation Roadmap establishes an airtight, non-destructive design for the Expert Interviewer and Mock Interview Ecosystem. 

All 17 required deliverables have been fully documented, grounded in actual repository code, with strict preservation of the 3 canonical global roles, zero duplication of existing services, and a concrete phased delivery roadmap.

**Recommended Next Step:** User approval to proceed with **Phase 6.1: Role & Capability Architecture, Interviewer Profile & Availability Engine**.
