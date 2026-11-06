# MaVi AI Interview Platform — Existing Technical Architecture

**Version**: 2.0  
**Last Updated**: November 4, 2026  
**Status**: Active Production Blueprint  

---

## 1. High-Level System Architecture

The MaVi AI Interview Platform implements a decoupled client-server architecture backed by a hybrid database model, cloud identity, object storage, and real-time signaling.

```mermaid
flowchart TD
    subgraph ClientLayer["Frontend Application (React 19 + Vite)"]
        UI["React SPA UI Components"]
        AuthContext["AuthContext (@supabase/supabase-js)"]
        AxiosClient["Axios HTTP Client (Bearer JWT Interceptor)"]
        SocketClient["Socket.io Client (Real-time Signaling)"]
    end

    subgraph SecurityBoundary["Security & Gateway Boundary"]
        CORS["CORS Middleware (Origin Enforced)"]
        RateLimit["Rate Limiter (Express Rate Limit)"]
        AuthMiddleware["Universal Auth Middleware (auth.js)"]
        RbacMiddleware["RBAC Guard (requirePermission)"]
    end

    subgraph BackendAPI["Backend Express Application (Node.js 22)"]
        Router["API Router (/api/v1)"]
        UserSync["UserSync Service (Identity Bridge)"]
        StorageService["Storage Service (Bucket Enforcement)"]
        AIService["AI Service (Google Gemini SDK)"]
        LiveService["Live Signal & Session Manager"]
    end

    subgraph StorageAndIdentity["Supabase Cloud Infrastructure"]
        SupaAuth["Supabase GoTrue Auth (Primary IdP)"]
        SupaBuckets["Cloud Object Storage (S3-Compatible)"]
        BucketAvatars["Bucket: avatars (Public)"]
        BucketResumes["Bucket: resumes (Private)"]
        BucketRecordings["Bucket: interview-recordings (Private)"]
        BucketMedia["Bucket: community-media (Public)"]
    end

    subgraph RelationalStore["Relational Database (MySQL 8.0+)"]
        T_Users["users (UUID PK)"]
        T_Profiles["user_profiles"]
        T_RBAC["roles / permissions / role_permissions"]
        T_UserRoles["user_roles"]
        T_Files["user_files (Metadata & Ownership)"]
        T_Prefs["user_preferences"]
        T_Audit["audit_logs"]
    end

    subgraph DocumentStore["Document Database (MongoDB 7.0+)"]
        Col_Users["users (Historical link)"]
        Col_Interviews["interviews (Mock Sessions)"]
        Col_HRSessions["hrsessions (AI Transcripts)"]
        Col_Live["liveinterviewsessions (Live Rooms)"]
        Col_Metrics["performancemetrics (Scores & Progress)"]
        Col_Code["codesubmissions (Playground)"]
        Col_Community["posts & comments"]
    end

    UI --> AuthContext
    AuthContext -->|Sign In / Sign Up / OAuth| SupaAuth
    AuthContext -->|Session Access Token| AxiosClient
    UI --> SocketClient

    AxiosClient -->|HTTPS REST Request| CORS
    SocketClient -->|WSS Socket Connection| LiveService

    CORS --> RateLimit
    RateLimit --> AuthMiddleware
    AuthMiddleware -->|Verify JWT via JWKS/Admin| SupaAuth
    AuthMiddleware --> UserSync

    UserSync -->|Fetch Roles & Permissions| T_RBAC
    UserSync -->|Fetch Profile| T_Profiles
    UserSync -->|Bridge User Document| Col_Users

    AuthMiddleware --> RbacMiddleware
    RbacMiddleware --> Router

    Router --> StorageService
    Router --> AIService
    Router --> LiveService

    StorageService -->|Store Binary File & Generate Signed URLs| SupaBuckets
    StorageService -->|Track Ownership & Paths| T_Files

    AIService -->|Gemini 1.5 Flash/Pro Prompts| GoogleGenAI["Google Gemini API"]

    LiveService --> Col_Live
    Router --> Col_Interviews
    Router --> Col_HRSessions
    Router --> Col_Metrics
    Router --> Col_Code
    Router --> Col_Community
```

---

## 2. Request Lifecycle & Authentication Flow

```mermaid
sequenceDiagram
    autonumber
    actor User as Client Browser
    participant FE as Frontend React App
    participant Supa as Supabase Auth
    participant BE as Express Backend
    participant MySQL as MySQL (mavi_interview_db)
    participant Mongo as MongoDB (mavi-interview)

    User->>FE: Interacts with Protected Page
    FE->>Supa: getSession() (Retrieves valid JWT access token)
    FE->>BE: GET /api/v1/auth/me (Authorization: Bearer <jwt>)
    
    BE->>BE: auth.js middleware intercepts request
    BE->>Supa: getUser(token) (Verifies signature, expiry, UUID)
    Supa-->>BE: Returns Supabase user payload { id, email }
    
    BE->>BE: userSync.syncUser(supaUser)
    BE->>MySQL: SELECT * FROM users WHERE id = uuid
    alt User exists in MySQL
        MySQL-->>BE: Returns relational user record
    else New User
        BE->>MySQL: INSERT INTO users, user_profiles, user_preferences, user_roles
        MySQL-->>BE: User provisioned with default 'Candidate' role
    end
    
    BE->>MySQL: SELECT roles and permissions for user_id
    MySQL-->>BE: Returns roles: ['Candidate'], permissions: [...]
    
    BE->>Mongo: findOne({ supabaseId: uuid })
    alt Mapped MongoDB Document exists
        Mongo-->>BE: Returns MongoDB user doc (_id: ObjectId)
    else Unmapped User
        BE->>Mongo: Create or link user document
        Mongo-->>BE: Returns new or updated doc (_id: ObjectId)
    end
    
    BE->>BE: Attaches req.user: { id: uuid, email, roles, permissions, mongoId, _id }
    BE->>BE: requirePermission('...') evaluates req.user.permissions
    BE->>FE: Returns HTTP 200 with Unified Profile Payload
    FE->>User: Renders personalized dashboard
```

---

## 3. Data Store Partitioning & Responsibilities

| Data Store | Technology | Responsibility | Key Tables / Collections |
|---|---|---|---|
| **Identity & Storage** | Supabase Cloud | Authentication, OAuth, Multi-device session revocation, Cloud Object Storage | GoTrue IdP, Buckets: `avatars`, `resumes`, `interview-recordings`, `community-media` |
| **Relational Data** | MySQL 8.0+ | User identity, user profiles, RBAC, career goals, subscriptions, file metadata, audit logs | `users`, `user_profiles`, `roles`, `permissions`, `user_roles`, `role_permissions`, `user_preferences`, `user_career_goals`, `user_subscriptions`, `user_files`, `audit_logs` |
| **Document Data** | MongoDB 7.0+ | Interview sessions, AI question sets, evaluation reports, HR simulator conversations, code submissions, discussion threads | `interviews`, `responses`, `reports`, `hrsessions`, `liveinterviewsessions`, `codesubmissions`, `performancemetrics`, `posts`, `comments` |

---

## 4. Canonical Identity Mapping

Each user in the platform has a single, consistent identity bridge:

```
+---------------------------------------+
|          Supabase Auth User           |
|  UUID: e150c6b3-15b9-4798-a1d1-...    |
+---------------------------------------+
                   |
                   | (Matches 1:1)
                   v
+---------------------------------------+
|           MySQL users Table           |
|  id: e150c6b3-15b9-4798-a1d1-...      |
|  email: user@example.com              |
|  mongo_user_id: 6aea005c88ac161c...   |
+---------------------------------------+
                   |
                   | (Linked via mongo_user_id)
                   v
+---------------------------------------+
|          MongoDB User Document        |
|  _id: 6aea005c88ac161c56fcb7ca       |
|  supabaseId: e150c6b3-15b9-4798-...   |
|  email: user@example.com              |
+---------------------------------------+
```

### Express Request Context (`req.user`)
All backend routes receive a unified `req.user` object:
```javascript
req.user = {
  id: "e150c6b3-15b9-4798-a1d1-3bfe6df151c1",   // Supabase UUID & MySQL users.id
  uuid: "e150c6b3-15b9-4798-a1d1-3bfe6df151c1", // Explicit UUID alias
  email: "candidate@mavitest.com",
  status: "active",
  roles: ["Candidate"],                           // Populated dynamically from MySQL
  permissions: ["interview.create", "resume.upload", ...], // Dynamic from MySQL
  mongoId: new ObjectId("6aea005c88ac161c56fcb7ca"), // MongoDB User._id
  _id: new ObjectId("6aea005c88ac161c56fcb7ca"),     // Transparent alias for Mongoose queries
};
```

---

## 5. Storage & Object Architecture

All physical files reside in Supabase Cloud Storage. Every file stored has a strict metadata record in MySQL `user_files`:

```
user_files Table Schema:
- id: VARCHAR(36) PK [UUID]
- user_id: VARCHAR(36) FK -> users.id
- bucket: VARCHAR(50) ['avatars', 'resumes', 'interview-recordings', 'community-media']
- storage_path: VARCHAR(500) ['{user_id}/{unique_id}_{safe_name}.{ext}']
- original_name: VARCHAR(255)
- mime_type: VARCHAR(100)
- file_size: BIGINT
- is_private: BOOLEAN
- created_at: TIMESTAMP
```

### Access Security:
- **Public Buckets (`avatars`, `community-media`)**: Deliver assets over Supabase CDN via `supabaseService.getPublicUrl()`.
- **Private Buckets (`resumes`, `interview-recordings`)**: Deliver assets exclusively through temporary 15-minute signed URLs via `supabaseService.createSignedUrl()`.
- **Ownership Verification**: `/api/v1/files/:fileId/access` verifies that the requesting user owns the file or possesses administrative/interviewer privileges. Cross-user unauthorized access is rejected with `HTTP 403 Forbidden`.

---

## 6. Real-Time Communication Architecture

- **Signaling Server**: Socket.io attached to the Express HTTP server (`attachLiveSignal(server)`).
- **Authentication**: Socket handshake requires `socket.handshake.auth.token` (Supabase JWT), verified on connection before allowing room join.
- **Signaling Protocol**:
  - `join-room` -> Emits `joined-room` to sender and `peer-joined` to other room members.
  - `signal-offer` -> Relays WebRTC SDP offer to remote peer.
  - `signal-answer` -> Relays WebRTC SDP answer to remote peer.
  - `signal-candidate` -> Relays ICE candidates between peers.
  - `leave-room` -> Emits `peer-left` to remaining peers.

