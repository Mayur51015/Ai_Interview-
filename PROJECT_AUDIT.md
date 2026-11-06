# MaVi AI Interview Platform — Project Audit (Phase 0)

**Date**: November 4, 2026  
**Auditor**: Senior Full-Stack Architect & Technical Lead  
**Scope**: Complete repository audit (Frontend, Backend, Hybrid Database, AI/ML, Real-time Communication, Security, Testing, Deployment)  
**Status**: Completed  

---

## 1. Executive Summary

The **MaVi AI Interview Platform** is an AI-powered interview preparation and career intelligence SaaS application. The codebase has recently undergone a hybrid database upgrade bridging:
- **MySQL (`mavi_interview_db`)**: Relational user identity, RBAC, preferences, subscriptions, files, and audit logs.
- **Supabase**: Primary Identity Provider (GoTrue Auth) and Cloud Object Storage (`avatars`, `resumes`, `interview-recordings`, `community-media`).
- **MongoDB (`mavi-interview`)**: Document store for interview sessions, AI evaluations, HR simulator transcripts, code submissions, and performance metrics.

The core infrastructure is established and functioning with verified database health (MySQL: 5ms, MongoDB: 6ms, Supabase: ~2s) and end-to-end authentication/storage tests passing. However, the platform currently lacks:
1. **Three-Role RBAC Model**: User roles exist in MySQL, but business logic is candidate-centric; no Recruiter verification workflow, profile schema, or Admin user management interface exists.
2. **Professional SaaS Design System**: The UI currently relies on heavy gradients, glassmorphism (`glass-card`), glowing elements, and dark-heavy styling rather than the clean, restrained SaaS design required by V2.0 (`#172554` primary, `#4F46E5` accent, `#F8FAFC` background).
3. **AI/ML Resume Intelligence**: Current resume parsing uses static regex skill matching and basic text extraction; job description matching and structured resume scoring are not implemented.
4. **AI HR Interview Simulator**: Currently relies on a static bank of 6 fixed questions rather than dynamic, context-aware question generation and STAR evaluation.
5. **MaVi Live Connect (On-demand Recruiter Matching)**: The live interview system was implemented as an AI room, not an on-demand human recruiter matching marketplace with atomic assignment and concurrency safety.
6. **WebRTC Video Rooms**: Basic signaling exists, but lacks room access authorization, TURN configuration, participant validation, and in-room candidate/recruiter controls.
7. **Admin Control Center**: No administrative dashboard exists for recruiter approval, user suspension, or system telemetry.

---

## 2. Directory & Structure Audit

### 2.1 Backend (`/backend`)
- **Config** (`/backend/config`):
  - `cors.js`: Origin-restricted CORS with credentials support.
  - `db.js`: MongoDB Mongoose connection lifecycle with auto-reconnect.
  - `env.js`: Centralized environment variable validation with safe defaults.
- **Controllers** (`/backend/controllers`):
  - `auth.controller.js`: User profile sync, `/auth/me`, legacy token issuance.
  - `ai.controller.js`: Interview question generation, answer evaluation, chatbot engine.
  - `code.controller.js`: Code execution runner (isolated Node VM) and submission tracking.
  - `community.controller.js`: Discussion posts, comments, voting, topic filtering.
  - `file.controller.js`: File uploads across buckets, 15-minute signed URL retrieval, file deletion.
  - `hr.controller.js`: HR interview session lifecycle and speech/text answer evaluation.
  - `interview.controller.js`: Mock interview creation, question sets, evaluation persistence.
  - `live.controller.js`: Live practice room setup, question indexing, transcript recording.
  - `profile.controller.js`: User profile updates, career goals, preferences.
  - `progress.controller.js`: Analytics overview, category scores, performance trends.
  - `resume.controller.js`: Resume upload, skill parsing, gap analysis vs performance.
- **Middleware** (`/backend/middleware`):
  - `auth.js`: Universal Supabase JWT verification + MySQL RBAC + MongoDB `_id` aliasing. Exposes `authenticate`, `authorize`, `requirePermission`.
  - `errorHandler.js`: Centralized API error formatter with environment-aware stack traces.
  - `rateLimiter.js`: Express rate limiting for auth, upload, and general API endpoints.
  - `validate.js`: Express-validator result parser.
- **Migrations** (`/backend/migrations`):
  - `001_create_schema.sql`: 12 MySQL tables with foreign keys and indexes.
  - `002_seed_rbac.sql`: 6 roles and 12 permissions seeded with 51 mappings.
  - `migrate.js`: Migration runner with `schema_migrations` tracking.
- **Models** (`/backend/models` — MongoDB):
  - `User.js`, `Profile.js`, `Interview.js`, `Response.js`, `HRSession.js`, `LiveInterviewSession.js`, `PerformanceMetrics.js`, `CodeSubmission.js`, `Post.js`, `Comment.js`, `Report.js`, `CareerRoadmap.js`, `RevisionItem.js`.
- **Services** (`/backend/services`):
  - `mysql.service.js`: MySQL pool, transactions, queries, health checks.
  - `mongodb.service.js`: Mongoose pool lifecycle and ping check.
  - `supabase.service.js`: Supabase Admin client, storage buckets, signed URLs, delete.
  - `userSync.service.js`: Unified user bridge between Supabase UUID, MySQL profile/roles, and MongoDB `User`.
  - `storage.service.js`: Enforces bucket constraints, MIME validation, signed URLs, and file ownership.
  - `ai.service.js`, `hr.service.js`, `interview.service.js`, `live.service.js`, `resume.service.js`, `codeExecution.service.js`, `community.service.js`, `profile.service.js`, `progress.service.js`.
- **AI Core** (`/backend/src/ai`):
  - `geminiClient.js`: Google Generative AI client wrapper with retries.
  - `questionGenerator.js`, `answerEvaluator.js`, `resumeAnalyzer.js`, `roadmapGenerator.js`, `chatbotEngine.js`.
- **Sockets** (`/backend/sockets`):
  - `liveSignal.js`: WebRTC signaling socket (`join-room`, `signal-offer`, `signal-answer`, `signal-candidate`, `leave-room`).

### 2.2 Frontend (`/frontend`)
- **Routing** (`/frontend/src/App.jsx`):
  - React Router DOM v7 setup with `Navbar`, `ProtectedRoute`, and route components.
- **Contexts** (`/frontend/src/context`):
  - `AuthContext.jsx`: Integrated with `@supabase/supabase-js`, syncs with `/api/v1/auth/me`.
  - `ThemeContext.jsx`: Dark/light mode theme provider.
- **API Clients** (`/frontend/src/api`):
  - `axios.js`: Axios instance with automatic Supabase JWT Bearer token attachment and 401 refresh interceptor.
  - `index.js`, `liveApi.js`: Modular endpoint mappings.
- **Pages** (`/frontend/src/pages`):
  - `LandingPage.jsx`, `LoginPage.jsx`, `RegisterPage.jsx`, `ForgotPasswordPage.jsx`, `ResetPasswordPage.jsx`, `EmailVerificationPage.jsx`.
  - `DashboardPage.jsx`, `InterviewPage.jsx`, `LiveInterviewPage.jsx`, `CodingPlaygroundPage.jsx`, `HrSimulatorPage.jsx`, `CommunityPage.jsx`, `ProfilePage.jsx`, `ResumePage.jsx`, `NotFoundPage.jsx`.

---

## 3. Technology Stack & Integration Audit

| Layer | Component | Status | Verified / Notes |
|---|---|---|---|
| **Identity Provider** | Supabase Auth (GoTrue) | Verified | Email/Password, OAuth (Google), Password Recovery, Email Verification, Session Refresh. |
| **Relational Database** | MySQL 8.0+ | Verified | 12 tables, RBAC seeds, connection pool (`mysql2/promise`), transactions. |
| **Document Database** | MongoDB 7.0+ | Verified | Historical data preserved, bridged via `req.user._id` (ObjectId). |
| **Object Storage** | Supabase Cloud Storage | Verified | `avatars` (public), `resumes` (private), `interview-recordings` (private), `community-media` (public). |
| **Backend Runtime** | Node.js 22 + Express 4.21 | Verified | Clean modular routes, parameterized queries, rate limiting. |
| **Real-time Engine** | Socket.io 4.8 | Partially Implemented | Token-authenticated signaling works; lacks matchmaking queue and notifications. |
| **Video Engine** | WebRTC (Mesh P2P) | Partially Implemented | P2P offer/answer works locally; lacks TURN server config and room auth. |
| **AI Evaluation** | Google Gemini 1.5 Flash/Pro | Partially Implemented | Text prompts functional; lacks structured JSON schema output and JD matching. |
| **Frontend Framework** | React 19 + Vite 8 | Verified | Fast builds (4.2s), 0 lint errors, React Router 7. |
| **Styling** | Tailwind CSS 3.4 | Requires Overhaul | Heavy neon gradients and glassmorphism need replacement with clean SaaS tokens. |

---

## 4. Security & Compliance Audit

1. **Authentication Verification**:
   - Access tokens are strictly verified server-side on every request using Supabase Auth client.
   - Frontend user roles and permissions submitted in request bodies are ignored.
2. **Access Control (RBAC)**:
   - Middleware `requirePermission` works and was verified in end-to-end tests (rejects missing permissions with 403 Forbidden).
   - Route-level permissions are applied on `interviews`, `profiles`, `progress`, `community`, and `resume`.
   - **Gaps**: No recruiter-specific or admin-specific route gates exist yet.
3. **Cross-User Data Isolation**:
   - Private storage access (`/api/v1/files/:fileId/access`) checks `fileRecord.user_id === userContext.id` and blocks unauthorized cross-user access (HTTP 403).
   - MongoDB queries filter by `req.user._id`.
4. **Input Sanitization & Injection Prevention**:
   - MySQL queries use parameterized placeholders (`?`).
   - MongoDB queries avoid raw `$where` injections.
   - File uploads validate file size and MIME types against server-controlled bucket limits.
5. **Credential Security**:
   - Supabase Service Role Key is strictly restricted to server-side `backend/.env`.
   - No sensitive passwords, access tokens, or refresh tokens are logged in Winston logger outputs.

---

## 5. Automated Testing Baseline

- **Hybrid Database E2E Suite** (`scratch/test_e2e_hybrid.js`):
  - 32 tests covering health checks, auth provisioning, RBAC enforcement, public/private storage, signed URLs, cross-user isolation, resume upload, and MongoDB continuity.
  - Result: **32 of 32 passed (100% pass rate)**.
- **Frontend Quality**:
  - `npm run lint:frontend`: **0 errors**.
  - `npm run build:frontend`: **0 build errors** (dist generated in 4.20s).
- **Backend Test Suite**:
  - Currently no formal `npm test` script exists in `backend/package.json`. A dedicated Jest/Mocha or Node test runner directory (`backend/tests`) must be formalized.

---

## 6. Audit Conclusion

The foundational backend architecture, hybrid database bridge, Supabase authentication, and cloud storage are solid, production-grade, and non-destructive. The platform is ready for systematic progression into **Phase 1 (Product Requirements & Scope Finalization)**, followed by the **Three-Role RBAC**, **SaaS UI/UX Redesign**, **Resume Intelligence**, **AI HR Interview**, and **MaVi Live Connect** flagship workflow.

