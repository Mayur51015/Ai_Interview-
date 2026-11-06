# MaVi AI Interview Platform — Product Requirements Document (PRD)

**Version**: 2.0  
**Status**: Ready for Implementation  
**Product**: MaVi AI Interview & Career Intelligence Platform  
**Target Audience**: Freshers (Job Seekers), Verified Recruiters, Administrators  

---

## 1. Product Vision & Problem Statement

### The Problem
- **Freshers**: Face immense anxiety in real interviews, lack structured behavioral feedback (STAR method), possess generic unoptimized resumes, and rarely get direct access to practicing with real industry recruiters before high-stakes job interviews.
- **Recruiters**: Spend excessive hours interviewing unprepared candidates, lack convenient platforms to conduct paid or verified mock interviews on-demand with flexible availability.
- **Current Market Solutions**: Either provide simple static question banks or pure AI bots without real human feedback, or expensive scheduling services with cumbersome calendar coordination.

### The MaVi Solution
MaVi is a dual-intelligence interview and career preparation platform combining:
1. **AI-Powered Self-Preparation**: Dynamic AI HR simulator, STAR-method answer evaluation, and semantic resume intelligence matching real job descriptions.
2. **On-Demand Live Recruiter Matching ("Live Connect")**: A ride-hailing style marketplace where an eligible, verified recruiter is matched, dispatched, and connected in a WebRTC video room within minutes.

---

## 2. Core User Personas

### 2.1 The Fresher (Candidate)
- **Profile**: Final-year student, recent graduate, or junior engineer (0-2 years experience).
- **Core Needs**:
  - Evaluate and improve resume against target tech roles.
  - Practice behavioral and technical interviews with dynamic AI feedback.
  - Connect on-demand with real corporate recruiters for realistic mock interviews.
  - Receive actionable, structured evaluation reports.

### 2.2 The Recruiter (Interviewer)
- **Profile**: Corporate recruiter, tech lead, or hiring manager with verified professional credentials.
- **Core Needs**:
  - Easy onboarding with LinkedIn and professional verification.
  - Toggle availability state (`ONLINE`, `OFFLINE`, `BUSY`) at will.
  - Receive live interview requests matching expertise with a clear countdown timer.
  - Conduct high-quality video mock interviews and submit structured feedback.
  - Build reputation and track completed session metrics.

### 2.3 The Administrator
- **Profile**: Platform operations, quality control, and compliance manager.
- **Core Needs**:
  - Review and verify recruiter applications (approve/reject).
  - Monitor platform-wide interview requests, matching velocity, and room states.
  - Manage users, handle user complaints, and suspend bad actors.
  - Track AI usage, costs, and system telemetry.

---

## 3. Functional Requirements

### 3.1 Authentication & Onboarding
- **FR-AUTH-1**: Email/password registration and login with Supabase GoTrue.
- **FR-AUTH-2**: Google OAuth single sign-on.
- **FR-AUTH-3**: Role-based onboarding: user designates primary path (`Fresher` or `Recruiter`).
- **FR-AUTH-4**: Email verification check before privileged operations.
- **FR-AUTH-5**: Password reset and recovery flow.

### 3.2 Three-Role RBAC & Recruiter Verification
- **FR-RBAC-1**: Database-backed role enforcement (`Fresher`, `Recruiter`, `Admin`).
- **FR-RBAC-2**: Recruiter onboarding collects company name, experience years, LinkedIn profile, and resume/verification document.
- **FR-RBAC-3**: Recruiter verification states: `pending`, `verified`, `rejected`, `suspended`.
- **FR-RBAC-4**: Only `verified` recruiters are eligible for the Live Connect matching engine.
- **FR-RBAC-5**: Admin portal can inspect recruiter credentials, approve, reject, or request more information.

### 3.3 Resume Intelligence & Job Description Matching
- **FR-RES-1**: Upload PDF and DOCX documents with size up to 10MB into private Supabase storage.
- **FR-RES-2**: Structured section extraction: Education, Work Experience, Projects, Skills, Certifications, Achievements.
- **FR-RES-3**: Job Description (JD) input: Fresher pastes or uploads target JD text.
- **FR-RES-4**: Semantic skill matching: Categorize skills into `Matched Skills`, `Missing Required Skills`, `Preferred Skills`.
- **FR-RES-5**: Resume quality evaluation: Readability, project depth, impact metrics, formatting.
- **FR-RES-6**: Resume-to-interview question generation linking directly to resume projects.

### 3.4 AI HR Interview Simulator
- **FR-HR-1**: Session configuration: Role, Seniority, Category (Behavioral, Situational, Communication), Duration.
- **FR-HR-2**: Dynamic question generation using Gemini with zero hardcoded question bank dependencies.
- **FR-HR-3**: Contextual follow-up questions generated dynamically based on candidate's prior response.
- **FR-HR-4**: STAR-method evaluation: Explicit breakdown of Situation, Task, Action, Result.
- **FR-HR-5**: Non-invasive speech-to-text / text input options with audio readout.

### 3.5 MaVi Live Connect (On-Demand Recruiter Matching Engine)
- **FR-LC-1**: Recruiter availability state toggle: `ONLINE`, `OFFLINE`, `BUSY`.
- **FR-LC-2**: Heartbeat ping keeping online status alive; automatic timeout to `OFFLINE` if disconnected.
- **FR-LC-3**: Fresher submits interview request: category, target role, duration, skills.
- **FR-LC-4**: Matching engine filters recruiters: `verification == 'verified'`, `availability == 'ONLINE'`, `not busy`, `skill match`.
- **FR-LC-5**: Weighted ranking:
  - Skill Compatibility: 40%
  - Availability/Recency: 25%
  - Workload Balance: 15%
  - Historical Reliability: 10%
  - Timezone Compatibility: 10%
- **FR-LC-6**: Dispatch offer: Top candidate recruiter receives real-time modal with 60-second countdown.
- **FR-LC-7**: Atomic assignment: MySQL transaction locks offer acceptance to prevent race conditions.
- **FR-LC-8**: Rejection or timeout: System releases lock and offers request to the next ranked recruiter; falls back to waiting queue if all decline.

### 3.6 Real-Time Video Interview Rooms
- **FR-VID-1**: Authenticated room entry: Backend validates user is either assigned Fresher or Recruiter.
- **FR-VID-2**: WebRTC peer-to-peer connection with audio, video, and screen share.
- **FR-VID-3**: Integrated STUN/TURN fallback configuration for restrictive firewalls.
- **FR-VID-4**: In-room UI: Session timer, microphone mute, camera toggle, connection quality indicator, end call button.
- **FR-VID-5**: Consent requirement: No recording without explicit mutual participant consent.

### 3.7 Evaluation, Feedback & Reporting
- **FR-REP-1**: Post-interview Recruiter feedback form: Technical rating, communication rating, problem solving, strengths, improvement areas.
- **FR-REP-2**: Post-interview Fresher feedback form: Recruiter rating (1-5 stars), overall experience, conduct reporting.
- **FR-REP-3**: Unified candidate performance analytics updating interview history and skill progress curves.

### 3.8 Admin Control Center
- **FR-ADM-1**: Recruiter verification queue with document preview and action buttons.
- **FR-ADM-2**: User search, filtering, role assignment, and account suspension.
- **FR-ADM-3**: Active matching monitor showing pending, offered, and in-progress live sessions.
- **FR-ADM-4**: System health telemetry and audit log explorer.

