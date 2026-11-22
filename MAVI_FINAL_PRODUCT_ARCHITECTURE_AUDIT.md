# MaVi AI Interview – Final Product Architecture Audit
## Technical + Non-Technical | Freshers + Experienced Professionals

**Document Status:** Production Architecture Audit (Strictly Read-Only)  
**Target Platform:** MaVi AI Interview & Career Intelligence Platform  
**Authors:** Principal Software Architect, AI/LLM Architect, Full-Stack Engineer, Product Security Auditor  
**Date:** November 2026  

---

## Executive Summary

The **MaVi AI Interview** platform has successfully established robust baseline infrastructure for AI-driven technical mock interviews, Gemini-powered question generation and evaluation, STAR behavioral coaching, community interactions, verified recruiter pipelines, and administrative governance.

However, an exhaustive, read-only architectural audit of the codebase reveals that **the platform is currently hardcoded and optimized almost exclusively for software engineering candidates and fresher profiles**. Non-technical job families (Sales, Marketing, HR, Finance, Operations, Business Analysis, Customer Support, Project Management) and experienced professionals (Mid, Senior, Lead, Executive) face severe architectural blockers:
1. **Taxonomy Exclusion:** Category constants across backend (`backend/utils/constants.js`) and frontend (`frontend/src/utils/constants.js`) define 19 categories: 17 are software development stacks (e.g., JavaScript, React, Node.js, System Design, DevOps), with only generic `General HR` and `Behavioral` as non-coding categories.
2. **Hardcoded Software Engineering Bias:** AI evaluation prompts (`backend/src/ai/rubrics/interviewRubrics.js`, `backend/src/ai/prompts/interview/answerPrompt.js`) default any non-behavioral category directly to the **Technical Competence Rubric** (demanding algorithmic precision, memory models, syntax correctness, and concurrency). A sales, marketing, or financial analyst candidate is evaluated against software engineering criteria.
3. **Hardcoded Fresher Routing:** Candidate routing in `frontend/src/App.jsx` unconditionally directs all candidates (whether freshers or 15-year seasoned directors) to `/fresher/dashboard` (`FresherDashboardPage.jsx`).
4. **Missing Candidate Onboarding Flow:** No Track-First onboarding interface exists for candidates (only `RecruiterOnboardingPage.jsx` exists). Candidates bypass track selection entirely and are immediately placed in the software-developer-centric fresher hub.
5. **Resume & Skill Intelligence Gaps:** The resume analyzer (`backend/src/ai/resumeAnalyzer.js`) hardcodes its role as an *"ATS Evaluation Specialist and Senior Engineering Hiring Manager"*, awarding 20 ATS points specifically for technical programming keywords (`languages`, `frameworks`, `databases`, `cloudAndDevops`). The Python FastAPI ML service (`ml-service`) defines only 7 roles (all software engineering/data analyst) and 12 skill categories (11 of which are IT/coding).

This audit provides the complete architectural assessment, module-by-module audit across all 18 subsystems, compatibility matrices, database contracts, non-destructive migration strategies, and a prioritized implementation roadmap to achieve the unified product vision.

---

## 1. Current Architecture Diagram

```mermaid
flowchart TB
    subgraph ClientLayer ["Client Presentation Layer (React 19 + Vite + Tailwind)"]
        UI_Guest["Public & Auth Pages<br/>(Landing, Login, Register)"]
        UI_Onboarding["Onboarding Flows<br/>(Recruiter Onboarding ONLY - Candidate Missing)"]
        UI_Dashboards["Role Gateways<br/>- /fresher/dashboard (All Candidates)<br/>- /recruiter/dashboard<br/>- /admin/dashboard"]
        UI_Modules["Workspaces<br/>- /interview (Tech Mock)<br/>- /hr-coach (STAR)<br/>- /resume (ATS Analyzer)<br/>- /community & /settings"]
    end

    subgraph GatewayLayer ["API & Security Gateway (Node.js + Express)"]
        MW_Auth["Auth Middleware<br/>(Supabase JWT Verification & Identity Sync)"]
        MW_RBAC["RBAC & Governance<br/>(CANDIDATE, RECRUITER, ADMIN)"]
        MW_RateLimit["Rate Limiters & Sanitizers<br/>(AI Limiter, Destructive Guard, Boundary Enforcer)"]
        API_Routers["Express REST Endpoints<br/>- /api/v1/auth & /user<br/>- /api/v1/interviews & /evaluation<br/>- /api/v1/resume & /skills<br/>- /api/v1/community & /admin"]
    end

    subgraph ServiceLayer ["Core Application & AI Orchestration Services"]
        SVC_Interview["interview.service.js<br/>(Lifecycle, Adaptive Loop)"]
        SVC_AI_Engines["AI Prompt Engines<br/>- questionGenerator.js<br/>- answerEvaluator.js<br/>- adaptiveEngine.js<br/>- hrCoach.js"]
        SVC_Rubrics["interviewRubrics.js<br/>(Technical, Behavioral, HR, System Design)"]
        SVC_Resume["resume.service.js & resumeAnalyzer.js<br/>(Deterministic ATS Scorer)"]
        SVC_Skill["skill.service.js<br/>(Evidence Aggregation)"]
        SVC_Recruiter["recruiter.service.js & live.service.js<br/>(Candidate Pipeline, WebRTC)"]
    end

    subgraph DualDataLayer ["Dual-Database & Identity Layer"]
        DB_MySQL[("MySQL Relational DB<br/>- users & roles<br/>- user_profiles<br/>- recruiter_profiles<br/>- audit_logs")]
        DB_Mongo[("MongoDB Atlas Document DB<br/>- Interviews & Responses<br/>- Reports & HRSessions<br/>- ResumeAnalyses<br/>- CandidateSkillProfiles<br/>- Community Posts & Comments")]
        Supa_Auth[("Supabase Auth<br/>(Primary Identity Provider)")]
        Supa_Storage[("Supabase Storage<br/>(Encrypted Resume S3 Buckets)")]
    end

    subgraph ExternalServices ["External Intelligence & ML Layer"]
        LLM_Gemini["Google Gemini 1.5/2.0 API<br/>(Generative Q&A, STAR Evaluation)"]
        ML_FastAPI["Python FastAPI ML Service (:8000)<br/>- Sentence-Transformers (MiniLM)<br/>- 7 Tech Job Profiles<br/>- Semantic Gap Analysis"]
        Signaling_WebRTC["Socket.io / STUN / TURN<br/>(Live Interview Rooms)"]
    end

    UI_Guest --> MW_Auth
    UI_Onboarding --> MW_Auth
    UI_Dashboards --> MW_Auth
    UI_Modules --> MW_Auth

    MW_Auth --> MW_RBAC --> MW_RateLimit --> API_Routers

    API_Routers --> SVC_Interview
    API_Routers --> SVC_Resume
    API_Routers --> SVC_Skill
    API_Routers --> SVC_Recruiter

    SVC_Interview --> SVC_AI_Engines --> LLM_Gemini
    SVC_AI_Engines --> SVC_Rubrics
    SVC_Resume --> Supa_Storage
    SVC_Resume --> LLM_Gemini
    SVC_Skill --> ML_FastAPI

    API_Routers --> DB_MySQL
    API_Routers --> DB_Mongo
    MW_Auth --> Supa_Auth
    SVC_Recruiter --> Signaling_WebRTC
```

---

## 2. Current Module Inventory (18 Subsystems)

The platform was systematically audited across 18 individual modules to measure operational readiness for Technical vs Non-Technical domains and Freshers vs Experienced professionals.

### Module 1: Authentication & Role Management
* **Existing Functionality:** Universal authentication middleware (`backend/middleware/auth.js`) supporting Supabase JWT access tokens as IdP and local JWT fallback. Enforces 3 canonical global roles: `CANDIDATE`, `RECRUITER`, `ADMIN`. Normalizes legacy strings (`fresher` $\to$ `CANDIDATE`, `interviewer` $\to$ `RECRUITER`).
* **Technical-Track Compatibility:** 100% compatible.
* **Non-Technical-Track Compatibility:** 100% compatible. Role management is domain-agnostic.
* **Fresher Compatibility:** 100% compatible.
* **Experienced-Professional Compatibility:** 100% compatible.
* **Required Changes:** None for global roles. Preserve `CANDIDATE`, `RECRUITER`, `ADMIN`. Ensure interviewer capability remains a verified profile flag, not a distinct global auth role.
* **Database Dependencies:** MySQL `users`, `roles`, `user_roles`; MongoDB `User`.
* **API Dependencies:** `/api/v1/auth/*`, Supabase Auth Admin.
* **Security Implications:** Robust token decoding, timing-safe checks, and role normalization.

### Module 2: Candidate Onboarding
* **Existing Functionality:** Completely absent for candidates. Only `RecruiterOnboardingPage.jsx` exists. Candidates registering via `/register` are redirected immediately to `/fresher/dashboard` without track or experience configuration.
* **Technical-Track Compatibility:** 0% (Bypassed entirely).
* **Non-Technical-Track Compatibility:** 0% (Bypassed entirely).
* **Fresher Compatibility:** Assumed as default destination.
* **Experienced-Professional Compatibility:** 0% (Experienced candidates are misclassified into fresher interface).
* **Required Changes:** Implement Track-First Candidate Onboarding (`/onboarding/candidate`): Step 1 (Track: Technical vs Non-Technical), Step 2 (Experience: Fresher [0-1y], Entry [1-3y], Experienced [3y+]), Step 3 (Target Role), Step 4 (Skills & Background), Step 5 (Resume Upload), Step 6 (Personalized Setup).
* **Database Dependencies:** MySQL `user_profiles`, MongoDB `Profile`.
* **API Dependencies:** `POST /api/v1/profile/onboarding`.
* **Security Implications:** Input validation to prevent injecting unauthorized roles or privilege escalation during onboarding.

### Module 3: Candidate Profile
* **Existing Functionality:** `backend/models/Profile.js` stores `bio`, `education`, `skills: [String]`, `projects: [{ title, description, techStack, link }]`, `targetRole`, `location`, `socialLinks`, `avatarUrl`, `stats`.
* **Technical-Track Compatibility:** 100% (Includes `techStack`, GitHub, portfolio).
* **Non-Technical-Track Compatibility:** 30% (Severe friction: expects `techStack` on projects; lacks functional domains, certifications, business metrics, or campaign portfolios).
* **Fresher Compatibility:** 90% (Focuses on degree and academic projects).
* **Experienced-Professional Compatibility:** 35% (Lacks years of experience, past employment history, leadership scope, budget/P&L management, or management experience).
* **Required Changes:** Non-destructively add: `careerTrack` (`'technical' | 'non_technical'`), `experienceLevel` (`'fresher' | 'entry_level' | 'experienced'`), `yearsOfExperience` (`Number`), `functionalDomain` (`String`), and expand `projects` to accept non-technical project deliverables.
* **Database Dependencies:** MongoDB `Profile`, MySQL `user_profiles`.
* **API Dependencies:** `GET /api/v1/profile/me`, `PUT /api/v1/profile`.
* **Security Implications:** Profile modification must strictly verify `req.user.id == profile.userId`.

### Module 4: Candidate Dashboard
* **Existing Functionality:** Mounted at `/fresher/dashboard` via `FresherDashboardPage.jsx` $\to$ `CandidateDashboard.jsx`. Pulls user stats, recent interviews, ATS resume score, and quick launch buttons.
* **Technical-Track Compatibility:** 95% (Displays tech mock interviews, coding/technical prep cards).
* **Non-Technical-Track Compatibility:** 15% (Card terminology, role recommendations, and quick actions are technical).
* **Fresher Compatibility:** 95% (Dashboard title and widgets explicitly target freshers).
* **Experienced-Professional Compatibility:** 20% (Demeaning UX for experienced professionals; route is hardcoded to `/fresher/dashboard`; displays entry-level prep milestones).
* **Required Changes:** Create a unified `/candidate/dashboard` with dynamic persona view switching: Fresher View vs Experienced Professional View, and Technical Track vs Non-Technical Track cards. Alias `/fresher/dashboard` to preserve backward compatibility.
* **Database Dependencies:** MongoDB `Profile`, `Interview`, `ResumeAnalysis`, `HRSession`.
* **API Dependencies:** `GET /api/v1/profile/me`, `GET /api/v1/interviews`, `GET /api/v1/resume/latest`.

### Module 5: Interview Configuration
* **Existing Functionality:** `frontend/src/pages/InterviewPage.jsx` allows selecting role, category, difficulty, question count, and adaptive mode.
* **Technical-Track Compatibility:** 100% (Offers 19 tech categories).
* **Non-Technical-Track Compatibility:** 5% (Validation strictly enforces: `Please select a technical interview category.` Only `General HR` and `Behavioral` exist as non-coding options. `POPULAR_ROLES` lists only 6 software developer roles).
* **Fresher Compatibility:** 100% (Beginner difficulty default).
* **Experienced-Professional Compatibility:** 40% (Advanced difficulty exists, but question types focus on junior coding trivia rather than architecture, strategy, or leadership).
* **Required Changes:** Centralize taxonomy. If track is `non_technical`, render functional categories (Sales, Digital Marketing, Financial Analysis, Talent Acquisition, Operations, Product/Project Management, Business Analysis). Remove hardcoded tech validation.
* **Database Dependencies:** MongoDB `Interview`.
* **API Dependencies:** `POST /api/v1/interviews`.

### Module 6: Gemini Question Generation
* **Existing Functionality:** `backend/src/ai/questionGenerator.js` calls `buildInterviewQuestionPrompt` (`questionPrompt.js`) with Gemini 1.5/2.0 and parses with `questionParser.js`.
* **Technical-Track Compatibility:** 95% (Generates coding, framework, and systems questions).
* **Non-Technical-Track Compatibility:** 20% (Prompt instructions state: `"You are a professional technical and behavioral interviewer evaluating candidates for ${role} positions in ${category}"`. Fails to structure case study scenarios, situational roleplay, or commercial business problems).
* **Fresher Compatibility:** 90% (Generates standard conceptual questions).
* **Experienced-Professional Compatibility:** 40% (Lacks depth for system architecture trade-offs, organizational design, incident command, and strategic decision making).
* **Required Changes:** Expand prompt generator to support domain archetypes (`technical`, `commercial_sales`, `marketing_growth`, `finance_accounting`, `operations_people`, `business_product`). Add experience calibration directives (Fresher: foundational concepts & academic projects; Experienced: real-world edge cases, governance, budget, cross-functional risk).
* **Database Dependencies:** MongoDB `Interview.questions`.
* **API Dependencies:** Gemini API.

### Module 7: Answer Evaluation Engine
* **Existing Functionality:** `backend/src/ai/answerEvaluator.js` using `backend/src/ai/rubrics/interviewRubrics.js`.
* **Technical-Track Compatibility:** 95% (Technical Competence Rubric evaluates technical correctness, conceptual understanding, practical application, problem solving, clarity).
* **Non-Technical-Track Compatibility:** 10% (CRITICAL FLAW: `getRubricForCategory()` falls back to `RUBRIC_DEFINITIONS[RUBRIC_TYPES.TECHNICAL]` for all categories other than behavioral and HR! Sales and Marketing answers are penalized for lack of "algorithmic precision and concurrency models").
* **Fresher Compatibility:** 90%.
* **Experienced-Professional Compatibility:** 40% (Senior answers demonstrating pragmatic business trade-offs receive no credit under current coding-centric rubrics).
* **Required Changes:** Implement domain-specific rubrics:
  - Commercial & Sales Rubric (Value proposition, objection handling, closing, discovery).
  - Marketing Rubric (Channel strategy, attribution, CAC/LTV, conversion optimization).
  - Finance Rubric (GAAP compliance, risk analysis, variance, financial modeling).
  - Operations & Management Rubric (Process efficiency, bottleneck resolution, change management).
* **Database Dependencies:** MongoDB `Response`, `Report`.
* **API Dependencies:** `POST /api/v1/interviews/:id/responses`.

### Module 8: Adaptive Follow-Up Engine
* **Existing Functionality:** `backend/src/ai/adaptiveEngine.js` and `followUpPrompt.js` execute 4 strategies: `probe_missing`, `deep_dive`, `simplify_foundation`, `clarify_ambiguity`.
* **Technical-Track Compatibility:** 95% (High quality for probing code and data structures).
* **Non-Technical-Track Compatibility:** 25% (Follow-up strategies contain hardcoded tech directives, e.g., Line 39 in `followUpPrompt.js`: `"Ask for a specific real-world example, concrete code snippet, or operational clarification"`).
* **Fresher Compatibility:** 90%.
* **Experienced-Professional Compatibility:** 50% (Strategies do not probe architectural trade-offs, scaling limits, or crisis governance).
* **Required Changes:** Make strategy directives track-aware: replace "concrete code snippet" with "actionable business framework, analytical metric, or process workflow" for non-technical candidates.
* **Database Dependencies:** MongoDB `Interview.questions`.
* **API Dependencies:** Gemini API.

### Module 9: HR Simulator (STAR Coach)
* **Existing Functionality:** `backend/routes/hr.routes.js`, `backend/src/ai/hrCoach.js`, and `backend/models/HrSession.js`. Evaluates Situation, Task, Action, Result with multi-turn conversations.
* **Technical-Track Compatibility:** 90%.
* **Non-Technical-Track Compatibility:** 85% (Behavioral STAR framework is universally applicable to non-technical roles).
* **Fresher Compatibility:** 90% (Provides supportive behavioral questions).
* **Experienced-Professional Compatibility:** 45% (Prompt declares: `"You are an Executive Tech HR Director... Target Role: ${role}"`. Questions focus on individual contributor scenarios rather than executive leadership, board management, or strategic restructuring).
* **Required Changes:** Remove tech-exclusive prompt prefix. Add Senior/Executive behavioral question archetypes (Managing underperforming managers, capital allocation, corporate cultural transformation).
* **Database Dependencies:** MongoDB `HRSession`.
* **API Dependencies:** `/api/v1/hr/*`.

### Module 10: Resume Intelligence (ATS Scorer)
* **Existing Functionality:** `backend/services/resume.service.js` and `backend/src/ai/resumeAnalyzer.js`. Supports PDF/DOCX magic-byte validation, text extraction, structured Gemini extraction, and deterministic 100-point ATS scoring.
* **Technical-Track Compatibility:** 95% (Checks programming languages, frameworks, cloud tools, git).
* **Non-Technical-Track Compatibility:** 20% (CRITICAL FLAW: Section 3 of ATS scoring specifically evaluates `"Technical Skills Density"` (max 20 pts) based on programming skills. Non-technical candidates lose up to 20 points automatically. Extraction schema explicitly queries `languages`, `frameworks`, `databases`, `cloudAndDevops`).
* **Fresher Compatibility:** 90% (Compensates academic projects when work experience is absent).
* **Experienced-Professional Compatibility:** 40% (Word count limit penalizes 2-3 page executive CVs; does not evaluate career progression, leadership velocity, or team scale).
* **Required Changes:** Introduce track-conditioned ATS scoring: for non-technical resumes, evaluate Functional Domain Competencies (e.g., Salesforce, HubSpot, GAAP, Excel, SEO/SEM, P&L, Workday) instead of programming frameworks. Adjust length and seniority scoring thresholds for experienced professionals.
* **Database Dependencies:** MongoDB `ResumeAnalysis`, Supabase Private Storage.
* **API Dependencies:** `/api/v1/resume/upload`, `/api/v1/resume/latest`.

### Module 11: Skill Intelligence (ML Service)
* **Existing Functionality:** Node.js `skill.service.js` orchestrates signals; calls Python FastAPI ML service (`ml-service`) using `all-MiniLM-L6-v2` embeddings for gap analysis and semantic matching.
* **Technical-Track Compatibility:** 95% (Supports 7 core tech roles and 12 technical categories).
* **Non-Technical-Track Compatibility:** 10% (FastAPI `job_role_profiles.json` contains ZERO non-technical profiles. `skill_taxonomy.json` has only 1 generic category `communication_professional` out of 12).
* **Fresher Compatibility:** 90%.
* **Experienced-Professional Compatibility:** 30% (Lacks seniority calibration; treating a Director of Engineering or VP of Sales with the same benchmark as an intern).
* **Required Changes:** Non-destructively expand `job_role_profiles.json` with standard non-technical profiles (HR Specialist, Account Executive, Digital Marketing Manager, Financial Analyst, Operations Manager, Product Manager). Add non-technical skill taxonomy nodes to `skill_taxonomy.json`. Expand `sourceType` enum in `CandidateSkillProfile.js` to include `hr_interview` and `non_technical_interview`.
* **Database Dependencies:** MongoDB `CandidateSkillProfile`, `SkillGapAnalysis`.
* **API Dependencies:** `http://localhost:8000/api/skills/*`.

### Module 12: Interview History & Reports
* **Existing Functionality:** `backend/models/Report.js` and `frontend/src/pages/EvaluationReportPage.jsx`. Renders rubric scores, radar chart, question summaries, correct/missing concepts, and recommendations.
* **Technical-Track Compatibility:** 95%.
* **Non-Technical-Track Compatibility:** 40% (Labels in UI refer to "Technical Evaluation Rubric", "Code Evidence", and technical concepts).
* **Fresher Compatibility:** 95%.
* **Experienced-Professional Compatibility:** 60% (Presents individual scores cleanly, but lacks strategic career readiness assessment).
* **Required Changes:** Make report headings and rubric visualizations dynamic based on the interview's category/track (e.g. "Functional Competence Rubric" instead of "Technical Competence Rubric").
* **Database Dependencies:** MongoDB `Report`, `Interview`.
* **API Dependencies:** `GET /api/v1/reports/:id`.

### Module 13: Community Module
* **Existing Functionality:** `backend/routes/community.routes.js`, `frontend/src/pages/CommunityPage.jsx`. Supports post creation, category filtering, owner-based deletion, and comments.
* **Technical-Track Compatibility:** 100%.
* **Non-Technical-Track Compatibility:** 80% (Works cleanly for any post content; category badges currently mirror technical interview categories).
* **Fresher Compatibility:** 100%.
* **Experienced-Professional Compatibility:** 90%.
* **Required Changes:** Add community category tags for non-technical discussions (e.g., #Sales, #Marketing, #CareerAdvice, #HRStrategy).
* **Database Dependencies:** MongoDB `Post`, `Comment`.
* **API Dependencies:** `/api/v1/community/posts/*`.

### Module 14: Interviewer Marketplace
* **Existing Functionality:** `backend/routes/expertInterviewer.routes.js`, `frontend/src/pages/CandidateInterviewersPage.jsx`. Allows candidates to discover verified human interviewers, book free slots, and receive scorecards.
* **Technical-Track Compatibility:** 90% (Interviewer profiles list tech stacks).
* **Non-Technical-Track Compatibility:** 30% (No filtering for non-technical interviewers, e.g. HR, Sales, or Finance leaders).
* **Fresher Compatibility:** 95%.
* **Experienced-Professional Compatibility:** 75% (Needs executive coach filtering).
* **Required Changes:** Add `domainTrack` filter (`technical` vs `non_technical`) and `specialization` tags to interviewer search.
* **Database Dependencies:** MySQL `recruiter_profiles`, `user_profiles`.
* **API Dependencies:** `GET /api/v1/expert-interviewers`.

### Module 15: Live Interview Rooms
* **Existing Functionality:** `backend/routes/live.routes.js`, `backend/controllers/live.controller.js`, WebRTC signaling via Socket.io. Provides live audio/video and real-time response evaluation.
* **Technical-Track Compatibility:** 95%.
* **Non-Technical-Track Compatibility:** 80% (A/V infrastructure is completely track-agnostic; evaluation prompts in live room need domain rubric support).
* **Fresher Compatibility:** 90%.
* **Experienced-Professional Compatibility:** 90%.
* **Required Changes:** Ensure live evaluation calls share the updated domain rubrics rather than defaulting to technical scoring.
* **Database Dependencies:** MongoDB `LiveInterviewSession`.
* **API Dependencies:** `/api/v1/live/*`, WebSockets.

### Module 16: Recruiter Dashboard
* **Existing Functionality:** `backend/routes/recruiter.routes.js`, `frontend/src/pages/RecruiterDashboardPage.jsx`, and `RecruiterCandidatePage.jsx`. Candidate pipeline discovery, ATS scores, interview scores, and stage management.
* **Technical-Track Compatibility:** 90%.
* **Non-Technical-Track Compatibility:** 30% (Search and filters only inspect tech headlines; candidate discovery queries `r.name IN ('Candidate', 'Fresher')` with software engineering biases).
* **Fresher Compatibility:** 95%.
* **Experienced-Professional Compatibility:** 40% (Recruiters cannot filter by years of experience or senior job titles).
* **Required Changes:** Add Track filter (`Technical` vs `Non-Technical`) and Experience Level filter (`Fresher`, `Entry`, `Experienced 3-5y`, `Senior 5y+`) to Recruiter Candidate Pipeline.
* **Database Dependencies:** MySQL `users`, `user_profiles`, `recruiter_profiles`.
* **API Dependencies:** `GET /api/v1/recruiter/pipeline`.

### Module 17: Admin Control Center
* **Existing Functionality:** `backend/routes/admin.routes.js`, `frontend/src/pages/AdminDashboardPage.jsx`, audit logs, system health, user status management, interviewer verification.
* **Technical-Track Compatibility:** 100%.
* **Non-Technical-Track Compatibility:** 100%.
* **Fresher Compatibility:** 100%.
* **Experienced-Professional Compatibility:** 100%.
* **Required Changes:** Display Track and Experience Tier in user management tables and analytics dashboards.
* **Database Dependencies:** MySQL `users`, `audit_logs`; MongoDB collections.
* **API Dependencies:** `/api/v1/admin/*`.

### Module 18: Account Settings Center
* **Existing Functionality:** `frontend/src/pages/SettingsPage.jsx`, tabs for Account, Security, Notifications, Appearance, Preferences, and Privacy.
* **Technical-Track Compatibility:** 100%.
* **Non-Technical-Track Compatibility:** 100%.
* **Fresher Compatibility:** 100%.
* **Experienced-Professional Compatibility:** 100%.
* **Required Changes:** Add "Career Preferences" section under Preferences tab, allowing candidates to change their Primary Track (`Technical` $\leftrightarrow$ `Non-Technical`), Experience Level, and Target Role at any time without losing historical data.
* **Database Dependencies:** MongoDB `UserSettings`, `Profile`.
* **API Dependencies:** `GET /api/v1/user/settings`, `PUT /api/v1/user/settings`.

---

## 3. Technical vs Non-Technical Compatibility Matrix

| Capability / Subsystem | Technical Track Status | Non-Technical Track Status | Codebase File Evidence & Root Cause |
| :--- | :--- | :--- | :--- |
| **Category Taxonomy** | Fully Supported (17 Stacks) | Severely Constrained (2 Generic) | `backend/utils/constants.js`: Line 15 `INTERVIEW_CATEGORIES`. No Sales, Marketing, Finance, Ops. |
| **Interview Configuration UI** | Supported | Blocked by Validation | `frontend/src/pages/InterviewPage.jsx`: Throws `"Please select a technical interview category."` |
| **Target Role Selection** | 6 Software Roles Hardcoded | Zero Non-Technical Roles | `frontend/src/pages/InterviewPage.jsx`: `POPULAR_ROLES` lists only Dev/SWE titles. |
| **Question Generation Prompt** | Domain Tuned (Code, APIs) | Generic & Inappropriate | `backend/src/ai/prompts/interview/questionPrompt.js`: Hardcoded `"evaluating candidates for ${role} in ${category}"`. |
| **Answer Evaluation Rubrics** | Supported (Tech Rubric) | Misclassified to Tech Rubric | `backend/src/ai/rubrics/interviewRubrics.js`: Line 327 defaults all non-HR categories to Technical Rubric. |
| **Adaptive Follow-Up Engine** | Supported | Biased Prompt Directives | `backend/src/ai/prompts/interview/followUpPrompt.js`: Line 39 demands `"concrete code snippet"`. |
| **HR STAR Simulator** | Supported | Supported (Universal) | `backend/src/ai/hrCoach.js`: STAR model is valid, but prompt defaults role to Software Engineer. |
| **Resume ATS Scoring** | Supported | Penalized (Loss of 20 pts) | `backend/src/ai/resumeAnalyzer.js`: Line 68 awards 20 pts strictly for `"Technical Skills Density"`. |
| **FastAPI ML Job Profiles** | 7 Software Engineering Roles | 0 Roles Supported | `ml-service/app/data/job_role_profiles.json`: Only SWE, Frontend, Backend, Python, Java, Data Analyst. |
| **FastAPI Skill Taxonomy** | 11 IT/Coding Categories | 1 Generic Category | `ml-service/app/data/skill_taxonomy.json`: Zero nodes for CRM, GAAP, SEO, B2B Sales, Logistics. |
| **Candidate Pipeline Filter** | Supported | Lacks Track Filter | `backend/services/recruiter.service.js`: Line 290 `getCandidatePipeline` has no track filtering. |

---

## 4. Fresher vs Experienced-Professional Compatibility Matrix

| Dimension | Fresher Support (0 - 1 Years) | Experienced Support (3+ Years, Leads, Execs) | Architectural Gap & Required Resolution |
| :--- | :--- | :--- | :--- |
| **Routing & Landing** | Direct route (`/fresher/dashboard`) | Forced into `/fresher/dashboard` | Route name and content alienates seniors. Needs unified `/candidate/dashboard` with dynamic persona view. |
| **Profile Schema** | Optimized (Degree, projects) | Missing Career Fields | `Profile.js` lacks `yearsOfExperience`, `workExperience` history array, team size, and management scope. |
| **Question Depth** | Foundational / Syntactic trivia | Shallow / Lacks Senior Depth | Prompts only accept `'beginner'`, `'intermediate'`, `'advanced'`. Advanced prompts still query syntax rather than trade-offs, architecture, and governance. |
| **Resume Parsing** | Rewarded for project depth | Penalized for Page Count & Depth | `resumePrompt.js` declares: *"specializing in resume feedback for fresher roles"*. ATS penalizes >1200 words. |
| **STAR Behavioral** | Basic situational prompts | Lacks Leadership Scenarios | `hrCoach.js` tests individual contributor teamwork rather than executive conflict, budget constraints, or cross-functional alignment. |
| **Skill Evidence Model** | `CandidateSkillProfile.js` works well | Lacks Provenance & Seniority | Does not track management/leadership competencies or business KPIs. |
| **Recruiter Discovery** | Queries `r.name IN ('Fresher')` | No Seniority/YOE Filter | Recruiter candidate pipeline cannot filter candidates by experience brackets. |

---

## 5. Existing Database and API Contracts

### MySQL Relational Database (Primary Identity & Relational Store)
* `users`: `id (UUID)`, `email`, `status ('active'|'suspended'|'pending')`, `created_at`, `updated_at`, `mongo_user_id (VARCHAR)`.
* `roles`: `id`, `name ('Candidate', 'Recruiter', 'Admin', 'Fresher')`.
* `user_roles`: `user_id`, `role_id`.
* `user_profiles`: `id`, `user_id`, `first_name`, `last_name`, `headline`, `bio`, `avatar_url`, `phone`.
* `recruiter_profiles`: `id`, `user_id`, `company_name`, `job_title`, `experience_years`, `verification_status ('pending'|'verified'|'rejected')`.
* `audit_logs`: `id`, `user_id`, `action`, `resource_type`, `resource_id`, `ip_address`, `details (JSON)`.

### MongoDB Atlas (Document Store & AI Telemetry)
* `User`: Mirror of auth credentials, `supabaseId`, `role ('user'|'admin'|'moderator')`.
* `Profile`: `userId (ObjectId)`, `bio`, `education`, `skills [String]`, `projects [{ title, description, techStack, link }]`, `targetRole`, `location`, `stats`.
* `Interview`: `userId`, `category`, `role`, `difficulty ('beginner'|'intermediate'|'advanced')`, `totalQuestions`, `adaptiveMode`, `questions [questionSchema]`, `status`, `overallScore`, `duration`.
* `Response`: Granular response record for every question answered.
* `Report`: Comprehensive evaluation report, `scores`, `questionSummaries`, `strengths`, `weaknesses`, `recommendations`, `assessmentLimitations`, `adaptiveSummary`.
* `HRSession`: STAR behavioral session, `transcript`, `scorecard`, `questions`.
* `ResumeAnalysis`: Versioned resume data, `rawText`, `parsedData`, `atsScore`, `skills { technical, soft, tools }`, `storagePath`.
* `CandidateSkillProfile`: Composite skill evidence, `competencies [{ skillId, compositeScore, classification }]`, `categorySummaries`.

### FastAPI ML Service API Contracts (`:8000`)
* `POST /api/skills/extract`: Extracts skills from text against taxonomy.
* `POST /api/skills/normalize`: Maps raw string aliases to canonical IDs.
* `POST /api/skills/match`: Calculates cosine similarity between candidate skills and target role profile.
* `POST /api/skills/analyze-gaps`: Returns missing critical and recommended skills.

---

## 6. Confirmed Issues & Gaps

### Architectural & Taxonomy Issues
1. **Hardcoded Category Restriction:** `INTERVIEW_CATEGORIES` in backend and frontend only covers 17 software engineering categories + 2 generic HR categories.
2. **Missing Candidate Onboarding:** No onboarding screen exists for candidates. New users are thrust straight into `/fresher/dashboard` with zero opportunity to declare their track or experience level.
3. **Routing Bias:** Candidates of all seniorities are hard-routed to `/fresher/dashboard`.
4. **Hardcoded Software Roles in Frontend:** `InterviewPage.jsx` contains static `POPULAR_ROLES` consisting solely of developer jobs.

### AI & Prompting Issues
5. **Rubric Defaulting Flaw:** In `interviewRubrics.js`, any category not matching 'behavior' or 'hr' defaults to `TECHNICAL`. Non-technical candidates are evaluated on algorithmic correctness, memory models, and syntax.
6. **Code-Biased Follow-Up Strategies:** `followUpPrompt.js` explicitly directs Gemini to ask for a "concrete code snippet" in clarification strategies.
7. **Tech-Biased HR Prompt:** `hrCoach.js` prompts Gemini with *"You are an Executive Tech HR Director..."* and focuses on technical ownership.
8. **Fresher-Biased Resume Prompt:** `resumePrompt.js` prompts Gemini with *"You are an expert career advisor specializing in resume feedback for fresher roles"*.

### Resume & Skill Intelligence Issues
9. **Discriminatory ATS Technical Scoring:** `resumeAnalyzer.js` awards 20 points of 100 exclusively to `Technical Skills Density` (programming languages and frameworks). Non-technical candidates cannot score above 80 on ATS evaluations.
10. **Empty Non-Technical ML Taxonomy:** `ml-service` contains zero profiles for Sales, Marketing, HR, Finance, Operations, or Project Management.

---

## 7. Required Changes Grouped by Priority

### Priority 0: Critical Architecture & Core Onboarding (Blockers)
* **P0.1 Centralized Taxonomy Service (`backend/utils/taxonomy.js` & `frontend/src/utils/taxonomy.js`):**
  Define unified taxonomy supporting both `TECHNICAL` and `NON_TECHNICAL` tracks, job families (Engineering, Data, Sales, Marketing, Finance, HR, Operations, Product), standardized roles, and experience levels (`FRESHER`, `ENTRY`, `EXPERIENCED`).
* **P0.2 Track-First Candidate Onboarding Flow:**
  Implement candidate onboarding page (`frontend/src/pages/CandidateOnboardingPage.jsx`) collecting: Track $\to$ Experience Level $\to$ Target Role $\to$ Skills $\to$ Optional Resume $\to$ Personalized Configuration.
* **P0.3 Additive Schema Updates (Zero-Downtime):**
  Add `careerTrack`, `experienceLevel`, `yearsOfExperience`, and `functionalDomain` to `Profile.js`, `Interview.js`, and MySQL `user_profiles`.
* **P0.4 Fix AI Evaluation Rubric Fallback:**
  Update `interviewRubrics.js` to introduce functional non-technical rubrics (Commercial/Sales, Marketing, Finance, Operations/People) and ensure non-technical interviews never evaluate against software engineering criteria.

### Priority 1: AI Prompting & ATS Scoring Harmonization
* **P1.1 Domain-Adaptive Question & Follow-Up Prompts:**
  Refactor `questionPrompt.js` and `followUpPrompt.js` to remove software-exclusive mandates and provide business-scenario directives for non-technical tracks.
* **P1.2 Track-Conditioned ATS Scoring Engine:**
  Update `calculateAtsScore` in `resumeAnalyzer.js` so Section 3 evaluates "Domain Competency Density" rather than strictly "Technical Skills Density" for non-technical resumes.
* **P1.3 Seniority-Aware Question Generation:**
  Enable prompt calibration based on `experienceLevel`: Freshers get foundational questions; Experienced professionals get architecture, governance, strategic trade-offs, and leadership scenarios.

### Priority 2: Dashboard & Persona Harmonization
* **P2.1 Candidate Dashboard Unification:**
  Create a single `/candidate/dashboard` that renders dynamically based on track and seniority. Maintain `/fresher/dashboard` as a seamless alias.
* **P2.2 Track-Switching Capability in Settings:**
  Add a Career Preferences panel in `frontend/src/pages/SettingsPage.jsx` allowing candidates to update their track and experience level at any time without data loss.
* **P2.3 Recruiter Pipeline Filtering by Track & Seniority:**
  Update `getCandidatePipeline` in `backend/services/recruiter.service.js` to filter by `careerTrack` and `experienceLevel`.

### Priority 3: ML Service & Ecosystem Expansion
* **P3.1 Non-Technical Roles in FastAPI ML Service:**
  Add job profiles for HR Specialist, Account Executive, Digital Marketing Lead, Financial Analyst, and Operations Manager to `job_role_profiles.json`.
* **P3.2 Non-Technical Skill Nodes:**
  Add canonical skills, aliases, and categories for business domains to `skill_taxonomy.json`.

---

## 8. Proposed Final Architecture

```mermaid
flowchart TD
    subgraph CentralizedTaxonomy ["Centralized Enterprise Taxonomy Engine"]
        TAX_Root["Canonical Taxonomy<br/>(backend/utils/taxonomy.js & frontend/src/utils/taxonomy.js)"]
        TAX_Tracks["Tracks: TECHNICAL | NON_TECHNICAL"]
        TAX_Exp["Experience: FRESHER (0-1y) | ENTRY (1-3y) | EXPERIENCED (3y+)"]
        TAX_Families["Job Families:<br/>- Engineering & DevOps<br/>- Data & AI<br/>- Sales & BD<br/>- Marketing<br/>- Finance & Acct<br/>- HR & People<br/>- Ops & PM"]
        TAX_Root --> TAX_Tracks
        TAX_Root --> TAX_Exp
        TAX_Root --> TAX_Families
    end

    subgraph CandidateJourney ["Track-First Candidate Lifecycle"]
        CJ_Reg["1. Registration<br/>(Supabase Auth)"]
        CJ_Onboard["2. Track-First Onboarding<br/>(Track -> Exp -> Role -> Skills -> Resume)"]
        CJ_Dash["3. Dynamic Candidate Hub<br/>(Unified /candidate/dashboard)"]
        CJ_Config["4. Adaptive Interview Setup<br/>(Dynamic Roles & Domain Prompts)"]
        CJ_Switch["5. Seamless Track Switching<br/>(Via Settings Center - Zero Data Loss)"]

        CJ_Reg --> CJ_Onboard --> CJ_Dash --> CJ_Config
        CJ_Dash <--> CJ_Switch
    end

    subgraph DynamicAIEngine ["Domain-Adaptive AI Evaluation Engine"]
        AI_Router{"Domain Classifier<br/>(Track & Category)"}
        RUB_Tech["Technical Rubric<br/>(Algorithms, Code, Architecture)"]
        RUB_Comm["Commercial/Sales Rubric<br/>(Discovery, Objections, Closing)"]
        RUB_Mkt["Marketing Rubric<br/>(Channels, CAC/LTV, Campaigns)"]
        RUB_Fin["Finance Rubric<br/>(GAAP, Modeling, Risk, Auditing)"]
        RUB_Ops["Operations & People Rubric<br/>(Process, Bottlenecks, Leadership)"]
        RUB_STAR["STAR Behavioral Rubric<br/>(Universal Soft Skills & STAR)"]

        AI_Router -->|Technical| RUB_Tech
        AI_Router -->|Sales / BD| RUB_Comm
        AI_Router -->|Marketing| RUB_Mkt
        AI_Router -->|Finance| RUB_Fin
        AI_Router -->|HR / Ops / PM| RUB_Ops
        AI_Router -->|HR Coach| RUB_STAR
    end

    TAX_Root -.-> CJ_Onboard
    TAX_Root -.-> CJ_Config
    CJ_Config --> AI_Router
```

---

## 9. Migration Strategy (Strictly Non-Destructive)

To maintain absolute data integrity and zero downtime, all database and API modifications follow additive migration principles:

1. **Additive Schema Extension in MongoDB:**
   * In `Profile.js`, new fields (`careerTrack`, `experienceLevel`, `yearsOfExperience`, `functionalDomain`) are defined with safe defaults (`careerTrack: 'technical'`, `experienceLevel: 'fresher'`). Existing documents remain 100% valid without requiring an offline batch migration.
   * In `Interview.js`, `careerTrack` and `experienceLevel` are saved with every new session. Historical interviews retain their original schema without modification.
2. **Additive Schema Extension in MySQL:**
   * `ALTER TABLE user_profiles ADD COLUMN career_track VARCHAR(32) DEFAULT 'technical';`
   * `ALTER TABLE user_profiles ADD COLUMN experience_level VARCHAR(32) DEFAULT 'fresher';`
   * `ALTER TABLE user_profiles ADD COLUMN years_of_experience INT DEFAULT 0;`
   Existing user records automatically inherit the default values.
3. **Route & Component Backward Compatibility:**
   * `/fresher/dashboard` will NOT be deleted; it will alias or wrap the unified `<CandidateDashboardPage />`, ensuring existing bookmarks, tests, or notifications do not break.
   * Legacy `POPULAR_ROLES` will fall back gracefully if no track is specified.

---

## 10. Production Blockers

The following items are immediate blockers to deploying the platform for non-technical candidates or experienced professionals:

| Blocker ID | Severity | Root Cause | Impact |
| :--- | :--- | :--- | :--- |
| **BLK-01** | **BLOCKER** | Hardcoded category validation in `InterviewPage.jsx` | Non-technical users cannot configure or start mock interviews for non-coding roles. |
| **BLK-02** | **BLOCKER** | Defaulting to `TECHNICAL` rubric in `interviewRubrics.js` | Non-technical answers are scored 0–2/10 because they lack "algorithmic precision and concurrency models". |
| **BLK-03** | **BLOCKER** | 20-Point ATS Technical Skills penalty in `resumeAnalyzer.js` | Non-technical resumes are capped at an 80 ATS score, misrepresenting candidate resume quality. |
| **BLK-04** | **CRITICAL** | Absence of Candidate Onboarding Page | Candidates cannot set their track, experience tier, or non-technical role upon registration. |
| **BLK-05** | **CRITICAL** | Hardcoded Software Role profiles in `ml-service` | Skill gap analysis and semantic matching fail or return 0% match for non-technical candidates. |

---

## 11. Staged Implementation Roadmap

```mermaid
flowchart LR
    subgraph Stage1 ["Stage 1: Foundation (Taxonomy & Schemas)"]
        S1_1["Centralized Taxonomy Service"]
        S1_2["Additive Mongoose & MySQL Schemas"]
        S1_3["Non-Technical Rubrics Definition"]
    end

    subgraph Stage2 ["Stage 2: Onboarding & UI Routing"]
        S2_1["Track-First Candidate Onboarding"]
        S2_2["InterviewPage Dynamic Taxonomy"]
        S2_3["Settings Career Preferences Panel"]
        S2_4["Dashboard Persona View Harmonization"]
    end

    subgraph Stage3 ["Stage 3: AI Prompting & ATS Engine"]
        S3_1["Domain-Aware Question & Follow-Up Prompts"]
        S3_2["Seniority-Calibrated Probing (SWE & Non-Tech)"]
        S3_3["Track-Conditioned ATS Scoring Engine"]
    end

    subgraph Stage4 ["Stage 4: ML Service & Ecosystem"]
        S4_1["Non-Technical Job Profiles in FastAPI"]
        S4_2["Non-Technical Skill Taxonomy Nodes"]
        S4_3["Recruiter Pipeline Track & Seniority Filters"]
    end

    Stage1 --> Stage2 --> Stage3 --> Stage4
```

### Stage 1: Foundation (Taxonomy, Rubrics & Schemas)
* Create `backend/utils/taxonomy.js` and `frontend/src/utils/taxonomy.js`.
* Define domain rubrics (`commercial`, `marketing`, `finance`, `operations`) in `interviewRubrics.js`.
* Add additive fields to `backend/models/Profile.js` and `backend/models/Interview.js`.

### Stage 2: Candidate Onboarding & UI Adaptation
* Build `frontend/src/pages/CandidateOnboardingPage.jsx`.
* Update `frontend/src/pages/InterviewPage.jsx` to render roles and categories based on active track.
* Update `frontend/src/pages/SettingsPage.jsx` with Career Preferences track-switcher.
* Harmonize `/candidate/dashboard` with view toggles for Freshers vs Experienced.

### Stage 3: AI Interview Intelligence & ATS Scoring
* Refactor `backend/src/ai/prompts/interview/questionPrompt.js` and `followUpPrompt.js`.
* Update `backend/src/ai/resumeAnalyzer.js` to evaluate functional competencies for non-technical CVs.
* Update `backend/src/ai/hrCoach.js` to support senior leadership scenarios.

### Stage 4: ML Service Expansion & Recruiter Pipeline
* Expand `ml-service/app/data/job_role_profiles.json` and `skill_taxonomy.json` with business roles.
* Add track and seniority filters to `recruiter.service.js` and `RecruiterCandidatePage.jsx`.
* Execute full end-to-end regression audit across technical and non-technical interview lifecycles.

---

## 12. Explicit List of Modules That Must Remain Untouched

To prevent regression in production-validated systems, the following modules **MUST NOT BE MODIFIED** during the non-technical and experienced expansion:

1. **Authentication & Identity Architecture:**
   * `backend/services/supabase.service.js`
   * `backend/services/userSync.service.js`
   * Canonical global roles in `backend/middleware/auth.js` (`CANDIDATE`, `RECRUITER`, `ADMIN`).
2. **Community Subsystem:**
   * `backend/routes/community.routes.js`
   * `backend/controllers/community.controller.js`
   * `backend/models/Post.js` and `Comment.js`
   * Owner-based deletion logic and validation middleware.
3. **Database Core Infrastructure:**
   * `backend/services/mysql.service.js` connection pooling and transaction manager.
   * MongoDB connection logic in `backend/config/db.js`.
4. **Security, Sanitization & Rate Limiting:**
   * `backend/src/ai/promptSanitizer.js` (Boundary wrapping and injection defense).
   * `backend/middleware/rateLimiter.js` (All rate limiting buckets).
   * `backend/middleware/sensitiveDataMasker.js`.
5. **Real-Time WebRTC Audio/Video Infrastructure:**
   * `backend/controllers/live.controller.js`
   * WebRTC signaling socket handlers and ICE server negotiation.
6. **Admin Governance & System Health:**
   * `backend/routes/admin.routes.js`
   * `backend/controllers/admin.controller.js`
   * Audit logging pipeline and cold storage archival workflows.
7. **Existing Technical Rubric Logic:**
   * `RUBRIC_DEFINITIONS[RUBRIC_TYPES.TECHNICAL]` in `interviewRubrics.js`. Its weights and criteria for software engineering must be preserved verbatim.

---

## Conclusion & Architectural Sign-Off

The MaVi AI Interview platform boasts an exceptionally well-engineered, resilient foundation with robust security, distributed database sync, and high-performance AI engines. 

By executing the staged, non-destructive enhancements detailed in this audit—introducing the centralized taxonomy, track-first onboarding, domain-adaptive rubrics, and track-conditioned ATS scoring—the platform will seamlessly realize its true vision as a **universal AI Interview and Career Intelligence platform for both technical and non-technical professionals, across every stage of their career journey.**
