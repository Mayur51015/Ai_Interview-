# MaVi AI Interview Platform — User Journeys (V2.0)

**Date**: November 4, 2026  
**Audience**: Product Management, Design, Engineering  

---

## 1. Journey 1: The Fresher (Job Seeker)

```mermaid
sequenceDiagram
    autonumber
    actor F as Fresher
    participant Web as Web App (Frontend)
    participant Auth as Auth & Profile
    participant AI as AI Subsystems
    participant Match as Matching Engine
    participant Video as WebRTC Video Room
    participant Rep as Evaluation System

    F->>Web: Registers via Email/Password or Google OAuth
    Web->>Auth: Provisions Fresher Profile & default Candidate role
    F->>Web: Uploads Resume (PDF/DOCX) & enters Target Job Description
    Web->>AI: Processes structured extraction & semantic matching
    AI-->>F: Displays Resume Score, Missing Skills, and Improvements
    
    rect rgb(240, 248, 255)
        note over F,AI: AI HR Self-Preparation
        F->>Web: Starts AI HR Simulator (Behavioral / Situational)
        Web->>AI: Dynamically generates tailored questions
        F->>Web: Answers via Voice / Text
        Web->>AI: Evaluates using STAR methodology
        AI-->>F: Displays immediate feedback & areas for improvement
    end

    rect rgb(255, 245, 245)
        note over F,Rep: Flagship Live Connect Journey
        F->>Web: Clicks "Request Live Interview" in Live Connect
        F->>Web: Selects Category (e.g. Frontend React), Role, Duration (30 mins)
        Web->>Match: Dispatches interview request
        Web-->>F: Displays matching radar animation ("Finding verified recruiter...")
        Match-->>Web: Recruiter accepts request!
        Web-->>F: Prompts "Recruiter Assigned — Enter Room"
        F->>Video: Joins authorized WebRTC video room
        Video-->>F: Two-way audio/video connected with Recruiter
        F->>Video: Completes mock interview session
        F->>Rep: Submits Recruiter rating (1-5 stars) & review
        Rep-->>F: Receives detailed Recruiter Feedback Report
    end
```

---

## 2. Journey 2: The Recruiter (Industry Interviewer)

```mermaid
sequenceDiagram
    autonumber
    actor R as Recruiter
    participant Web as Web App (Frontend)
    participant Auth as Auth & Verification
    participant Admin as Admin Queue
    participant Match as Matching Engine
    participant Video as WebRTC Video Room
    participant Rep as Evaluation System

    R->>Web: Registers as Recruiter
    R->>Auth: Submits Company Name, Experience, LinkedIn, Verification Doc
    Auth->>Admin: Creates pending verification ticket
    Admin-->>R: Status: "Application Under Review"
    
    note over R,Admin: Admin inspects & verifies credentials
    Admin->>Auth: Approves Recruiter -> Status: "VERIFIED"
    Auth-->>R: Email / In-app notification: "Account Verified"
    
    rect rgb(240, 255, 240)
        note over R,Match: On-Demand Availability & Dispatch
        R->>Web: Logs in -> Opens Recruiter Dashboard
        R->>Web: Toggles Availability Switch to "ONLINE"
        Web->>Match: Registers heartbeat & eligibility in matching pool
        Match-->>Web: Incoming Interview Request Alert! (Audio ping + modal)
        note over R,Web: 60-second countdown timer showing candidate category & skills
        R->>Web: Clicks "Accept Interview"
        Web->>Match: Atomic reservation locks assignment to this Recruiter
        Web-->>R: Generates secure interview room link
        R->>Video: Joins authorized WebRTC video room
        Video-->>R: Two-way audio/video connected with Fresher
        R->>Video: Conducts mock interview
        R->>Web: Concludes session
        R->>Rep: Fills Structured Feedback Form (Technical, Communication, Strengths, Weaknesses)
        Rep-->>R: Feedback saved; completed session increments recruiter rating & statistics
    end
```

---

## 3. Journey 3: The Administrator

```mermaid
sequenceDiagram
    autonumber
    actor A as Admin
    participant Web as Admin Portal
    participant BE as Backend Services
    participant DB as MySQL & Supabase

    A->>Web: Logs in with Admin credentials
    Web->>BE: GET /api/v1/auth/me (Verifies role == 'Admin')
    BE-->>Web: Renders Admin Dashboard & Navigation
    
    rect rgb(255, 250, 240)
        note over A,DB: Recruiter Verification Workflow
        A->>Web: Opens "Recruiter Verification Queue"
        Web->>BE: GET /api/v1/admin/recruiters/pending
        BE-->>Web: Lists pending recruiters with credentials & documents
        A->>Web: Clicks "View Verification Document" (Signed URL)
        A->>Web: Clicks "Approve Recruiter"
        Web->>BE: PATCH /api/v1/admin/recruiters/:id/status (status: 'verified')
        BE->>DB: Updates recruiter_profiles table & logs audit entry
        BE-->>A: Toast: "Recruiter successfully verified"
    end

    rect rgb(240, 240, 255)
        note over A,DB: User Moderation & Telemetry
        A->>Web: Opens "User Management"
        A->>Web: Searches user by email or name
        A->>Web: Clicks "Suspend User" on policy violator
        Web->>BE: PATCH /api/v1/admin/users/:id/suspend
        BE->>DB: Updates users status = 'suspended' & revokes active sessions
        A->>Web: Views System Health & AI Cost Telemetry
    end
```

