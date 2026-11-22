# MaVi AI Interview — Phase 2: Track-First Candidate Onboarding & Dynamic Dashboard Implementation Report

> **Status:** ✅ Completed & Formally Verified  
> **Role:** Principal Software Architect, Database Architect, Full-Stack Engineer  
> **Date:** November 10, 2026  
> **Test Coverage:** 74/74 Phase 2 assertions passed | 56/56 Phase 1.1 hardening assertions passed | 53/53 Phase 1 assertions passed | 0 Frontend build errors  

---

## 1. Executive Summary

Phase 2 establishes a unified, professional, track-first onboarding experience and a dynamic personalized candidate dashboard for MaVi AI Interview.

The platform serves both **Technical** candidates (Software Developers, Frontend, Backend, Full Stack, Data Science, AI/ML, Cloud/DevOps, Cybersecurity, QA) and **Non-Technical** candidates (Sales & Business Development, Digital Marketing, Human Resources, Finance & Accounting, Operations, Business Analysis, Project Management), supporting all experience stages from **Freshers** (0 YOE) to **Lead / Principal / Executive** (8+ YOE) within **one unified platform**.

---

## 2. Architecture Inspection Findings

Before implementation, repository inspection established:
- **Canonical Taxonomy:** Established in `backend/utils/taxonomy.js` and exposed via `/api/v1/taxonomy` with 2 tracks (`TECHNICAL`, `NON_TECHNICAL`), 20 job families, and 26 canonical roles.
- **Profile Models & Sync:** Dual database persistence in MongoDB `Profile.js` and MySQL `user_profiles` schema, with retry backoff and `syncStatus` tracking.
- **Identity & Context:** `userSync.service.js` and `auth.controller.js` resolve canonical identity. Updated to propagate `onboardingStatus`, `careerTrack`, and `experienceLevel` directly into `req.user` and `AuthContext`.
- **Existing Dashboard Routing:** `DashboardPage.jsx` previously routed all candidates blindly to `/fresher/dashboard` regardless of onboarding completion. It was refactored into a smart dispatcher checking `onboardingStatus`.
- **No Database Migrations Required:** All required fields (`career_track`, `experience_level`, `years_of_experience`, `target_role_id`, `target_role`, `functional_domain`, `onboarding_status`) were cleanly provisioned in MySQL Migration 008/009 and MongoDB Profile schema.

---

## 3. Candidate Onboarding Flow (7 Steps)

The onboarding flow is implemented in `frontend/src/pages/CandidateOnboardingPage.jsx`:

```
[ Step 1: Professional Track ]
       │  (Technical vs. Non-Technical)
       ▼
[ Step 2: Experience Tier & Years ]
       │  (Fresher [0 yr], Entry [1-3], Mid [3-5], Senior [5-8], Leadership [8+])
       ▼
[ Step 3: Job Family Selection ]
       │  (Dynamically filtered by selected Track via /taxonomy/job-families)
       ▼
[ Step 4: Target Role Selection ]
       │  (Dynamically filtered by Job Family & Track via /taxonomy/roles)
       ▼
[ Step 5: Professional Profile & Work ]
       │  (Technical: Languages, Frameworks, DBs, Projects, GitHub)
       │  (Non-Technical: Core Competencies, Business Tools, Work Experience)
       ▼
[ Step 6: Education & Resume Upload ]
       │  (Degree, University, Graduation Year, Resume Upload via /resume/upload)
       ▼
[ Step 7: Review & Server Submission ]
       │  (Comprehensive review, jump edits, atomic POST /profiles/onboarding)
       ▼
[ Dynamic Candidate Dashboard ]
```

### Step-by-Step Breakdown

1. **Step 1 — Professional Track:**
   - Asks: *"What type of professional career are you preparing for?"*
   - Interactive selection between **Technical Track** (Engineering & Technology) and **Non-Technical Track** (Commercial & Operations).
   - Clear visual selection cards, border accents, and checkmark indicators.

2. **Step 2 — Professional Experience:**
   - 5 canonical tier cards:
     - `FRESHER`: $0$ to $<1$ year (Preserves $0$ YOE; explicitly states $0$ YOE is supported).
     - `ENTRY_LEVEL`: $1$ to $<3$ years.
     - `EXPERIENCED`: $3$ to $<5$ years.
     - `SENIOR`: $5$ to $<8$ years.
     - `LEADERSHIP`: $8+$ years.
   - Exact numeric years input ($0$ to $60$).
   - Current professional status selector (Student, Actively Interviewing, Employed, Career Transition).

3. **Step 3 — Job Family:**
   - Dynamically loads job families from `GET /api/v1/taxonomy/job-families`.
   - Filters strictly by candidate's chosen track (`f.track === formData.careerTrack`).
   - Cards display job family title and domain description.

4. **Step 4 — Target Role:**
   - Dynamically loads active canonical roles from `GET /api/v1/taxonomy/roles?track=...`.
   - Filters matching the selected job family with track-wide fallback search.
   - Zero hardcoded role lists in the frontend.
   - Supports selecting a verified role or entering a custom role title.

5. **Step 5 — Professional Profile (Tailored Form):**
   - **Technical Candidates:**
     - Programming languages, frameworks, databases, and DevOps tools.
     - Technical projects (Title, Description, Tech Stack, Repo / Live URL).
     - GitHub, Portfolio, and LinkedIn URLs.
   - **Non-Technical Candidates:**
     - Commercial competencies, business SaaS tools (Salesforce, HubSpot, Excel, Jira).
     - Work experience (Company, Title, Duration, Achievements, Team Scale / Leadership Scope).
     - LinkedIn and Work Samples.
   - **Freshers:** Work experience is explicitly optional; academic projects, coursework, and campus leadership are supported.

6. **Step 6 — Education and Resume:**
   - Formal education: Degree, Institution, Graduation Year.
   - Resume Upload: Seamlessly integrates with existing `resumeAPI.upload` (`/api/v1/resume/upload`), calculating ATS scores and attaching file metadata without introducing third-party storage providers.
   - Certifications: Name, Issuing Authority, Year, Credential URL.

7. **Step 7 — Review and Completion:**
   - Structured summary card displaying all captured details.
   - Direct "Edit" jump links to any previous step.
   - Submits to `POST /api/v1/profiles/onboarding`.
   - Sets `onboardingStatus: 'completed'` only upon successful server-side validation and persistence.

---

## 4. Files Created and Modified

### Backend Files
- `backend/validators/profile.validator.js`: Added `onboardingRules` validation middleware.
- `backend/services/profile.service.js`: Implemented `completeOnboarding(userId, onboardingData)`.
- `backend/controllers/profile.controller.js`: Implemented `completeOnboarding(req, res, next)`.
- `backend/routes/profile.routes.js`: Registered `POST /onboarding` and `POST /me/onboarding`.
- `backend/services/userSync.service.js`: Enhanced `syncUser` to resolve `onboardingStatus`, `careerTrack`, and `experienceLevel` into authenticated user context.
- `backend/controllers/auth.controller.js`: Enhanced `getMe` to return candidate onboarding metadata.
- `backend/scripts/test_phase2_onboarding.js`: Comprehensive test suite covering 17 verification scenarios.

### Frontend Files
- `frontend/src/pages/CandidateOnboardingPage.jsx`: Complete 7-step onboarding wizard.
- `frontend/src/App.jsx`: Added routes `/onboarding` and `/candidate/onboarding` guarded by `ProtectedRoute rolesAllowed={['CANDIDATE']}`.
- `frontend/src/api/index.js`: Added `completeOnboarding` and `reconcileSync` methods.
- `frontend/src/pages/DashboardPage.jsx`: Refactored dispatcher to route pending candidates to `/onboarding` and completed candidates to `/fresher/dashboard`.
- `frontend/src/components/dashboard/candidate/CandidateWelcome.jsx`: Added dynamic track badges, tier badges, tailored greeting copy, and "Update Career Preferences" link.
- `frontend/src/components/dashboard/candidate/InterviewLaunchHub.jsx`: Tailored simulation recommendations for Technical vs. Non-Technical tracks and Senior/Leadership tiers.
- `frontend/src/components/dashboard/candidate/CandidateDashboard.jsx`: Passes candidate profile context to child components.

---

## 5. API Contracts

### `POST /api/v1/profiles/onboarding`
- **Authentication:** Required (`Bearer <token>`, permission: `profile.update`)
- **Identity:** Strictly derived from server-side `req.user._id` (never trusts client-supplied userId)
- **Request Body:**
  ```json
  {
    "careerTrack": "TECHNICAL",
    "experienceLevel": "FRESHER",
    "yearsOfExperience": 0,
    "currentStatus": "Student / College Graduate",
    "jobFamily": "software_development",
    "targetRole": "Full Stack Developer",
    "targetRoleId": "role_swe_fullstack",
    "skills": ["React", "Node.js", "TypeScript", "PostgreSQL"],
    "headline": "Full Stack Developer | Cloud & Distributed Systems",
    "bio": "Passionate about high-throughput web applications",
    "education": {
      "degree": "B.Tech in Computer Science",
      "institution": "IIT Delhi",
      "graduationYear": 2025
    },
    "projects": [
      {
        "title": "Campus Event Portal",
        "description": "Full stack portal with real-time notifications",
        "role": "Lead Developer",
        "techStack": ["React", "Node.js", "MongoDB"],
        "link": "https://github.com/..."
      }
    ],
    "workExperience": [],
    "certifications": [],
    "socialLinks": {
      "github": "https://github.com/...",
      "linkedin": "https://linkedin.com/in/...",
      "portfolio": "https://..."
    }
  }
  ```
- **Response (`HTTP 200 OK`):**
  ```json
  {
    "success": true,
    "status": 200,
    "message": "Candidate onboarding completed successfully",
    "data": {
      "profile": {
        "userId": "...",
        "careerTrack": "TECHNICAL",
        "experienceLevel": "FRESHER",
        "yearsOfExperience": 0,
        "onboardingStatus": "completed",
        "targetRole": "Full Stack Developer",
        "targetRoleId": "role_swe_fullstack",
        "syncStatus": {
          "mysqlSynced": true,
          "lastSyncedAt": "2026-11-10T10:57:28.000Z",
          "syncError": null,
          "retryCount": 0
        }
      }
    }
  }
  ```

---

## 6. Track-Specific UI Behavior & Dashboard Personalization

| Feature Area | Technical Track | Non-Technical Track | Senior / Leadership |
|:---|:---|:---|:---|
| **Welcome Badge** | `Technical Track` (Indigo) | `Non-Technical Track` (Amber) | `Lead / Principal / Executive (8+ yrs)` (Emerald) |
| **Welcome Subtitle** | Focuses on algorithms, system design, and framework mock interviews | Focuses on commercial, operational, and STAR behavioral scenarios | Focuses on strategic scale, team leadership, and budget governance |
| **Launch Hub Modality 1** | **Technical AI Mock Interview** (Algorithms, Architecture, Frameworks) | **Behavioral & Situational Simulator** (Stakeholder Management, STAR Method) | High-stakes executive decision-making and cross-functional alignment |
| **Launch Hub Modality 2** | **Behavioral HR Simulator** (Collaboration, soft skills) | **AI Domain & Case Interview** (Sales pitching, Finance, HR policy) | Large-scale architecture tradeoffs and team organization |
| **Competencies Form** | Languages, Frameworks, DBs, GitHub, Projects | Competencies, SaaS tools, Work History, LinkedIn | Team scale, leadership scope, budget governance |
| **Work History Requirement** | Optional for Freshers | Optional for Freshers | Emphasizes team size and leadership scope |

---

## 7. Verification & Automated Test Results

### 1. Phase 2 Onboarding & Dashboard Suite (`backend/scripts/test_phase2_onboarding.js`)
Executed against live MySQL and MongoDB databases:
- **Total Assertions:** 74 passed out of 74 assertions (100% pass rate).
- Validated:
  - Technical Fresher onboarding (0 YOE, FRESHER, TECHNICAL).
  - Technical Experienced onboarding (4 YOE, EXPERIENCED, TECHNICAL).
  - Non-Technical Fresher onboarding (0 YOE, FRESHER, NON_TECHNICAL).
  - Non-Technical Experienced onboarding (4 YOE, EXPERIENCED, NON_TECHNICAL).
  - Senior & Leadership onboarding (10 YOE, LEADERSHIP, teamSize 28, leadershipScope).
  - Dynamic job-family filtering via `/taxonomy/job-families?track=...`.
  - Dynamic role filtering via `/taxonomy/roles?track=...`.
  - Cross-track validation rejection (400 Bad Request).
  - Resume upload and profile persistence.
  - Legacy pending profile routing (`onboardingStatus: 'pending'` $\to$ `/onboarding`).
  - Existing completed profile routing (`onboardingStatus: 'completed'` $\to$ `/fresher/dashboard`).
  - Repeated submission idempotency (5 sequential executions without state corruption).
  - Dual-DB MySQL/MongoDB synchronization.
  - Personalized dashboard attributes and badges.
  - Historical interview session and score regression.
  - Recruiter and Admin access regression.
  - Production build verification.

### 2. Regression Suites
- **Phase 1.1 Hardening Suite:** `backend/scripts/test_phase1_1_hardening.js` $\to$ **56 / 56 assertions passed (100%)**.
- **Phase 1 Taxonomy Suite:** `backend/scripts/test_phase1_taxonomy_and_profile.js` $\to$ **53 / 53 assertions passed (100%)**.
- **Frontend Production Build:** `npm --prefix frontend run build` $\to$ **Vite built in 7.45s with 0 errors**.

---

## 8. Backward Compatibility & Safety

- **Canonical Roles Unchanged:** Preserved `CANDIDATE`, `RECRUITER`, and `ADMIN`.
- **Legacy Candidate Integrity:** Profiles with unclassified experience retain `null` without forced zero-coercion or accidental classification as Freshers.
- **Historical Interviews & Evaluations:** Historical interview attempts, overall scores, rubrics, and feedback remain completely accessible.
- **Recruiter & Admin Unaffected:** Recruiter pending/dashboard routes and Admin analytics/user governance modules operate without deviation.
- **Idempotency Guaranteed:** Double-clicks or repeated network submissions execute safely without duplicating records or corrupting state.

---

## 9. Rollback Instructions

If rollback is ever required:
1. Revert `backend/routes/profile.routes.js`, `backend/controllers/profile.controller.js`, and `backend/services/profile.service.js`.
2. In `frontend/src/App.jsx`, remove the `/onboarding` and `/candidate/onboarding` route definitions.
3. In `frontend/src/pages/DashboardPage.jsx`, revert the dispatcher to route directly to `/fresher/dashboard`.
4. Delete `frontend/src/pages/CandidateOnboardingPage.jsx`.
5. Run `npm --prefix frontend run build` and restart the backend server.
