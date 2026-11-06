# MaVi AI Interview Platform — MVP Scope & Feature Prioritization

**Version**: 2.0  
**Status**: Approved Specification  

---

## 1. Feature Prioritization Framework

Features are categorized into three distinct release tiers:
- **P0 (Required for MVP Release)**: Core functional prerequisites for end-to-end operation across Freshers, Recruiters, and Admins.
- **P1 (Post-MVP Enhancements)**: High-value additions that enhance retention, monetization, and automated scheduling after MVP launch.
- **P2 (Future Expansion)**: Advanced capabilities, integrations, and enterprise B2B toolsets.

---

## 2. P0: Required for MVP Release

| Capability | Module | Description | Acceptance Standard |
|---|---|---|---|
| **P0-1** | Authentication | Supabase Email/Password + Google OAuth + Session Refresh | Users can register, log in, recover password, and maintain active sessions. |
| **P0-2** | Three-Role RBAC | Roles: `Fresher`, `Recruiter`, `Admin` | Middleware guards all endpoints; unauthorized actions return 403. |
| **P0-3** | Role-Aware Onboarding | Fresher profile setup + Recruiter professional verification submission | Recruiters start in `pending` verification state. |
| **P0-4** | Recruiter Verification | Admin portal to inspect credentials and approve/reject recruiters | Only `verified` recruiters can go ONLINE. |
| **P0-5** | Clean SaaS UI/UX | Minimalist design system (`#172554` primary, `#4F46E5` accent, `#F8FAFC` background) | 0 glowing neon elements; dedicated Fresher, Recruiter, and Admin dashboards. |
| **P0-6** | AI Resume Intelligence | Structured PDF/DOCX parsing + Section extraction + Resume scoring | Extracts education, experience, skills, projects, achievements. |
| **P0-7** | Job Description Matcher | Semantic skill matching against target JD | Displays matched skills, missing required skills, and recommendations. |
| **P0-8** | Dynamic AI HR Simulator | Adaptive questions + Context-aware follow-ups + STAR rubric | Zero hardcoded questions; scores Situation, Task, Action, Result. |
| **P0-9** | Recruiter Availability Engine | Status toggle: `ONLINE`, `OFFLINE`, `BUSY` with heartbeat | Only ONLINE verified recruiters receive matches; auto-offline on disconnect. |
| **P0-10** | Live Connect (Matching) | Weighted ranking + atomic assignment + 60s offer timer | Concurrency-safe; no dual-booking or race condition collisions. |
| **P0-11** | Real-time Video Rooms | WebRTC mesh audio/video + camera/mic controls + timer | Room entry restricted to assigned fresher and recruiter. |
| **P0-12** | Dual Feedback System | Recruiter evaluation + Fresher rating (1-5 stars) | Feedback persisted and linked to historical analytics. |
| **P0-13** | Admin Control Center | Recruiter approval queue + user list + suspension toggle | Admin can verify recruiters and suspend abusive accounts. |

---

## 3. P1: Post-MVP Improvements

| Capability | Module | Description |
|---|---|---|
| **P1-1** | Calendar Integration | Google Calendar / Outlook sync for scheduled (non-instant) mock interviews. |
| **P1-2** | Payment & Escrow | Stripe integration for paid mock interviews, recruiter payouts, and platform commission. |
| **P1-3** | Video Recording Playback | Candidate opt-in recording storage with 30-day lifecycle expiration. |
| **P1-4** | AI Voice Real-Time Mode | Direct Gemini Live API / WebRTC audio stream for conversational verbal interaction. |
| **P1-5** | Advanced Code Collaboration | Collaborative real-time coding pad inside the live video interview room. |
| **P1-6** | Recruiter Payout Dashboard | Earnings history, pending transfers, and platform fee breakdown. |

---

## 4. P2: Future Expansion

| Capability | Module | Description |
|---|---|---|
| **P2-1** | Enterprise B2B Portal | Corporate hiring teams conducting screening interviews with internal rubrics. |
| **P2-2** | Multi-Participant Panels | 2+ interviewers conducting committee-style technical or behavioral rounds. |
| **P2-3** | University Campus Hiring | Placement cell bulk onboarding and batch performance tracking. |
| **P2-4** | Native Mobile Apps | React Native iOS and Android companion apps for instant recruiter matching alerts. |

