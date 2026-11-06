# MaVi AI Interview Platform — Technical Debt Analysis (Phase 0)

**Date**: November 4, 2026  
**Auditor**: Technical Lead & System Architect  

---

## 1. Architectural & Database Debt

| Issue | Severity | Impact | Remediation Plan |
|---|---|---|---|
| **Missing Recruiter Relational Schema** | High | Recruiters cannot be verified or store company, years of experience, or verification documents. | In Phase 2, add safe MySQL migrations for `recruiter_profiles`, `recruiter_skills`, and `recruiter_availability`. |
| **Missing Matching & Assignment Tables** | Critical | On-demand recruiter matching cannot function with concurrency guarantees without persistent state. | In Phase 6, create `interview_requests`, `interview_assignments`, and `interview_feedback` in MySQL. |
| **Hardcoded Roles in Frontend** | Medium | Frontend routes check only `isAuthenticated`, not user roles or permissions. | In Phase 2, implement role-aware route guards (`ProtectedRoute rolesAllowed={['Fresher', 'Recruiter', 'Admin']}`). |
| **Dual User Collections in MongoDB vs MySQL** | Low | MongoDB still contains a `User` model for historical reference, but MySQL holds the authoritative user record. | Handled gracefully by `userSync.service.js`; keep MongoDB `User` as a lightweight canonical bridge document. |

---

## 2. UI/UX Design System Debt

| Issue | Severity | Impact | Remediation Plan |
|---|---|---|---|
| **Glassmorphism & Neon Gradients** | High | Visual aesthetic looks like a template AI demo rather than an enterprise B2C/B2B SaaS product. | In Phase 3, overhaul design tokens to V2.0 specifications: `#172554` primary, `#4F46E5` accent, `#F8FAFC` background, `#FFFFFF` clean surfaces. |
| **Single Generic Dashboard** | High | Candidate, recruiter, and admin would see the same dashboard if navigated to `/dashboard`. | In Phase 3, build three dedicated dashboard components: `FresherDashboard`, `RecruiterDashboard`, and `AdminDashboard`. |
| **Missing Recruiter Availability Controls** | High | Recruiters have no simple UI toggle to go ONLINE, OFFLINE, or BUSY. | In Phase 3 & 6, create a prominent status toggle in the recruiter dashboard header. |
| **Inconsistent Typography & Spacing** | Medium | Multiple pages use ad-hoc Tailwind classes with arbitrary padding and font sizes. | In Phase 3, centralize reusable layout and typography primitives. |

---

## 3. AI / ML Subsystem Debt

| Issue | Severity | Impact | Remediation Plan |
|---|---|---|---|
| **Flimsy JSON Parsing from Gemini Output** | High | String manipulation (`indexOf('{')` and `lastIndexOf('}')`) is prone to parsing failures if Gemini outputs preamble or Markdown code blocks. | In Phase 4 & 5, configure Gemini SDK with `responseMimeType: "application/json"` and structured JSON schemas. |
| **Static HR Question Bank** | High | `hr.service.js` only provides 6 static hardcoded questions, eliminating dynamic replayability. | In Phase 5, replace static bank with dynamic AI question generation tailored to role, seniority, and STAR format. |
| **Lack of Semantic Job Description Matching** | High | Resume analyzer only does keyword matching against a predefined 40-skill Set; no ability to evaluate fit against an actual job description. | In Phase 4, build a semantic JD analyzer that extracts required vs preferred skills and scores fit. |
| **Missing STAR Method Analysis** | Medium | HR responses are scored with generic 1-10 numbers without breaking down Situation, Task, Action, and Result. | In Phase 5, implement the STAR evaluation rubric with structured feedback for each component. |

---

## 4. Real-Time & Concurrency Debt

| Issue | Severity | Impact | Remediation Plan |
|---|---|---|---|
| **WebRTC Room Authorization Vulnerability** | Critical | Any authenticated user who knows a `roomId` could join a video signaling room without check of assignment. | In Phase 7, enforce backend authorization on `join-room` checking that `socket.user.id` is either the assigned fresher or recruiter. |
| **Lack of Production TURN Configuration** | High | WebRTC video streams will fail between users on symmetric NATs, cellular networks, or restrictive firewalls when using only STUN. | In Phase 7 & 12, configure standard TURN/STUN credentials (e.g. coturn / Twilio Network Traversal / Metered TURN). |
| **Race Conditions in Matching Offer Acceptance** | Critical | If multiple recruiters are offered an interview request simultaneously, both could attempt to accept it. | In Phase 6, use atomic database updates with row-level locking (`SELECT ... FOR UPDATE` or `UPDATE ... WHERE status = 'offered' AND assigned_recruiter_id IS NULL`). |
| **Socket Connection Drop Handling** | Medium | No automatic reconnection state recovery or offline transition if recruiter loses internet connection. | In Phase 6 & 7, implement heartbeat ping/pong and automatic status reversion to OFFLINE on socket disconnect. |

---

## 5. Testing & Operational Debt

| Issue | Severity | Impact | Remediation Plan |
|---|---|---|---|
| **Missing Automated Backend Test Script** | Medium | `backend/package.json` has no `npm test` script; tests were run via scratch scripts. | In Phase 11, add formal test runner and configure `npm test` to run unit and integration tests. |
| **Absence of Docker Compose for Full Stack** | Medium | Local developers must install and run MySQL and MongoDB manually. | In Phase 12, create `docker-compose.yml` defining MySQL 8, MongoDB 7, and the backend/frontend containers. |
| **No Structured AI Rate & Cost Telemetry** | Low | Cannot track API token usage or cost across Gemini calls. | In Phase 9, log Gemini token counts to `audit_logs` or a dedicated AI telemetry table. |

