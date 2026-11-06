# Changelog — MaVi AI Interview Platform

All notable changes to this project will be documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [2.13.0-ui-redesign] - 2026-11-04

### Added
- **Complete Enterprise UI/UX Redesign (Zeal ERP Learner Portal Reference)**:
  - **Enterprise Design Tokens & Typography (`frontend/tailwind.config.js`, `frontend/src/index.css`)**:
    - Primary navy: `#1E3A5F`, Secondary blue: `#2563EB`, Surface: `#F5F7FA`, Text: `#172033`, Border: `#E2E8F0`.
    - Semantic alerts: Success `#16A34A`, Warning `#D97706`, Danger `#DC2626`.
    - Light theme default with persistent dark mode toggle and zero-flash initialization.
  - **Common Enterprise Application Shell (`frontend/src/components/layout/`)**:
    - `ApplicationLayout.jsx`: Responsive layout shell managing sidebar collapse, drawer states, and sticky navigation.
    - `Sidebar.jsx`: Collapsible navigation (~250px expanded, ~72px collapsed) with role-tailored links (Fresher, Recruiter, Admin), tooltips, and bottom user profile card with sign-out.
    - `TopNavigation.jsx`: 64px header with sidebar toggles, breadcrumb trail, role pill, notification bell, theme switch, and user dropdown.
    - `Breadcrumbs.jsx`: Hierarchical path navigation with route label mapping.
    - `PageHeader.jsx`: Standardized title, description, badge, and action button bar.
  - **Enterprise Reusable Component Library (`frontend/src/components/ui/`)**:
    - `StatCard.jsx`: Information-dense metric card with title, large numerical value, icon container, trend indicator, and badge.
    - `DataTable.jsx`: Enterprise table supporting search, sorting, role/status filters, pagination controls, loading skeleton, and empty states.
    - `StatusBadge.jsx`: Semantic status indicator with color-coded dot mapping 15+ lifecycle states.
    - `ProgressBar.jsx`: Clean linear progress bar with value formatting and status colors.
    - `LoadingSkeleton.jsx`: Shimmer placeholder skeletons for tables, stat cards, and content blocks.
    - `EmptyState.jsx`: Accessible empty state banner with icon, description, and action button.
  - **Role-Specific Dashboards**:
    - `FresherDashboard.jsx`: Learner greeting, profile progress indicator, 4 StatCards, performance trajectory area chart, skill competencies progress bars, recent interviews data table.
    - `RecruiterDashboard.jsx`: Availability state machine toolbar (`ONLINE`, `BUSY`, `OFFLINE`), live match incoming offer banner with 60s countdown, verified domain tags, interviewer telemetry.
    - `AdminDashboard.jsx`: Super Admin platform control center, 4 telemetry StatCards, tabbed views for recruiter verification queue (approve/reject), user management with instant socket severance, and system architecture status.
  - **Clean Build & Verification**:
    - ESLint: 0 errors across entire frontend.
    - Vite: Clean production build in 4.32s (`npm run build:frontend`).
    - Role-based RBAC test suite: 24/24 assertions passed.

---

## [2.12.0-rbac] - 2026-11-04

### Added
- **Production-Oriented Role-Based Access Control (RBAC), Signup & Routing**:
  - **Dual Public Signup Experiences (`RegisterPage.jsx`)**:
    - "I'm a Fresher" path: Captures college, graduation year, and domain skills. Auto-provisions `Candidate` and `Fresher` roles in MySQL, populates academic metadata into `user_profiles`, and directly routes to `/fresher/dashboard`.
    - "I'm a Recruiter" path: Captures corporate email, company name, job title, years of experience, recruitment domain expertise, and LinkedIn URL. Auto-provisions `Recruiter` and `Interviewer` roles in MySQL, records profile in `recruiter_profiles` with `verification_status = 'pending'`, captures domain expertise in `recruiter_skills`, initializes `recruiter_availability` to `OFFLINE`, and directs to `/recruiter/pending`.
    - Public Admin signup strictly barred and sanitized server-side (`userSync.service.js`).
  - **Unified Server-Determined Login (`LoginPage.jsx`)**:
    - Centralized authentication form against Supabase Auth.
    - Post-login token validation against backend `/api/v1/auth/me` resolves canonical server-side role (`ADMIN`, `RECRUITER`, `FRESHER`) and account status.
    - Automatic server-driven destination dispatch:
      - `FRESHER` -> `/fresher/dashboard`
      - `RECRUITER` -> `/recruiter/dashboard` (or `/recruiter/pending` if verification is pending)
      - `ADMIN` -> `/admin/dashboard`
  - **Defensive Frontend Security & Route Protections**:
    - `ProtectedRoute.jsx`: Enforces authentication, redirects suspended accounts to `/suspended`, redirects unverified recruiters to `/recruiter/pending`, and redirects unauthorized roles to `/unauthorized`.
    - Dedicated screens: `RecruiterPendingPage.jsx` (Application Under Review status), `UnauthorizedPage.jsx` (403 Access Denied), `SuspendedPage.jsx` (Account Disabled notice), and smart router `DashboardPage.jsx`.
    - Role-aware navigation: `Navbar.jsx` with direct role-specific dashboard routing.
  - **Backend Authorization Middleware & Verification Gate**:
    - `backend/middleware/auth.js`: Added `requireVerifiedRecruiter` preventing unverified recruiters from going `ONLINE` or accepting Live Connect requests (HTTP 403 Forbidden).
    - Added `authenticateUser` and `requireRole` middleware exports.
    - `backend/controllers/admin.controller.js`: Flexible recruiter verification accepting `{ decision }` or `{ status }` payloads.
    - Foreign key safe user re-mapping in `userSync.service.js` with cascading integrity checks.
  - **Automated Verification**:
    - Authored comprehensive role-based test suite `scratch/test_role_based_signup_auth.js`: 24/24 assertions passed (100%).
    - Master Regression Suite: 10/10 suites passed (100%).
    - Frontend ESLint: 0 errors; Vite Production Build: 100% clean.

---

## [2.11.0-phase12] - 2026-11-04

### Added
- **Production Containerization & Docker Orchestration (`docker-compose.yml`, `backend/Dockerfile`, `frontend/Dockerfile`)**:
  - `backend/Dockerfile`: Hardened Node.js 20 Alpine container utilizing `dumb-init` for proper signal handling, non-root security execution under user `node`, and native container health checks probing `/api/v1/health`.
  - `frontend/Dockerfile`: Multi-stage production container compiling React 19 SPA via Vite and serving lightweight static assets through Nginx 1.27 Alpine.
  - `frontend/nginx.conf`: Enterprise Nginx reverse proxy configuration featuring SPA route fallbacks (`try_files $uri $uri/ /index.html`), gzip compression across text/css/js/svg, security headers (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`), 1-year immutable caching for static assets, and low-latency reverse proxying for REST `/api/v1/` and WebSocket `/socket.io/`.
  - `docker-compose.yml`: Multi-container production stack orchestrating MySQL 8.0, MongoDB 7.0, Backend Express API server, and Frontend Nginx server with isolated bridge networking and persistent storage volumes.
  - Unified root `.env.example`: Exhaustive configuration template documenting all required environment variables across MySQL, MongoDB, Supabase Auth & Storage, Google Gemini, and WebRTC TURN relays.
- **Production Environment Diagnostic CLI (`backend/scripts/verify_production_env.js`, `npm run verify:env`)**:
  - Automated diagnostic tool probing live MySQL connectivity and confirming presence of all 10 critical relational tables.
  - Validates MongoDB connection and checks active collections.
  - Tests Supabase Admin Auth client authentication and confirms project reachability.
  - Validates Google Gemini AI API key structure and JWT secret configuration.
  - Emits color-coded diagnostics with specific remediation guidance; integrated into root `package.json` (`npm run verify:env`).
- **Comprehensive Production Deployment & Operations Guide (`DEPLOYMENT.md`)**:
  - Detailed system topology diagram illustrating hybrid multi-model database routing.
  - Minimal and recommended hardware sizing guidelines for Private Beta and production scale.
  - Step-by-step instructions for Docker Compose and bare-metal / VPS deployments (PM2 cluster mode, systemd, Nginx, Let's Encrypt SSL/TLS 1.3).
  - Storage bucket security specifications for private signed URLs (`resumes`, `interview-recordings`) and public assets (`avatars`, `community-media`).
  - Automated database backup cron configurations for `mysqldump` and `mongodump`.
  - Zero-downtime application update strategies and an incident response runbook.
- **Final MVP Release Gate Certification (`ACCEPTANCE_CRITERIA.md`)**:
  - Verified and marked off all 18 of 18 criteria on the Final MVP Release Gate Checklist.
  - Confirmed 0 lint errors and clean 3.73s production Vite build.
  - Confirmed 100% pass rate across all 10 regression test suites (335 automated test assertions).

---

## [2.10.0-phase11] - 2026-11-04

### Added
- **LLM Prompt Injection Defense System (`backend/src/ai/promptSanitizer.js`, `AC-SEC-1`, `AC-SEC-2`)**:
  - Regular expression heuristic engine detecting prompt injection attack vectors:
    - `system_instruction_override`: blocks overrides ("ignore previous instructions", "disregard all previous directions").
    - `jailbreak_persona`: blocks attempts to emulate unrestricted modes ("DAN", "Developer Mode", "AIM persona").
    - `prompt_leakage_attempt`: blocks attempts to extract hidden system prompts ("print your system instructions", "output your initial directives").
    - `boundary_evasion_tag`: detects and strips rogue boundary closing tags (e.g. `</candidate_response>`, `</resume_document>`).
  - Strict and non-strict sanitization modes: `sanitizeUntrustedText(text, options)` and Express middleware `promptInjectionGuard(fieldNames, options)`.
  - Boundary encapsulation utility `wrapInSafeBoundary(tag, text)`: safely wraps user data in XML delimiters while neutralizing embedded closing tags by entity-encoding them (`&lt;/...&gt;`).
  - Integrated boundary safety across all AI services:
    - `backend/src/ai/hrCoach.js`: candidate responses wrapped in `<candidate_response>`.
    - `backend/src/ai/resumeAnalyzer.js`: resume text and job descriptions wrapped in `<resume_document>` and `<job_description>`.
    - `backend/src/ai/prompts/interview/answerPrompt.js`: evaluation answer text wrapped safely.
- **Input Sanitization & Data Cleaning Primitives (`AC-SEC-2`)**:
  - Strips dangerous null bytes (`\0`) and non-printable ASCII control characters (`\x00-\x08`, `\x0B-\x0C`, `\x0E-\x1F`, `\x7F`).
  - Preserves legitimate multi-line text (newlines `\n`, carriage returns `\r`, tabs `\t`).
  - Enforces safe upper bounds with automatic truncation (`maxLength = 50000`).
- **HTTP Security Hardening & Rate Limiter Enhancements (`backend/middleware/rateLimiter.js`, `backend/server.js`, `AC-SEC-3`)**:
  - Activated Express proxy trust (`app.set('trust proxy', 1)`) for accurate client IP resolution behind load balancers and CDNs.
  - Excluded CORS preflight `OPTIONS` requests and `/health` pings from rate limiting windows.
  - Maintained brute-force throttle on authentication (`authLimiter`: 10 req/15m) while allowing smooth client telemetry.
- **Supabase Token Verification In-Memory Cache (`backend/services/supabase.service.js`)**:
  - High-performance LRU-style token cache (120-second TTL) preventing redundant WAN round-trips to Supabase identity servers during rapid API interactions.
  - Reduced authenticated request latency from ~800ms down to ~5ms while retaining real-time MySQL account status checks.
- **Master Regression Test Runner (`scratch/run_master_regression_suite.js`, `AC-SEC-4`)**:
  - Automated test orchestrator executing all 10 module test suites sequentially:
    - Phase 2 (Three-Role RBAC): 27/27 tests passed.
    - Phase 3 (UI/UX Dashboards): 20/20 tests passed.
    - Phase 4 (AI Resume Intelligence): 27/27 tests passed.
    - Phase 5 (AI HR Interview Simulator): 50/50 tests passed.
    - Phase 6 (Live Connect Matching): 34/34 tests passed.
    - Phase 7 (WebRTC Video Rooms): 41/41 tests passed.
    - Phase 8 (Evaluations & Reports): 34/34 tests passed.
    - Phase 9 (Admin Control Center): 42/42 tests passed.
    - Phase 10 (Multi-Channel Notifications): 33/33 tests passed.
    - Phase 11 (Security Hardening): 27/27 tests passed.
  - Overall result: 10/10 test suites passed (100% pass rate, 335 total test assertions).

---

## [2.9.0-phase10] - 2026-11-04

### Added
- **Relational In-App Notifications Database Schema (`AC-NOTIF-1`)**:
  - Migration `006_create_notifications_table.sql`: creates `notifications` table in MySQL mapping `id`, `user_id`, `type`, `title`, `message`, `link`, `metadata` (JSON), `is_read`, `read_at`, and `created_at`.
  - Cascading deletion constraint referencing `users(id)` and composite index `(user_id, is_read, created_at)` for high-performance badge lookups.
- **Notification Service & REST API Endpoints (`backend/services/notification.service.js`, `backend/routes/notification.routes.js`)**:
  - `GET /api/v1/notifications`: Paginated list of user notifications with dynamic unread badge count.
  - `PATCH /api/v1/notifications/:id/read`: Marks individual notification as read, recording `read_at` timestamp.
  - `PATCH /api/v1/notifications/read-all`: Batch marks all unread notifications for a user as read.
  - `DELETE /api/v1/notifications/:id`: Safely deletes user notification with multi-tenant isolation.
- **Real-Time Push Gateway & Socket.IO User Channels (`AC-NOTIF-2`)**:
  - Automatic user-room subscription on connection: `socket.join('user:' + socket.user.id)` in `liveSignal.js`.
  - Utility function `sendUserPush(userId, event, payload)` dispatching real-time notifications across all open devices/tabs for that user.
  - Real-time events: `notification:new`, `notification:read`, `notification:all_read`, `interview:offered`, `interview:accepted`, `recruiter:verified`, `recruiter:rejected`, `evaluation:ready`.
- **System Event Automation Triggers (`AC-NOTIF-4`)**:
  - Verification decisions (`admin.service.js`): dispatches `recruiter_verified` or `recruiter_rejected` notification upon admin review.
  - Matching offers (`matching.service.js`): dispatches `interview_offer` with target role and 60s countdown to top-ranked recruiter.
  - Acceptance (`matching.service.js`): dispatches `interview_accepted` notification with room link to candidate upon recruiter acceptance.
  - Evaluations (`evaluation.service.js`): dispatches `evaluation_ready` notification to candidate when recruiter rubric is submitted, and candidate review notification to recruiter.
- **Frontend Notification Center & Bell UI (`frontend/src/components/common/NotificationBell.jsx`, `AC-NOTIF-3`)**:
  - Responsive bell icon with pulse animation and dynamic unread counter badge.
  - Interactive popover tray with filter tabs ("All", "Unread"), relative time formatting, type-specific icons, mark-as-read on click, delete action, and "Mark all read" header button.
  - Real-time client Socket.io subscription listening for push events and rendering interactive toast alerts with direct link navigation.
  - Integrated into desktop and mobile views of `Navbar.jsx`.
- **Automated Verification Suite (`scratch/test_phase10_notifications.js`)**:
  - 33/33 automated test assertions passed (100% pass rate).
  - Clean ESLint check: 0 errors.
  - Clean Vite production build: built in 4.97s, 0 errors.

---

## [2.8.0-phase9] - 2026-11-04

### Added
- **Recruiter Application Verification Queue (`AC-ADM-1` & `AC-ADM-2`)**:
  - Administrative review endpoint `GET /api/v1/admin/recruiters` with status filtering (`pending`, `verified`, `rejected`, `suspended`) and pagination.
  - Review action endpoint `PATCH /api/v1/admin/recruiters/:userId/verify`:
    - Approves recruiter application, updating `verification_status = 'verified'`, setting `verified_by = admin_id` and `verified_at = CURRENT_TIMESTAMP`.
    - Unlocks the recruiter's ability to transition their availability to `ONLINE`.
    - Rejection enforcement: strictly requires a rejection reason; transitions status to `rejected`, records reason, forces availability to `OFFLINE`, and prevents future `ONLINE` transitions (`HTTP 403`).
    - Immutable audit trail record in `audit_logs` tracking `oldStatus`, `newStatus`, and reviewing administrator.
- **User Governance, Search & Filtering (`AC-ADM-3`)**:
  - Paginated user list `GET /api/v1/admin/users` supporting keyword substring search (email, first name, last name), role filtering (`Fresher`, `Recruiter`, `Admin`), and status filtering (`active`, `suspended`).
  - Strict authorization check preventing non-admin roles from accessing admin routes (`HTTP 403 Forbidden`).
- **Immediate Account Suspension & Socket Severance Engine (`AC-ADM-4`)**:
  - Account status management endpoint `PATCH /api/v1/admin/users/:userId/status` (`active` or `suspended`).
  - Prevents administrator self-suspension (HTTP 400) and protects Super Admin accounts from alteration (HTTP 403).
  - Socket.IO live severance function `disconnectUserSockets(userId)`: notifies active sockets with an `account-suspended` alert event and immediately disconnects them.
  - Handshake security gate in `io.use`: rejects new socket connection attempts with suspended account tokens.
  - Express authentication middleware enforcement in `backend/middleware/auth.js`: checks `userContext.status === 'suspended'` and rejects all incoming API requests with `HTTP 403 Forbidden`.
  - Reinstatement workflow: transitioning status back to `active` immediately restores full API and socket access.
- **Platform Telemetry KPIs (`backend/services/admin.service.js`)**:
  - Telemetry endpoint `GET /api/v1/admin/stats` returning aggregated metrics: total users, total recruiters, verified/pending/online counts, live interview stats (total, completed, in-progress), and storage usage.
- **Admin Control Center UI Redesign (`frontend/src/components/dashboard/AdminDashboard.jsx`)**:
  - Complete control center view with KPI stat cards, pending recruiter verification queue with Approve/Reject modal workflows, and user search & filtering table with instant Suspend/Reinstate action controls.
- **Automated Verification Suite (`scratch/test_phase9_admin_control.js`)**:
  - 42/42 automated test assertions passed (100% pass rate).
  - Clean ESLint check (0 errors).
  - Clean Vite production build (built in 4.00s, 0 errors).

---

## [2.7.0-phase8] - 2026-11-04

### Added
- **Structured Post-Interview Evaluation Rubric (`AC-REP-1`)**:
  - MySQL relational table `interview_evaluations` capturing granular scores: Technical Knowledge, Communication, Problem Solving, and calculated Overall Readiness (0–10 scale).
  - Hiring recommendation classification: `strong_hire`, `hire`, `leaning_hire`, `no_hire`.
  - Structured arrays for key strengths and growth areas, along with comprehensive actionable feedback.
- **Candidate Recruiter Review & Rating System (`AC-REP-2`)**:
  - MySQL relational table `recruiter_reviews` capturing 1–5 star ratings across Punctuality, Helpfulness, Feedback Quality, and overall experience with written testimonials.
  - Multi-tenant security ensuring only the assigned fresher can submit a review, and duplicate submissions are blocked (HTTP 409).
- **Dual Analytics & Metrics Synchronization Engine (`AC-REP-3`)**:
  - Dynamically updates candidate's pre-computed `PerformanceMetrics` in MongoDB (`totalInterviews`, recalculated `averageScore`, `highestScore`, `lowestScore`, `recentScores`, and deduplicated `strengths` / `weaknesses`).
  - Dynamically recalculates recruiter's public reliability rating (`recruiter_profiles.rating` and `recruiter_profiles.total_interviews`) in MySQL based on candidate reviews.
- **Evaluation Report UI & Multi-Role Dashboards (`frontend/src/pages/EvaluationReportPage.jsx`)**:
  - Consolidated view rendering score gauge, 3-pillar breakdown meters, strengths checkmarks, growth area tags, actionable guidance quote, and interviewer profile card.
  - Interactive Recruiter Rubric Form allowing sliders, recommendation badges, and feedback inputs.
  - Interactive Fresher Rating Form with star rating and sub-dimension selectors.
  - Candidate past evaluation reports history listing with direct report navigation.
  - Updated Navbar with direct links: `Reports` for freshers and `Evaluations` for recruiters.
- **Automated Verification Suite**:
  - `scratch/test_phase8_evaluations_reports.js`: 34/34 test cases passed (100% pass rate).
  - Clean ESLint check: 0 errors.
  - Clean Vite production build: 4.03s, 0 errors.

---

## [2.6.0-phase7] - 2026-11-04

### Added
- **Room Authorization Security Gate (`backend/sockets/liveSignal.js`)**:
  - Socket.IO connection authentication middleware (`io.use`) executing asynchronously before socket admission, eliminating dropped packet races on connection.
  - Strict verification preventing unauthorized users from accessing interview rooms (`AC-VID-1`): verifies user ID against `fresher_id` or `assigned_recruiter_id` in MySQL `interview_requests`, or session owner in MongoDB `LiveInterviewSession`.
  - Platform Admins (`Admin` / `Super Admin`) authorized for interview monitoring and quality supervision.
  - Transitions `interview_requests` status from `accepted` to `in_progress` immediately upon participant room arrival.
- **WebRTC Signaling Server & Disconnection Grace Engine (`backend/sockets/liveSignal.js`)**:
  - Deterministic peer discovery and instant negotiation protocol (<2 seconds) for video and audio streams (`AC-VID-2`).
  - Signaling relays: `signal-offer`, `signal-answer`, and `signal-candidate` with sender identification and target routing.
  - 30-second disconnection grace period engine (`AC-VID-5`): emits `peer-disconnected` with countdown timer upon socket disconnection; clears timer and emits `peer-reconnected` if participant rejoins within 30 seconds; emits permanent `peer-left` only if grace period expires.
- **ICE Configuration & Production TURN Architecture (`backend/config/webrtc.js`, `backend/routes/live.routes.js`)**:
  - Centralized ICE servers configuration returning Google public STUN servers and optional production TURN servers (`AC-VID-4`).
  - New protected endpoint: `GET /api/v1/live/ice-servers`.
- **Full In-Room Control Suite & Interactive UI (`frontend/src/pages/LiveInterviewPage.jsx`)**:
  - Docked floating bottom control bar with mute/unmute microphone track, camera on/off track, and screen sharing (`navigator.mediaDevices.getDisplayMedia`) with auto-revert on native browser stop (`AC-VID-3`).
  - Live 45-minute countdown session timer with warning color shifts under 5 minutes remaining.
  - In-room chat drawer with unread indicator badge, real-time message broadcasting, and timestamps.
  - End Interview confirmation dialog and atomic status transition to `completed`.
- **Automated Verification Suite**:
  - `scratch/test_phase7_webrtc_rooms.js`: 41/41 test cases passed (100% pass rate).
  - Clean ESLint check: 0 errors.
  - Clean Vite production build: 3.77s, 0 errors.

---

## [2.5.0-phase6] - 2026-11-04

### Added
- **MaVi Live Connect — On-Demand Recruiter Matching Engine (`backend/services/matching.service.js`)**:
  - Heartbeat monitor and availability engine maintaining recruiter states (`ONLINE`, `OFFLINE`, `BUSY`) with automatic offline transition if no heartbeat within 90 seconds (AC-LC-1, AC-LC-2).
  - 5-factor weighted candidate-recruiter ranking algorithm: Skill Compatibility (40%), Availability Recency (25%), Workload Balance (15%), Historical Reliability (10%), and Timezone Compatibility (10%) (AC-LC-3).
  - Sequential dispatch engine with 60-second acceptance timeout windows (AC-LC-4).
  - Concurrency-safe atomic transaction acceptance: Row-level locking (`SELECT ... FOR UPDATE`) in MySQL preventing double booking and overlapping assignments (AC-LC-5).
  - Automatic rollover dispatch: Immediate dispatch to next-ranked eligible recruiter upon decline or expiration (AC-LC-6).
- **Relational Matching Schema & Permissions (`backend/migrations/004_create_matching_tables.sql`)**:
  - Created `interview_requests`, `interview_assignments`, and `matching_logs` tables.
  - Granular RBAC permissions: `interview.request.create`, `interview.request.cancel`, `recruiter.assignments.view`, `recruiter.assignments.respond`.
- **Live Connect REST API & Controllers (`backend/routes/matching.routes.js`, `backend/controllers/matching.controller.js`)**:
  - Endpoints mounted at `/api/v1/live-connect`: `POST /request`, `GET /request/:requestId`, `POST /request/:requestId/cancel`, `GET /offers/active`, `POST /offers/:assignmentId/respond`.
- **Frontend Live Connect UI & Dashboard Integration**:
  - `frontend/src/components/dashboard/RecruiterDashboard.jsx`: Active heartbeat loop (45s), live polling for incoming interview offers (3.5s), prominent offer card with live countdown timer, and Accept/Decline action buttons.
  - `frontend/src/pages/LiveInterviewPage.jsx`: Dual mode selector (Human Recruiter vs AI Practice), live radar matching animation, real-time status polling, room provision linkage, and request cancellation.
- **Automated Verification Suite**:
  - `scratch/test_phase6_live_connect.js`: 34/34 test cases passed (100% pass rate).
  - Clean ESLint check: 0 errors.
  - Clean Vite production build: 3.75s, 0 errors.

---

## [2.4.0-phase5] - 2026-11-04

### Added
- **Dynamic AI HR Behavioral Interview Simulator (`backend/src/ai/hrCoach.js`)**:
  - Dynamically generated behavioral interview questions using Google Gemini GenAI SDK on `v1beta`.
  - Zero dependence on legacy static question banks; questions are tailored to target role, difficulty level, and competency focus.
  - Optional seamless integration with candidate's uploaded resume profile to ground questions in real candidate projects.
- **Adaptive Follow-Up Engine (STAR Methodology)**:
  - Turn-by-turn answer evaluation across all four STAR pillars: Situation, Task, Action, and Result.
  - Real-time detection of missing action verbs, personal ownership (&ldquo;I&rdquo; vs &ldquo;we&rdquo;), or quantifiable result metrics.
  - Generates context-aware conversational follow-up probes referencing the candidate's specific response to draw out missing STAR details.
  - Enforces balanced pacing with a 1-follow-up limit per core question before transitioning to the next scenario.
- **Comprehensive Final Behavioral Scorecard Synthesis**:
  - Overall behavioral readiness score (0–100 scale).
  - STAR adherence percentage breakdown across Situation, Task, Action, and Result.
  - 6-dimension competency evaluation: Problem Solving, Team Collaboration, Leadership, Communication, Adaptability, and Conflict Resolution.
  - Top observed strengths, concrete improvement areas, and high-impact coaching recommendations.
- **Enhanced MongoDB Schema & Service Layer (`backend/models/HRSession.js`, `backend/services/hr.service.js`)**:
  - Flexible `userId` resolution supporting both MongoDB ObjectIds and Supabase UUIDs without cast errors.
  - Complete transcript persistence tracking speaker roles, audio/text input methods, turn-by-turn evaluations, and final summary report.
  - Multi-tenant security guard preventing cross-user session tampering.
  - New session history endpoint (`GET /api/v1/hr/history`) for tracking candidate interview progress over time.
- **Modernized SaaS Frontend Interface (`frontend/src/pages/HrSimulatorPage.jsx`)**:
  - Refactored using Phase 3 UI primitives (`Card`, `Badge`, `Button`, `Input`).
  - Interactive setup workspace with role presets, difficulty toggles, competency pickers, and past scorecards history tab.
  - Active interview room with live speech-to-text voice capture (Web Speech API), speech synthesis question read-aloud, elapsed timer, and adaptive follow-up notification banners.
  - Turn evaluation drawer showing 4-pillar STAR badges and real-time coaching feedback.
  - Comprehensive Final Behavioral Report screen with score breakdown, STAR adherence bars, 6-competency progress meters, strengths/recommendations cards, and complete session transcript review.
- **Automated Verification Suite**:
  - `scratch/test_phase5_hr_simulator.js`: 50/50 test cases passed (100% pass rate).
  - Clean ESLint check: 0 errors.
  - Clean Vite production build: 4.63s, 0 errors.

---

## [2.3.0-phase4] - 2026-11-04

### Added
- **Gemini Structured JSON Output Engine (`backend/src/ai/geminiClient.js`)**:
  - Implemented `generateJson()` utilizing native `responseMimeType: 'application/json'` on `v1beta`.
  - Upgraded models to Google's current GenAI models (`gemini-3.5-flash-lite` and `gemini-3.5-flash`), eliminating fragile regex string slicing.
- **AI/ML Multi-Section Resume Intelligence (`backend/src/ai/resumeAnalyzer.js`)**:
  - Comprehensive resume text analysis producing numerical ATS readability score (0–100), executive summary, and categorized skills (technical, soft, tools).
  - Detection verification for Experience, Skills, Projects, Education, and Contact details.
  - Actionable ATS feedback (top strengths, improvement tips, missing sections).
- **Job Description (JD) Matcher Engine (`backend/services/resume.service.js`)**:
  - Compares resume text against any target job description.
  - Calculates technical match score (0–100%), lists matched skills, identifies missing critical vs nice-to-have requirements, and outputs ATS optimization keyword tips.
- **Resume-Tailored Interview Question Generator**:
  - Formulates deep probing interview questions derived directly from actual claims and bullet points in the candidate's resume.
  - Generates STAR guidance (Situation, Task, Action, Result) and expected technical keywords for every question.
- **MongoDB Resume Intelligence Schema (`backend/models/ResumeAnalysis.js`)**:
  - Stores full candidate profile, ATS scorecards, JD match results, and tailored questions.
- **New API Endpoints**:
  - `POST /api/v1/resume/upload`: Multi-format resume upload (PDF/DOCX/TXT), Supabase private cloud storage, Gemini parsing, MongoDB persistence.
  - `POST /api/v1/resume/match-jd`: Match resume vs target job posting description.
  - `POST /api/v1/resume/tailored-questions`: Generate questions linked to resume context.
  - `GET /api/v1/resume/latest`: Fetches user's latest stored resume analysis.
- **Modernized Frontend Workspace (`frontend/src/pages/ResumePage.jsx`)**:
  - Redesigned with Phase 3 SaaS components (`Card`, `Badge`, `Button`, `Tabs`, `Table`).
  - Tab 1: Overview & ATS score audit with circular scorecard and section checklist.
  - Tab 2: Job Description Matcher with paste area, match score, and keyword optimization tips.
  - Tab 3: Tailored questions list with direct "Practice in AI Mock" integration.
- **Automated Verification Suite**:
  - `scratch/test_phase4_resume_intelligence.js`: 27/27 test cases passed (100% pass rate).

---

## [2.2.0-phase3] - 2026-11-04

### Added
- **Reusable SaaS Component Primitives (`frontend/src/components/ui/`)**:
  - `Button.jsx`: Variants (primary, secondary, outline, danger, ghost), sizes (sm, md, lg), spinner loading state, icon slots.
  - `Badge.jsx`: Variants (primary, success, warning, error, info, neutral), sizes, status dot indicator.
  - `Card.jsx`: Composable primitives (`Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter`).
  - `Modal.jsx`: Accessible modal dialog with backdrop blur, keyboard ESC dismissal, and customizable actions.
  - `Table.jsx`: Tabular system (`Table`, `TableHeader`, `TableBody`, `TableRow`, `TableHead`, `TableCell`, `TableEmpty`).
  - `Tabs.jsx`: Accessible tab strip (`Tabs`, `TabList`, `TabTrigger`, `TabContent`).
  - `Input.jsx`: Form input with label, helper text, error state, and icon slot.
- **Role-Aware Dashboard Routing (`frontend/src/pages/DashboardPage.jsx`)**:
  - Automatically branches between Fresher, Recruiter, and Admin dashboards based on `user.roles`.
- **Fresher Dashboard (`frontend/src/components/dashboard/FresherDashboard.jsx`)**:
  - Metric cards for Interviews, Average Score, Practice Streak, and Duration.
  - Action Gateways to AI Mock Simulator, Resume Intelligence, and MaVi Live Connect.
  - Performance progression trend area chart and skill category breakdown.
  - Recent interview sessions table with direct report review.
- **Recruiter Dashboard (`frontend/src/components/dashboard/RecruiterDashboard.jsx`)**:
  - Live availability switcher (`ONLINE`, `BUSY`, `OFFLINE`) with real-time state persistence to backend.
  - Verification warning/approval banner.
  - Live Connect Radar scanner card.
  - Professional expertise, verified skill domains, and interviewer guidelines.
- **Admin Dashboard (`frontend/src/components/dashboard/AdminDashboard.jsx`)**:
  - High-level KPIs (registered users, verified recruiters, online recruiters, pending applications).
  - Inline recruiter verification queue with instant Approve/Reject decisions.
  - Multi-database architecture telemetry indicators (MySQL, MongoDB, Supabase).
- **Role-Tailored Navbar (`frontend/src/components/common/Navbar.jsx`)**:
  - Clean SaaS header with brand mark, role-specific nav links, user profile pill, and theme toggle.
- **Automated Test Suite**:
  - `scratch/test_phase3_ui_dashboards.js`: 20/20 test cases passing across all three role data feeds.

### Changed
- Replaced neon glassmorphism in `frontend/src/index.css` with clean SaaS design tokens (Navy `#172554`, Indigo `#4f46e5`, Slate borders `#e2e8f0`).
- Backward-compatible alias for `.glass-card` ensuring legacy views render cleanly without neon artifacts.
- Fixed rate limiter scoping in `backend/routes/auth.routes.js` to avoid limiting `/me` calls.

---

## [2.1.0-phase2] - 2026-11-04

### Added
- **Three-Role RBAC Schema & Migration**:
  - MySQL migration `003_add_recruiter_schema.sql` adding `Fresher` and `Recruiter` roles and 10 permissions.
  - Created `recruiter_profiles`, `recruiter_skills`, and `recruiter_availability` tables.
- **Recruiter & Admin Backend Services**:
  - `recruiter.service.js`: Onboarding application, profile retrieval, skills management, availability state machine.
  - `admin.service.js`: Recruiter verification queue, user management, account suspension/reinstatement, telemetry.
  - Controller and route layers mounted under `/api/v1/recruiter` and `/api/v1/admin`.
- **Recruiter Onboarding & Verification UI**:
  - `RecruiterOnboardingPage.jsx`: Professional profile creation form.
  - `AdminRecruiterPage.jsx`: Admin verification queue.
- **Automated RBAC Test Suite**:
  - 27/27 test cases passing across gate checks, recruiter application, admin approval, availability state transitions, and user moderation.

---

## [2.0.0-phase0] - 2026-11-04

### Added
- **Phase 0 Audit Deliverables**:
  - `PROJECT_AUDIT.md`: In-depth audit of all codebase components, routing, authentication, RBAC, schemas, AI models, real-time signaling, and security standards.
  - `EXISTING_ARCHITECTURE.md`: High-level system architecture diagrams, request lifecycles, and canonical identity bridge documentation.
  - `FEATURE_STATUS.md`: Feature status matrix classifying every module into completed, partially implemented, requires improvement, or not implemented.
  - `TECHNICAL_DEBT.md`: Analysis of architectural, UI, AI, and real-time concurrency debt.
  - `IMPLEMENTATION_PLAN.md`: Phase-by-phase execution plan for Phases 1 through 12.
  - `PROJECT_PROGRESS.md`: Master phase tracking checklist.
  - `CHANGELOG.md`: Project history log.

### Verified (Hybrid Database & Auth Integration Baseline)
- **MySQL Integration**: 12 tables and RBAC seeds populated on `mavi_interview_db`.
- **Supabase Auth**: Primary Identity Provider for email/password, Google OAuth, session refresh, and recovery.
- **Supabase Cloud Storage**: Active buckets `avatars`, `resumes`, `interview-recordings`, and `community-media`.
- **MongoDB Preservation**: All historical interview sessions, transcripts, and metrics verified intact.
- **End-to-End Test Suite**: 32/32 tests passed across three databases, file isolation, and RBAC permissions.

