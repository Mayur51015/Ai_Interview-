# MaVi AI Interview Platform — Master Implementation Plan (V2.0)

**Date**: November 4, 2026  
**Architect**: Senior Full-Stack Architect & Technical Lead  
**Strategy**: Incremental, non-destructive, phase-wise implementation with test verification at every gate.  

---

## 1. Master Phase Overview

```mermaid
flowchart LR
    P0["Phase 0: Audit & Architecture<br/>(COMPLETED)"] --> P1["Phase 1: MVP Documentation & Specs"]
    P1 --> P2["Phase 2: Three-Role RBAC & Recruiter Schema"]
    P2 --> P3["Phase 3: Clean SaaS UI/UX Overhaul"]
    P3 --> P4["Phase 4: AI Resume Intelligence & JD Matcher"]
    P4 --> P5["Phase 5: Dynamic AI HR Interview (STAR)"]
    P5 --> P6["Phase 6: MaVi Live Connect (Matching Engine)"]
    P6 --> P7["Phase 7: Real-Time WebRTC Video Rooms"]
    P7 --> P8["Phase 8: Evaluation, Reports & Analytics"]
    P8 --> P9["Phase 9: Admin Control Center"]
    P9 --> P10["Phase 10: Multi-Channel Notifications"]
    P10 --> P11["Phase 11: Security Hardening & Automated Tests"]
    P11 --> P12["Phase 12: Production Readiness & Release"]
```

---

## 2. Phase-by-Phase Execution Details

### Phase 1: MVP Documentation & Scope Finalization
- **Objective**: Freeze user journeys, MVP scope boundaries, and acceptance criteria for Freshers, Recruiters, and Admins.
- **Deliverables**:
  - `PRODUCT_REQUIREMENTS.md`
  - `MVP_SCOPE.md`
  - `USER_JOURNEYS.md`
  - `ACCEPTANCE_CRITERIA.md`
- **Dependencies**: Phase 0 Audit.
- **Verification**: User sign-off on PRD and acceptance criteria.

### Phase 2: Three-Role RBAC & Recruiter Onboarding
- **Objective**: Implement explicit role modeling for Freshers, Recruiters, and Admins using existing Supabase Auth and MySQL RBAC.
- **Key Tasks**:
  - Migration `003_add_recruiter_schema.sql`: `recruiter_profiles` (verification status, company, experience, LinkedIn), `recruiter_skills`.
  - Update `userSync.service.js` to support role-aware provisioning.
  - Implement Recruiter onboarding & verification request API.
  - Implement Admin role verification endpoints (`/api/v1/admin/recruiters/:id/verify`).
  - Update frontend `ProtectedRoute` with `rolesAllowed` prop.
- **Dependencies**: Phase 1.
- **Verification**: Candidate cannot access Recruiter or Admin routes; unverified recruiter cannot enter matching pool.

### Phase 3: Professional SaaS UI/UX Redesign
- **Objective**: Replace neon glassmorphism with enterprise SaaS design tokens (`#172554` primary, `#4F46E5` accent, `#F8FAFC` background).
- **Key Tasks**:
  - Update Tailwind design tokens and base styles.
  - Build reusable UI primitives: `Button`, `Badge`, `Card`, `Modal`, `Table`, `Tabs`, `Input`, `Select`.
  - Create three dedicated dashboards:
    - `FresherDashboard.jsx`: Preparation score, resume summary, recommended practice, upcoming sessions.
    - `RecruiterDashboard.jsx`: Online/Offline/Busy toggle, incoming requests, completed interviews, earnings/ratings.
    - `AdminDashboard.jsx`: Platform telemetry, pending recruiter verifications, active matches.
- **Dependencies**: Phase 2.
- **Verification**: Clean desktop/mobile responsiveness, zero glowing neon elements, proper role-aware navigation.

### Phase 4: AI/ML Resume Intelligence & JD Matching
- **Objective**: Upgrade resume analyzer into a comprehensive semantic evaluation engine.
- **Key Tasks**:
  - Structured PDF/DOCX section extraction (education, experience, projects, skills).
  - Gemini structured JSON output with `responseSchema` for resume quality metrics (readability, project depth, missing qualifications).
  - Semantic Job Description (JD) matching service comparing candidate resume with job requirements.
  - Resume-to-interview question generation linking directly to resume bullet points.
  - Resume Report UI with actionable recommendations.
- **Dependencies**: Phase 3.
- **Verification**: Real PDF/DOCX resumes parsed accurately; JD matching highlights matched and missing skills.

### Phase 5: Dynamic AI HR Interview Simulator (STAR Method)
- **Objective**: Replace static 6-question bank with dynamic, adaptive AI conversational interview simulator.
- **Key Tasks**:
  - Dynamic question generator based on role, difficulty, category (behavioral, situational, culture fit).
  - Context-aware follow-up question generation based on candidate's previous response.
  - STAR-method evaluation engine (Situation, Task, Action, Result) with structured scoring.
  - Non-invasive communication clarity feedback.
  - Session transcript persistence in MongoDB `hrsessions`.
- **Dependencies**: Phase 4.
- **Verification**: Questions adapt dynamically to previous answers; evaluation scores individual STAR components.

### Phase 6: MaVi Live Connect — On-Demand Recruiter Matching Engine
- **Objective**: Build the flagship on-demand recruiter matching marketplace.
- **Key Tasks**:
  - Migration `004_create_matching_tables.sql`: `recruiter_availability`, `interview_requests`, `interview_assignments`.
  - Recruiter availability state machine (`ONLINE`, `OFFLINE`, `BUSY`) with heartbeat.
  - Weighted ranking algorithm: Skill compatibility (40%), Availability (25%), Workload (15%), Reliability (10%), Time-zone (10%).
  - Concurrency-safe atomic assignment using MySQL row-level locking (`SELECT ... FOR UPDATE` or conditional status updates).
  - Configurable dispatch timeout (e.g. 60 seconds per recruiter offer) with queue fallback.
- **Dependencies**: Phase 2, Phase 3.
- **Verification**: Concurrency tests prove no two recruiters can accept the same request; expired offers roll over automatically.

### Phase 7: Real-Time WebRTC Video Interview Rooms
- **Objective**: Connect freshers and recruiters in authorized, high-reliability video rooms.
- **Key Tasks**:
  - Authenticated room authorization: Backend verifies user is assigned participant before socket connects to room.
  - WebRTC mesh connection with STUN and production TURN configuration.
  - In-room controls: Mute audio, toggle camera, screen sharing, interview timer, connection status indicator.
  - Graceful termination and session lifecycle tracking in database.
- **Dependencies**: Phase 6.
- **Verification**: Two browser tabs/devices connect audio/video cleanly; unauthorized third party is rejected.

### Phase 8: Interview Evaluation, Reports & Analytics
- **Objective**: Structured dual-feedback and performance tracking system.
- **Key Tasks**:
  - Recruiter feedback form: Technical knowledge, communication, problem solving, strengths, areas of improvement.
  - Fresher feedback form: Recruiter rating (1-5 stars), interview experience, reporting inappropriate conduct.
  - Performance analytics aggregation in MySQL and MongoDB.
- **Dependencies**: Phase 7.
- **Verification**: Scores update candidate performance trends; recruiter ratings update recruiter profile.

### Phase 9: Admin Control Center
- **Objective**: Complete administrative oversight over users, recruiters, matches, and platform health.
- **Key Tasks**:
  - Recruiter verification queue (view credentials, approve, reject).
  - User management (search, filter, view status, suspend, reinstate).
  - Active matching and live interview monitor.
  - System health, AI token consumption, and audit logs view.
- **Dependencies**: Phase 8.
- **Verification**: Admin can approve/reject recruiters and suspend abusive accounts with immediate session revocation.

### Phase 10: Multi-Channel Notifications
- **Objective**: Real-time notifications for dispatch, matching, and room readiness.
- **Key Tasks**:
  - Real-time Socket.io push events: `interview:offered`, `interview:accepted`, `interview:room_ready`.
  - In-app notification bell and notification center.
  - Configurable user notification preferences.
- **Dependencies**: Phase 6, Phase 9.
- **Verification**: Recruiter receives instant alert when matched; fresher is alerted the moment recruiter accepts.

### Phase 11: Security Hardening & Automated Testing Suite
- **Objective**: Comprehensive test automation, security verification, and edge-case handling.
- **Key Tasks**:
  - Formal backend test suite (`npm test`) covering matching concurrency, RBAC gates, resume parsing, and STAR rubric.
  - Prompt injection protection on AI endpoints.
  - Rate limiting hardening on matching and AI requests.
- **Dependencies**: All prior phases.
- **Verification**: 100% of unit, integration, and E2E tests pass.

### Phase 12: Production Deployment & Private Beta Release
- **Objective**: Deliver a deployable, monitored SaaS release.
- **Key Tasks**:
  - Docker Compose configuration for local dev and staging.
  - Environment variable production validation.
  - Health check and monitoring setup.
  - Private beta release readiness checklist.
- **Dependencies**: Phase 11.
- **Verification**: One-command launch, verified production health checks.

---

## 3. Database Migration Strategy

All schema changes adhere strictly to non-destructive standards:
1. Every migration is versioned as `backend/migrations/XXX_name.sql` and recorded in `schema_migrations`.
2. Existing tables (`users`, `user_profiles`, `user_files`, etc.) and existing MongoDB documents (`interviews`, `hrsessions`, etc.) are never dropped or destructively modified.
3. Foreign key constraints always target the canonical Supabase UUID (`users.id`).

