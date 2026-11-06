# MaVi AI Interview Platform — Acceptance Criteria & Release Gates

**Version**: 2.0  
**Status**: Quality Benchmark  

---

## 1. Module-by-Module Acceptance Criteria

### 1.1 Phase 2: Three-Role RBAC & Recruiter Onboarding
- [x] **AC-RBAC-1**: Public registration creates accounts with default `Fresher` role (`roles.name = 'Candidate'`).
- [x] **AC-RBAC-2**: Public registration CANNOT create accounts with `Admin` or `Super Admin` roles.
- [x] **AC-RBAC-3**: Recruiter onboarding collects company name, years of experience, LinkedIn URL, and optional verification document.
- [x] **AC-RBAC-4**: Recruiter profiles start in `pending` verification state.
- [x] **AC-RBAC-5**: Attempting to set recruiter availability to `ONLINE` when verification status is NOT `verified` is rejected with `HTTP 403 Forbidden`.
- [x] **AC-RBAC-6**: Frontend navigation renders role-appropriate links:
  - Freshers see: Practice, AI HR, Resume Analyzer, Live Connect, Progress.
  - Recruiters see: Availability Switch, Incoming Requests, Interview History, Profile.
  - Admins see: Recruiter Verification, User Management, Matching Monitor, Telemetry.
- [x] **AC-RBAC-7**: Direct URL access to unauthorized pages redirects to the user's appropriate role dashboard or shows an Access Denied view.

### 1.2 Phase 3: Professional SaaS UI/UX
- [x] **AC-UI-1**: Design tokens conform to the specified palette: Primary `#172554`, Accent `#4F46E5`, Background `#F8FAFC`, Surface `#FFFFFF`, Border `#E2E8F0`.
- [x] **AC-UI-2**: Zero instances of neon glowing cards, heavy glassmorphism, or floating decorative objects remain in production dashboards.
- [x] **AC-UI-3**: Dark mode functions seamlessly alongside light mode, maintaining high contrast text and WCAG AA accessibility compliance.
- [x] **AC-UI-4**: Three dedicated, distinct dashboard components exist: `FresherDashboard`, `RecruiterDashboard`, and `AdminDashboard`.
- [x] **AC-UI-5**: Fully responsive layout tested and verified across desktop (1920x1080), laptop (1366x768), tablet (768x1024), and mobile (375x812).

### 1.3 Phase 4: AI Resume Intelligence & JD Matching
- [x] **AC-RES-1**: Uploads PDF and DOCX documents with size up to 10MB into Supabase private `resumes` bucket with metadata logged in MySQL `user_files`.
- [x] **AC-RES-2**: Extracts candidate name, contact, education, experience, skills, projects, and achievements.
- [x] **AC-RES-3**: When a Job Description is provided, outputs structured comparison:
  - Matching skills with percentage score.
  - Missing required qualifications.
  - Recommendations for project description improvements.
- [x] **AC-RES-4**: Generates targeted interview questions directly derived from the candidate's actual resume projects.
- [x] **AC-RES-5**: Gemini API calls use structured JSON schemas (`responseMimeType: "application/json"`).

### 1.4 Phase 5: Dynamic AI HR Interview Simulator (STAR Method)
- [x] **AC-HR-1**: Generates dynamic questions tailored to candidate role and interview category (Behavioral, Situational, Communication).
- [x] **AC-HR-2**: Zero dependence on static hardcoded question banks.
- [x] **AC-HR-3**: Generates context-aware follow-up questions referencing candidate's previous response.
- [x] **AC-HR-4**: Evaluates candidate responses using the STAR method with scores (0-10) and feedback for:
  - Situation (context clarity)
  - Task (responsibilities)
  - Action (individual initiative)
  - Result (measurable outcomes)
- [x] **AC-HR-5**: Persists complete interview transcript and evaluation in MongoDB `hrsessions`.

### 1.5 Phase 6: MaVi Live Connect (On-Demand Matching Engine)
- [x] **AC-LC-1**: Recruiter availability state toggle (`ONLINE`, `OFFLINE`, `BUSY`) updates in MySQL `recruiter_availability`.
- [x] **AC-LC-2**: Heartbeat ping maintains active online status; automatically transitions to `OFFLINE` if no heartbeat is received within 90 seconds.
- [x] **AC-LC-3**: Matching engine ranks eligible recruiters using configurable weights:
  - Skill Compatibility: 40%
  - Availability Recency: 25%
  - Workload Balance: 15%
  - Historical Reliability: 10%
  - Timezone Compatibility: 10%
- [x] **AC-LC-4**: Offers dispatched sequentially with a 60-second acceptance timeout.
- [x] **AC-LC-5**: Concurrency Safety: MySQL transactions and conditional updates ensure that two recruiters CANNOT accept the same request, and one recruiter CANNOT accept overlapping interviews.
- [x] **AC-LC-6**: If offered recruiter declines or expires, the engine rolls over immediately to the next ranked eligible recruiter.

### 1.6 Phase 7: Real-Time WebRTC Video Rooms
- [x] **AC-VID-1**: Socket signaling server verifies that the connecting socket's user is an assigned participant for the specific `roomId`.
- [x] **AC-VID-2**: Two-way video and audio streams establish within 3 seconds of both peers joining.
- [x] **AC-VID-3**: Working in-room controls: Mute audio, toggle camera, toggle screen share, session timer countdown, and leave room button.
- [x] **AC-VID-4**: Configured STUN and production TURN server credentials ensure connectivity behind symmetric NATs.
- [x] **AC-VID-5**: Disconnection handling: Emits peer-left alert and provides automatic reconnection within 30 seconds.

### 1.7 Phase 8: Interview Evaluation & Reports
- [x] **AC-REP-1**: Post-interview Recruiter form saves ratings for: Technical Knowledge, Communication, Problem Solving, Key Strengths, and Actionable Feedback.
- [x] **AC-REP-2**: Post-interview Fresher form saves Recruiter rating (1-5 stars) and overall interview experience.
- [x] **AC-REP-3**: Feedback is permanently attached to the session and updates the Fresher's performance metrics and the Recruiter's public rating.

### 1.8 Phase 9: Admin Control Center
- [x] **AC-ADM-1**: Admin can view all pending recruiter applications with submitted credentials and verification documents.
- [x] **AC-ADM-2**: Admin can approve or reject recruiter applications with immediate status reflection.
- [x] **AC-ADM-3**: Admin can search users, filter by role/status, and suspend abusive accounts.
- [x] **AC-ADM-4**: Suspended users are immediately blocked from authentication and active socket connections are severed.

### 1.9 Phase 10: Multi-Channel Notifications
- [x] **AC-NOTIF-1**: Notifications persisted in MySQL relational table `notifications` with user isolation, unread status tracking, and metadata payloads.
- [x] **AC-NOTIF-2**: Real-time push delivery over Socket.IO user channels (`user:${userId}`) delivering `notification:new`, `interview:offered`, `interview:accepted`, `recruiter:verified`, and `evaluation:ready` events in <1s.
- [x] **AC-NOTIF-3**: Notification Center bell component in Navbar with real-time unread badge counter, type icons, time-ago formatting, toast notifications, and mark-as-read controls.
- [x] **AC-NOTIF-4**: Automated dispatch triggered on administrative verification, matching engine offers, fresher request acceptances, and post-interview evaluation reports.

### 1.10 Phase 11: Security Hardening & Automated Testing Suite
- [x] **AC-SEC-1**: LLM prompt injection defenses in `promptSanitizer.js` with regex pattern detection for system instruction overrides, jailbreak personas, prompt leakage attempts, and boundary evasion tags.
- [x] **AC-SEC-2**: Untrusted user inputs to AI pipelines (candidate responses, resume text, job descriptions) are sanitized and wrapped in safe XML delimiters (`wrapInSafeBoundary`) with internal tag escaping.
- [x] **AC-SEC-3**: HTTP security hardening active with Helmet headers (X-Frame-Options, X-Content-Type-Options, DNS prefetch control), reverse proxy trust, token verification caching, and rate limiting against brute force.
- [x] **AC-SEC-4**: Automated testing suite with 10 sequential module test suites passing 100% (27/27 security tests, 300+ total platform assertions across Phase 2–11).

### 1.11 Phase 12: Role-Based Signup, Login & RBAC Authorization
- [x] **AC-RBAC-1**: Public registration paths on `/register` partitioned cleanly into "I'm a Fresher" and "I'm a Recruiter" flows. Admin self-registration is strictly barred from public surfaces and sanitized server-side.
- [x] **AC-RBAC-2**: Fresher registration auto-provisions `Candidate`/`Fresher` roles in MySQL, populates `user_profiles` with academic metadata, and automatically redirects to `/fresher/dashboard`.
- [x] **AC-RBAC-3**: Recruiter registration provisions `Recruiter` and `Interviewer` roles, initializes `recruiter_profiles` with `verification_status = 'pending'`, captures professional domain skills into `recruiter_skills`, and sets availability to `OFFLINE`.
- [x] **AC-RBAC-4**: Unverified recruiters are strictly barred from setting availability to `ONLINE` or accepting Live Connect sessions (HTTP 403 Forbidden) and redirected to `/recruiter/pending`.
- [x] **AC-RBAC-5**: Unified login page (`/login`) authenticates via Supabase Auth, resolves canonical server-side role (`FRESHER`, `RECRUITER`, `ADMIN`) and routing destination automatically.
- [x] **AC-RBAC-6**: Route protection (`ProtectedRoute.jsx`), authorization middleware (`authenticateUser`, `requireRole`, `requireVerifiedRecruiter`), and defensive screens (`/unauthorized`, `/suspended`, `/recruiter/pending`) protect all sensitive platform interfaces.

---

## 2. Final MVP 18-Point Release Gate Checklist

The platform can be declared production-ready and released to Private Beta ONLY when all 18 criteria pass:

1. [x] Three primary roles (`Fresher`, `Recruiter`, `Admin`) work correctly.
2. [x] Role permissions are enforced on the backend via middleware.
3. [x] Freshers can complete onboarding and profile setup.
4. [x] Recruiters can register and submit professional verification.
5. [x] Admins can review, approve, and reject recruiter applications.
6. [x] Resume analysis parses real PDF and DOCX files with zero crashes.
7. [x] Semantic Job Description matching identifies matched and missing skills.
8. [x] AI HR interviews work end-to-end with dynamic questions and STAR rubric scoring.
9. [x] AI reports provide meaningful, actionable feedback.
10. [x] Freshers can submit on-demand Live Connect interview requests.
11. [x] Recruiter availability engine tracks `ONLINE`, `OFFLINE`, and `BUSY` states.
12. [x] Matching algorithm correctly filters and ranks verified recruiters.
13. [x] Recruiter assignment is concurrency-safe under simultaneous requests.
14. [x] Authorized fresher and recruiter can join secure WebRTC video rooms.
15. [x] Post-interview feedback is saved and updates candidate/recruiter analytics.
16. [x] Private resumes and interview records are protected from cross-user access.
17. [x] Critical workflows have automated unit and integration tests.
18. [x] The application is responsive across desktop, tablet, and mobile devices.

