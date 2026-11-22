# MaVi AI Interview – Phase 1 Implementation Report
## Centralized Professional Taxonomy & Candidate Profile Foundation

**Execution Phase:** Phase 1 – Centralized Professional Taxonomy & Candidate Profile Foundation  
**Reference Document:** `MAVI_FINAL_PRODUCT_ARCHITECTURE_AUDIT.md`  
**Architectural Scope:** Canonical Backend Taxonomy, Additive Database Schemas (MySQL + MongoDB Atlas), Synchronized Profile Service, Taxonomy API Endpoints, Legacy User Safety, and Full Test Suite Execution  
**Execution Date:** November 2026  
**Status:** Complete & Fully Verified (53/53 Test Assertions Passed)  

---

## 1. Executive Overview

Phase 1 establishes the single authoritative, extensible professional taxonomy and candidate profile foundation for the **MaVi AI Interview** platform. 

Prior to this phase, the platform was restricted to 17 software engineering stacks and 2 generic soft-skill options (`backend/utils/constants.js`), with candidate profiles lacking track discrimination, seniority calibration, and non-technical job family support. 

Phase 1 establishes:
1. **Single Authoritative Canonical Taxonomy (`backend/utils/taxonomy.js`):**
   - 2 Tracks: `TECHNICAL` and `NON_TECHNICAL`.
   - 5 Standard Experience Tiers: `FRESHER`, `ENTRY_LEVEL`, `EXPERIENCED`, `SENIOR`, `LEADERSHIP`, plus explicit `UNSPECIFIED` for legacy profiles.
   - 20 Job Families: 10 Technical (Software Dev, Frontend, Backend, Data, AI/ML, Cloud/DevOps, Cybersecurity, QA/Testing, DBA, IT Ops) and 10 Non-Technical (HR, Sales/BD, Marketing, Finance/Accounting, Operations, Business Analysis, Project Management, Customer Support, Administration, Management).
   - 26 Canonical Role Definitions with stable IDs, titles, skill profiles, and track bindings.
2. **Additive Profile Schema Extensions (`backend/models/Profile.js` & MySQL `user_profiles`):**
   - New fields: `careerTrack`, `experienceLevel`, `yearsOfExperience`, `targetRoleId`, `targetRole`, `functionalDomain`, `onboardingStatus`, `professionalSkills`, `workExperience` (with team size and leadership scope), `certifications`, and extended `projects` (supporting non-technical tools and business deliverables).
   - Strict legacy user safety: Existing candidates without explicit selections remain safely in `UNSPECIFIED` track and `pending` onboarding status. No candidate was forcibly classified as Technical or Fresher.
3. **Dual-Database Synchronization:**
   - MySQL migration `008_add_candidate_profile_taxonomy.sql` additively updated `user_profiles` with 7 columns and relational indexes.
   - Dual-database updates ensure relational attributes (`career_track`, `experience_level`, `years_of_experience`, `target_role_id`, `target_role`, `onboarding_status`) stay synchronized across MySQL and MongoDB without data loss.
4. **Validated Public & Authenticated Taxonomy APIs:**
   - Exposed under `/api/v1/taxonomy` (`/`, `/tracks`, `/experience-levels`, `/job-families`, `/roles`, `/roles/:roleId`).
   - Profile endpoints unified under both `/api/v1/profiles` and `/api/v1/profile`.

---

## 2. Files Created and Modified

### Created Files
| File Path | Description |
| :--- | :--- |
| `backend/utils/taxonomy.js` | Authoritative backend canonical taxonomy: Tracks, Experience Levels, Job Families, Roles, and Validation Helpers. |
| `backend/controllers/taxonomy.controller.js` | REST Controller exposing taxonomy endpoints (`tracks`, `experienceLevels`, `jobFamilies`, `roles`). |
| `backend/routes/taxonomy.routes.js` | Express router for taxonomy discovery under `/api/v1/taxonomy`. |
| `backend/migrations/008_add_candidate_profile_taxonomy.sql` | Additive MySQL schema migration extending `user_profiles` with canonical taxonomy columns. |
| `backend/migrations/rollback/008_rollback_candidate_profile_taxonomy.sql` | Production-grade rollback SQL script to revert migration 008. |
| `backend/scripts/test_phase1_taxonomy_and_profile.js` | Comprehensive automated test suite validating all 12 Phase 1 requirements (53 assertions). |
| `frontend/src/utils/taxonomy.js` | Frontend taxonomy constants, helper functions, and track-based filtering logic. |

### Modified Files
| File Path | Nature of Changes |
| :--- | :--- |
| `backend/models/Profile.js` | Added `careerTrack`, `experienceLevel`, `yearsOfExperience`, `targetRoleId`, `functionalDomain`, `onboardingStatus`, `professionalSkills`, `workExperience`, `certifications`, and non-technical `projects` attributes. Added pre-save hook for skills sync. |
| `backend/models/Interview.js` | Additively added `careerTrack` and `experienceLevel` to session schema. |
| `backend/services/profile.service.js` | Integrated taxonomy validation, canonical role auto-reconciliation, bidirectional skills sync, and dual-database sync to MySQL `user_profiles`. |
| `backend/validators/profile.validator.js` | Added validation rules for career track, experience level, years of experience, target role ID, work history, and certifications. |
| `backend/routes/index.js` | Mounted `/taxonomy` router and aliased `/profile` to `profile.routes.js`. |
| `backend/routes/profile.routes.js` | Supported both `PUT /me` and `PUT /` root paths for profile updates. |
| `frontend/src/api/index.js` | Added `taxonomyAPI` with methods: `getTaxonomy`, `getTracks`, `getExperienceLevels`, `getJobFamilies`, `getRoles`, `getRoleById`. |
| `frontend/src/pages/ProfilePage.jsx` | Updated to render and edit career track, experience level, years of experience, target role, and work experience/certifications. |

---

## 3. Existing Schema Findings

* **MySQL `user_profiles`:**
  - Originally contained only: `id`, `user_id`, `first_name`, `last_name`, `headline`, `bio`, `avatar_url`, `avatar_file_id`, `created_at`, `updated_at`.
  - Contained zero columns for career track, experience level, years of experience, target role, or onboarding status.
* **MongoDB `Profile`:**
  - Contained basic fields: `userId`, `bio`, `education` (object with degree/institution/graduationYear), `skills` (array of strings), `projects` (array requiring `title` and `techStack`), `targetRole` (plain string e.g. "AASE"), `location`, `socialLinks`, `avatarUrl`, `stats`.
  - Contained no structured work experience history, no certifications, no track categorization, and no experience tier.

---

## 4. Final Taxonomy Structure

### Tracks (`TRACKS`)
* `TECHNICAL`: Engineering, software, data, security, and cloud technologies.
* `NON_TECHNICAL`: Sales, marketing, HR, finance, business analysis, operations, customer support.
* `UNSPECIFIED`: Unclassified legacy or pending candidate profiles.

### Experience Levels (`EXPERIENCE_LEVELS`)
1. `FRESHER`: 0 to 1 year (Students, recent graduates, junior entry).
2. `ENTRY_LEVEL`: 1 to 3 years (Early-career professionals).
3. `EXPERIENCED`: 3 to 5 years (Mid-level individual contributors).
4. `SENIOR`: 5 to 8 years (Senior individual contributors, mentors).
5. `LEADERSHIP`: 8+ years (Staff, Principal, Directors, VPs, Executives).
6. `UNSPECIFIED`: Pending onboarding.

### Job Families (`JOB_FAMILIES`)
* **Technical (10 Families):**
  1. `software_development` (Software Development)
  2. `frontend_development` (Frontend Development)
  3. `backend_development` (Backend Development)
  4. `data_and_analytics` (Data and Analytics)
  5. `ai_and_machine_learning` (Artificial Intelligence and Machine Learning)
  6. `cloud_and_devops` (Cloud and DevOps)
  7. `cybersecurity` (Cybersecurity)
  8. `qa_and_testing` (QA and Testing)
  9. `database_administration` (Database Administration)
  10. `it_operations` (IT Operations)
* **Non-Technical (10 Families):**
  1. `human_resources` (Human Resources)
  2. `sales_and_business_dev` (Sales and Business Development)
  3. `marketing` (Marketing)
  4. `finance_and_accounting` (Finance and Accounting)
  5. `operations` (Operations)
  6. `business_analysis` (Business Analysis)
  7. `project_management` (Project Management)
  8. `customer_support` (Customer Support)
  9. `administration` (Administration)
  10. `management` (Management)

### Canonical Roles (`ROLES` - 26 Canonical Definitions)
* **Technical Roles (12):** `role_swe_fullstack`, `role_swe_general`, `role_fe_developer`, `role_be_developer`, `role_data_analyst`, `role_data_engineer`, `role_ai_ml_engineer`, `role_devops_engineer`, `role_cybersecurity_analyst`, `role_qa_automation_engineer`, `role_dba`, `role_it_systems_admin`.
* **Non-Technical Roles (14):** `role_hr_specialist`, `role_talent_acquisition_recruiter`, `role_b2b_account_executive`, `role_business_development_rep`, `role_digital_marketing_specialist`, `role_growth_marketing_manager`, `role_financial_analyst`, `role_corporate_accountant`, `role_operations_specialist`, `role_business_analyst`, `role_project_manager`, `role_customer_success_manager`, `role_executive_assistant`, `role_operations_manager`.

---

## 5. Candidate Profile Data Contract

### MongoDB `Profile` Document Schema
```javascript
{
  "_id": ObjectId,
  "userId": ObjectId,
  "headline": String,
  "bio": String,
  "careerTrack": "TECHNICAL" | "NON_TECHNICAL" | "UNSPECIFIED",
  "experienceLevel": "FRESHER" | "ENTRY_LEVEL" | "EXPERIENCED" | "SENIOR" | "LEADERSHIP" | "UNSPECIFIED",
  "yearsOfExperience": Number (0 - 60),
  "targetRoleId": String (e.g. "role_b2b_account_executive"),
  "targetRole": String (e.g. "B2B Account Executive (Sales)"),
  "functionalDomain": String (e.g. "Sales and Business Development"),
  "onboardingStatus": "pending" | "completed",
  "skills": [String],
  "professionalSkills": [String],
  "workExperience": [
    {
      "title": String,
      "company": String,
      "location": String,
      "duration": String,
      "isCurrent": Boolean,
      "responsibilities": [String],
      "achievements": [String],
      "teamSize": Number | null,
      "leadershipScope": String
    }
  ],
  "certifications": [
    {
      "name": String,
      "issuer": String,
      "year": String,
      "credentialUrl": String
    }
  ],
  "projects": [
    {
      "title": String,
      "description": String,
      "role": String,
      "techStack": [String],       // Preserved for technical software projects
      "toolsUsed": [String],       // Added for non-technical tools (Salesforce, Excel, Jira, etc.)
      "deliverables": [String],    // Business deliverables, audit results, campaigns
      "link": String
    }
  ],
  "education": {
    "degree": String,
    "institution": String,
    "graduationYear": Number
  },
  "socialLinks": {
    "linkedin": String,
    "github": String,
    "portfolio": String,
    "website": String,
    "twitter": String
  },
  "avatarUrl": String,
  "stats": {
    "totalInterviews": Number,
    "averageScore": Number,
    "totalPosts": Number
  },
  "createdAt": ISODate,
  "updatedAt": ISODate
}
```

---

## 6. API Request and Response Examples

### Example 1: `GET /api/v1/taxonomy`
**Request:**
```http
GET /api/v1/taxonomy HTTP/1.1
Host: localhost:5000
```
**Response (HTTP 200 OK):**
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Canonical taxonomy retrieved",
  "data": {
    "tracks": [
      {
        "id": "TECHNICAL",
        "name": "Technical",
        "description": "Engineering, software, data, security, and cloud technologies"
      },
      {
        "id": "NON_TECHNICAL",
        "name": "Non-Technical",
        "description": "Sales, marketing, HR, finance, business analysis, and operations"
      }
    ],
    "experienceLevels": [
      { "id": "FRESHER", "label": "Fresher / College Graduate", "minYears": 0, "maxYears": 1 },
      { "id": "ENTRY_LEVEL", "label": "Entry-Level Professional", "minYears": 1, "maxYears": 3 },
      { "id": "EXPERIENCED", "label": "Mid-Level Professional", "minYears": 3, "maxYears": 5 },
      { "id": "SENIOR", "label": "Senior Professional", "minYears": 5, "maxYears": 8 },
      { "id": "LEADERSHIP", "label": "Lead / Principal / Executive", "minYears": 8, "maxYears": 40 },
      { "id": "UNSPECIFIED", "label": "Unspecified / Pending Onboarding", "minYears": 0, "maxYears": 60 }
    ],
    "jobFamilies": [
      { "id": "software_development", "name": "Software Development", "track": "TECHNICAL" },
      { "id": "sales_and_business_dev", "name": "Sales and Business Development", "track": "NON_TECHNICAL" }
    ],
    "roles": [
      {
        "role_id": "role_swe_fullstack",
        "title": "Full Stack Developer",
        "track": "TECHNICAL",
        "jobFamily": "software_development",
        "jobFamilyName": "Software Development",
        "skills": ["JavaScript", "TypeScript", "React", "Node.js", "SQL", "Git"],
        "isActive": true
      }
    ]
  }
}
```

### Example 2: `PUT /api/v1/profiles/me` (Non-Technical Experienced Candidate)
**Request:**
```http
PUT /api/v1/profiles/me HTTP/1.1
Host: localhost:5000
Authorization: Bearer <jwt_token>
Content-Type: application/json

{
  "careerTrack": "NON_TECHNICAL",
  "targetRoleId": "role_b2b_account_executive",
  "experienceLevel": "EXPERIENCED",
  "yearsOfExperience": 4,
  "headline": "B2B SaaS Account Executive | Enterprise Sales",
  "skills": ["B2B Sales", "Pipeline Management", "Salesforce CRM", "Solution Selling"],
  "workExperience": [
    {
      "title": "Senior Account Executive",
      "company": "SaaSMetrics Global",
      "duration": "2023 - Present",
      "isCurrent": true,
      "responsibilities": ["Enterprise software discovery and contract negotiations"],
      "achievements": ["Closed $2.4M ARR in FY25", "118% quota attainment"]
    }
  ]
}
```
**Response (HTTP 200 OK):**
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Profile updated",
  "data": {
    "profile": {
      "careerTrack": "NON_TECHNICAL",
      "experienceLevel": "EXPERIENCED",
      "yearsOfExperience": 4,
      "targetRoleId": "role_b2b_account_executive",
      "targetRole": "B2B Account Executive (Sales)",
      "functionalDomain": "Sales and Business Development",
      "skills": ["B2B Sales", "Pipeline Management", "Salesforce CRM", "Solution Selling"],
      "professionalSkills": ["B2B Sales", "Pipeline Management", "Salesforce CRM", "Solution Selling"],
      "workExperience": [
        {
          "title": "Senior Account Executive",
          "company": "SaaSMetrics Global",
          "duration": "2023 - Present",
          "isCurrent": true,
          "achievements": ["Closed $2.4M ARR in FY25", "118% quota attainment"]
        }
      ]
    }
  }
}
```

### Example 3: Invalid Track & Role Combination
**Request:**
```http
PUT /api/v1/profiles/me HTTP/1.1
Host: localhost:5000
Authorization: Bearer <jwt_token>
Content-Type: application/json

{
  "careerTrack": "NON_TECHNICAL",
  "targetRoleId": "role_be_developer"
}
```
**Response (HTTP 400 Bad Request):**
```json
{
  "success": false,
  "statusCode": 400,
  "message": "Role \"Backend Developer\" belongs to the TECHNICAL track, which is incompatible with selected track \"NON_TECHNICAL\"."
}
```

---

## 7. Database Migrations

### Migration Execution: `008_add_candidate_profile_taxonomy.sql`
Executed cleanly via `node backend/migrations/migrate.js` on MySQL database `mavi_interview_db`:
```sql
ALTER TABLE user_profiles
  ADD COLUMN career_track VARCHAR(32) NOT NULL DEFAULT 'UNSPECIFIED',
  ADD COLUMN experience_level VARCHAR(32) NOT NULL DEFAULT 'UNSPECIFIED',
  ADD COLUMN years_of_experience INT NOT NULL DEFAULT 0,
  ADD COLUMN target_role_id VARCHAR(64) NULL,
  ADD COLUMN target_role VARCHAR(100) NULL,
  ADD COLUMN functional_domain VARCHAR(100) NULL,
  ADD COLUMN onboarding_status VARCHAR(20) NOT NULL DEFAULT 'pending',
  ADD INDEX idx_user_profiles_track_exp (career_track, experience_level),
  ADD INDEX idx_user_profiles_target_role (target_role_id);
```

### Rollback Migration: `backend/migrations/rollback/008_rollback_candidate_profile_taxonomy.sql`
```sql
ALTER TABLE user_profiles
  DROP INDEX idx_user_profiles_track_exp,
  DROP INDEX idx_user_profiles_target_role,
  DROP COLUMN career_track,
  DROP COLUMN experience_level,
  DROP COLUMN years_of_experience,
  DROP COLUMN target_role_id,
  DROP COLUMN target_role,
  DROP COLUMN functional_domain,
  DROP COLUMN onboarding_status;

DELETE FROM schema_migrations WHERE migration_name = '008_add_candidate_profile_taxonomy.sql';
```

---

## 8. Legacy User Safety & Synchronization Logic

1. **Zero Forced Classification:**
   - Existing candidates whose profiles had not explicitly selected a track default to `careerTrack: 'UNSPECIFIED'`, `experienceLevel: 'UNSPECIFIED'`, and `onboardingStatus: 'pending'`.
   - Existing `skills` and `targetRole` strings are preserved verbatim.
2. **Dual-Database Ownership:**
   - **MongoDB Atlas (`Profile`):** Canonical master for rich career assets (`workExperience`, `certifications`, `projects`, `professionalSkills`, `socialLinks`).
   - **MySQL Relational (`user_profiles`):** Synced relational attributes (`career_track`, `experience_level`, `years_of_experience`, `target_role_id`, `target_role`, `onboarding_status`, `headline`, `bio`, `avatar_url`) for high-performance recruiter pipeline queries and administrative joins.
   - Updates are wrapped with try/catch to ensure MySQL synchronization issues never abort or corrupt valid MongoDB profile operations.

---

## 9. Test Execution & Verification

### Test Command
```powershell
node backend/scripts/test_phase1_taxonomy_and_profile.js
```

### Actual Output
```
========================================================================
MAVI AI INTERVIEW — PHASE 1: TAXONOMY & PROFILE VERIFICATION SUITE
========================================================================

2026-11-10 09:48:53 [info]: MySQL connected successfully: localhost:3306/mavi_interview_db

TEST 1: Technical Candidate Profile Update & Taxonomy Alignment
  ✅ Expected 200 OK, got 200
  ✅ careerTrack matches TECHNICAL
  ✅ targetRole reconciled to "Full Stack Developer"
  ✅ functionalDomain reconciled to "Software Development"
  ✅ skills array updated with TypeScript
  ✅ professionalSkills bidirectionally synced

TEST 2: Non-Technical Candidate Profile Update & Commercial Taxonomy
  ✅ Expected 200 OK, got 200
  ✅ careerTrack matches NON_TECHNICAL
  ✅ targetRole matches B2B Account Executive
  ✅ functionalDomain matches Sales
  ✅ Non-technical skills saved cleanly

TEST 3: Fresher Profile Verification (0 YOE, FRESHER tier)
  ✅ Expected 200 OK, got 200
  ✅ experienceLevel matches FRESHER
  ✅ yearsOfExperience is 0 for fresher
  ✅ onboardingStatus set to completed

TEST 4: Experienced Professional Profile (Work History, Achievements)
  ✅ Expected 200 OK, got 200
  ✅ workExperience array contains 2 positions
  ✅ achievements preserved
  ✅ certifications saved properly

TEST 5: Senior & Leadership Profile (Team Scale, Management Scope)
  ✅ Expected 200 OK, got 200
  ✅ experienceLevel matches LEADERSHIP
  ✅ yearsOfExperience is 12
  ✅ Leadership team size 28 preserved
  ✅ leadershipScope preserved

TEST 6: Missing / Unclassified Legacy Profile State
  ✅ Expected 200 OK, got 200
  ✅ Legacy user defaults to careerTrack UNSPECIFIED (not forced technical)
  ✅ Legacy user defaults to experienceLevel UNSPECIFIED (not forced fresher)
  ✅ Legacy user onboardingStatus is pending

TEST 7: Invalid Role / Track Combination Validation
  ✅ Expected 400 Bad Request, got 400
  ✅ Clear actionable error message on track mismatch

TEST 8: Unauthorized Profile Update Protection
  ✅ Unauthenticated request returned 401 (expected 401)

TEST 9: Preservation of Existing Project Fields (techStack, toolsUsed, deliverables)
  ✅ Expected 200 OK, got 200
  ✅ Both technical and non-technical projects saved
  ✅ techStack preserved for technical project
  ✅ toolsUsed preserved for non-technical project
  ✅ deliverables preserved for non-technical project

TEST 10: Preservation of Historical Interview Sessions
  ✅ Interview session preserved
  ✅ Interview overallScore 8.5 preserved
  ✅ Interview status completed preserved

TEST 11: MySQL and MongoDB Dual-Database Synchronization
  ✅ MySQL user_profiles record found
  ✅ MySQL career_track matches TECHNICAL
  ✅ MySQL target_role_id matches last updated role
  ✅ MySQL experience_level matches FRESHER

TEST 12: Existing Candidate API Compatibility & Taxonomy Endpoints
  ✅ GET /profiles/me returns 200
  ✅ GET /profile/me returns 200
  ✅ PUT /profile returns 200
  ✅ Bio successfully updated via PUT /profile
  ✅ GET /taxonomy returns 200
  ✅ Taxonomy includes 2 tracks
  ✅ Taxonomy includes 20 job families
  ✅ Taxonomy includes 26 canonical roles
  ✅ GET /taxonomy/roles?track=NON_TECHNICAL returns 200
  ✅ All returned roles belong to NON_TECHNICAL track

Cleaning up test artifacts...

========================================================================
RESULTS: 53 passed out of 53 tests.
========================================================================

🎉 ALL 12 PHASE 1 TEST SCENARIOS PASSED WITH ZERO FAILURES!
```

### Full Regression Test Suites
1. **Account Settings Suite:** `node backend/scripts/test_account_settings_center.js` $\to$ **48 PASSED / 0 FAILED**.
2. **Community Suite:** `node backend/scripts/test_community_post_creation.js` $\to$ **41 PASSED / 0 FAILED**.
3. **Frontend Production Build:** `npm --prefix frontend run build` $\to$ **Built in 5.57s with zero errors**.

---

## 10. Failed Tests & Unresolved Issues

* **Failed Tests:** None (0 failures across 53 Phase 1 assertions and 89 regression checks).
* **Unresolved Issues:** None.

---

## 11. Explicit Confirmation of Modules Preserved

In accordance with strict system boundaries, the following subsystems were left **completely untouched**:
1. **Gemini Question Generation:** Prompts in `backend/src/ai/prompts/interview/questionPrompt.js` remain unaltered.
2. **AI Answer Evaluation Rubrics:** `backend/src/ai/rubrics/interviewRubrics.js` weights and logic remain unaltered.
3. **ATS Resume Scoring:** Deterministic algorithm in `backend/src/ai/resumeAnalyzer.js` remains unaltered.
4. **FastAPI ML Service:** Python embeddings, gap analyzer, and `skill_taxonomy.json` remain untouched.
5. **Global Authentication Roles:** Canonical roles `CANDIDATE`, `RECRUITER`, and `ADMIN` remain unchanged.
6. **Onboarding UI:** Candidate onboarding UI was not implemented in this phase (scheduled for Phase 2).

---

## 12. Sign-Off & Next Steps

Phase 1 has established the foundational data contracts, canonical taxonomy, and profile extension. The platform is now fully prepared for **Phase 2: Track-First Candidate Onboarding & Dynamic Dashboard Experience**.
