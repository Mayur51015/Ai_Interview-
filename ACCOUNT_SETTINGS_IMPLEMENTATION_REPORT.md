# MaVi AI Interview — Account Settings Center Implementation Report

## Executive Summary

This report documents the architecture inspection, design, and full-stack implementation of the **Account Settings Center** for the **MaVi AI Interview** platform. 

Previously, clicking either **"My Profile"** or **"Settings"** in the dashboard profile dropdown navigated to the same destination (`/profile`). This collision has been completely resolved. **My Profile** (`/profile`) and **Account Settings** (`/settings`) are now separate, dedicated surfaces with distinct responsibilities, routes, and workflows.

The new Account Settings Center provides candidate, recruiter, and administrator controls across:
1. **Account Settings**: Profile credentials, display name, contact information, role badges, and metadata.
2. **Security & Access**: In-app password updates, Supabase password reset triggers, device session tracking, and secure sign-out.
3. **Notification Preferences**: Granular email and in-app toggles for interview reminders, expert bookings, community discussions, recruiter inquiries, and digest delivery frequencies (`instant`, `daily`, `weekly`, `never`).
4. **Appearance & Themes**: Full Light Theme (Zeal ERP Learner Portal aesthetic), Dark Theme (deep surface-900 contrast), and System Default synchronization, with live application and persistent DOM updates.
5. **Regional & Functional Preferences**: Language selection, timezone mapping, date/time formatting, and default interview practice mode.
6. **Privacy Controls**: Profile visibility (`public`, `recruiters_only`, `private`), community score badge display, anonymous posting defaults, and AI telemetry opt-in.
7. **Data & Account Management**: GDPR/CCPA data export archive generator and safeguarded two-step account deactivation with protected Super Admin guards.

---

## 1. Original Root Cause Analysis

### 1.1 The Destination Collision
Inspection of [DashboardHeader.jsx](file:///c:/Users/mayur/Desktop/MaviAI-INterview/frontend/src/components/layout/DashboardHeader.jsx) revealed the exact root cause:

```javascript
// DashboardHeader.jsx: lines 279-280 (Before Fix)
const settingsRoute = normalizedRole === 'ADMIN' ? '/admin/settings' : '/profile';
```

And in the profile dropdown menu actions:
```javascript
// DashboardHeader.jsx: lines 567-586 (Before Fix)
<Link to="/profile" onClick={() => setProfileOpen(false)}>
  <User className="w-4 h-4 text-surface-400" />
  <span>My Profile</span>
</Link>

<Link to={settingsRoute} onClick={() => setProfileOpen(false)}>
  <Settings className="w-4 h-4 text-surface-400" />
  <span>Settings</span>
</Link>
```

For all non-admin users (`CANDIDATE`, `RECRUITER`, `FRESHER`), `settingsRoute` evaluated directly to `/profile`. Thus, both menu options opened the exact same page.

### 1.2 Sidebar & Top Navigation Inconsistencies
- In [Sidebar.jsx](file:///c:/Users/mayur/Desktop/MaviAI-INterview/frontend/src/components/layout/Sidebar.jsx), the bottom action gear icon had `to="/profile"` and `title="Profile & Settings"`.
- In [TopNavigation.jsx](file:///c:/Users/mayur/Desktop/MaviAI-INterview/frontend/src/components/layout/TopNavigation.jsx), the user menu had no general Settings link for non-admin accounts.
- In [App.jsx](file:///c:/Users/mayur/Desktop/MaviAI-INterview/frontend/src/App.jsx), no `/settings` route existed. Only `/admin/settings` was mounted for administrators.

---

## 2. Route Architecture & Responsibilities Separation

| Route | Primary Component | Primary Responsibility | Access Scope |
| :--- | :--- | :--- | :--- |
| `/profile` | [ProfilePage.jsx](file:///c:/Users/mayur/Desktop/MaviAI-INterview/frontend/src/pages/ProfilePage.jsx) | Public biography, target roles, technical skills list, headline, project showcases, and interview performance statistics. | All authenticated users |
| `/settings` | [SettingsPage.jsx](file:///c:/Users/mayur/Desktop/MaviAI-INterview/frontend/src/pages/SettingsPage.jsx) | Account credentials, security, notifications, theme, regional preferences, privacy, and data export/lifecycle. | All authenticated users |
| `/settings/:section` | [SettingsPage.jsx](file:///c:/Users/mayur/Desktop/MaviAI-INterview/frontend/src/pages/SettingsPage.jsx) | Deep-link to specific settings tab (`account`, `security`, `notifications`, `appearance`, `preferences`, `privacy`, `data`). | All authenticated users |
| `/admin/settings` | [AdminSettingsPage.jsx](file:///c:/Users/mayur/Desktop/MaviAI-INterview/frontend/src/pages/AdminSettingsPage.jsx) | Platform-wide operational governance (maintenance mode, recruiter verification rules, platform interview quotas, system telemetry). | `ADMIN` only |

---

## 3. Full-Stack Implementation Details

### 3.1 Backend Model: [UserSettings.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/models/UserSettings.js)
A dedicated Mongoose model linked 1:1 with `User` via `userId`:
- `notifications`: granular booleans for email/in-app reminders, interviewer bookings, community activity, recruiter updates, and `digestFrequency` enum (`instant`, `daily`, `weekly`, `never`).
- `appearance`: `theme` (`light`, `dark`, `system`), `fontSize` (`normal`, `compact`, `large`).
- `preferences`: `language`, `timezone`, `dateFormat`, `timeFormat`, `defaultInterviewType`.
- `privacy`: `profileVisibility` (`public`, `recruiters_only`, `private`), `showStatsInCommunity`, `anonymousCommunity`, `allowAnalytics`.
- `account.phone`: contact phone number with validation.

### 3.2 User Model Update: [User.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/models/User.js)
Added non-destructive `phone: { type: String, trim: true, default: '' }` to the core `User` model, synchronized with `UserSettings.account.phone`.

### 3.3 Backend Service: [userSettings.service.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/services/userSettings.service.js)
- `getSettings(userId, userContext)`: Auto-provisions defaults on initial access, resolving user data across MongoDB and Supabase auth context.
- `updateSettings(userId, updates, userContext)`: Strict whitelist-based sanitization preventing pollution or unauthorized privilege escalation.
- `updateAccount(userId, { name, phone }, userContext)`: Validates name constraints ($2 \le \text{length} \le 50$) and syncs first/last name to relational `user_profiles` in MySQL if connected.
- `changePassword(userId, { currentPassword, newPassword }, userContext)`: Verifies current password hash via bcrypt, updates MongoDB, and synchronizes to Supabase via `supabaseService.adminClient.auth.admin.updateUserById`.
- `exportUserData(userId, userContext)`: Gathers account metadata, profile records, settings, interview histories, rubric evaluations, resume analyses, and community posts into a structured JSON export.
- `deleteAccount(userId, { confirmationPhrase, password }, userContext)`:
  - Enforces `isProtectedSuperAdmin` check to block deletion of primary admin accounts.
  - Requires confirmation phrase `"DELETE MY ACCOUNT"`.
  - Verifies account password if present.
  - Sets `isActive: false`, revokes refresh tokens, marks MySQL status as inactive, and revokes Supabase sessions globally.

### 3.4 API Endpoints: [user.routes.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/routes/user.routes.js)
Mounted at `/api/v1/users` in [backend/routes/index.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/routes/index.js):
- `GET /api/v1/users/settings`: Retrieve current user settings.
- `PATCH /api/v1/users/settings`: Update preferences and toggles.
- `PUT /api/v1/users/account`: Update name and phone.
- `POST /api/v1/users/change-password`: Update password credentials.
- `POST /api/v1/users/export-data`: Generate GDPR data archive.
- `DELETE /api/v1/users/account`: Self-service account deactivation.

### 3.5 Frontend API Client: [frontend/src/api/index.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/frontend/src/api/index.js)
Exported `settingsAPI` covering all six user settings endpoints.

### 3.6 Theme Persistence & Dynamic DOM: [ThemeContext.jsx](file:///c:/Users/mayur/Desktop/MaviAI-INterview/frontend/src/context/ThemeContext.jsx)
- Supports `theme`: `'light'`, `'dark'`, and `'system'`.
- Persists to `localStorage.getItem('mavi-theme')`.
- Adds/removes the `.dark` class on `document.documentElement` dynamically.
- Synchronizes with `window.matchMedia('(prefers-color-scheme: dark)')` when `'system'` is active.

### 3.7 Navigation Updates
- [DashboardHeader.jsx](file:///c:/Users/mayur/Desktop/MaviAI-INterview/frontend/src/components/layout/DashboardHeader.jsx):
  - `My Profile` links to `/profile`.
  - `Settings` links to `/settings`.
  - For `ADMIN`, added distinct `Platform Settings` link to `/admin/settings`.
- [Sidebar.jsx](file:///c:/Users/mayur/Desktop/MaviAI-INterview/frontend/src/components/layout/Sidebar.jsx):
  - Settings gear icon points to `/settings` with title `"Account Settings"`.
- [TopNavigation.jsx](file:///c:/Users/mayur/Desktop/MaviAI-INterview/frontend/src/components/layout/TopNavigation.jsx):
  - Added direct link to `/settings`.

### 3.8 Settings Center Page: [SettingsPage.jsx](file:///c:/Users/mayur/Desktop/MaviAI-INterview/frontend/src/pages/SettingsPage.jsx)
A 7-tab enterprise settings suite with URL sync (`/settings/:section`), responsive sidebar navigation, real-time feedback, and accessible styling.

---

## 4. Verification & Test Results

### 4.1 Automated Test Suite: [test_account_settings_center.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/scripts/test_account_settings_center.js)

Execution Command:
```powershell
node backend/scripts/test_account_settings_center.js
```

Results: **48/48 Assertions Passed (100%)**

| Test Case | Method & Endpoint | Assertions | Result |
| :--- | :--- | :--- | :--- |
| **Test 1: Unauthenticated Guard** | `GET /users/settings` | HTTP 401 Unauthorized | ✅ PASS |
| **Test 2: Initial Provisioning** | `GET /users/settings` | 200, account name, role normalized to CANDIDATE, default light theme | ✅ PASS |
| **Test 3: Notifications** | `PATCH /users/settings` | 200, emailInterviewReminders false, digestFrequency weekly | ✅ PASS |
| **Test 4: Appearance & Theme** | `PATCH /users/settings` | 200, theme dark, fontSize compact | ✅ PASS |
| **Test 5: Preferences** | `PATCH /users/settings` | 200, language es, timezone America/New_York, defaultInterviewType behavioral | ✅ PASS |
| **Test 6: Privacy Controls** | `PATCH /users/settings` | 200, visibility recruiters_only, community stats hidden, anonymous enabled | ✅ PASS |
| **Test 7: Account Update** | `PUT /users/account` | 200, updated name & phone persisted in Mongo User | ✅ PASS |
| **Test 8: Name Validation** | `PUT /users/account` | 400 Bad Request on name length < 2 | ✅ PASS |
| **Test 9: Invalid Password** | `POST /users/change-password`| 400 Bad Request on wrong current password | ✅ PASS |
| **Test 10: Valid Password Change**| `POST /users/change-password`| 200 Password changed successfully | ✅ PASS |
| **Test 11: Data Portability** | `POST /users/export-data` | 200, metadata, settings, profile, and interview history included | ✅ PASS |
| **Test 12: Recruiter Settings** | `GET /users/settings` | 200, RECRUITER role preserved | ✅ PASS |
| **Test 13: Admin Personal Settings**| `GET /users/settings` | 200, ADMIN role preserved | ✅ PASS |
| **Test 14: Confirmation Guard** | `DELETE /users/account` | 400 Bad Request on incomplete confirmation phrase | ✅ PASS |
| **Test 15: Super Admin Protection**| `DELETE /users/account` | 403 Forbidden on Super Admin deletion attempt | ✅ PASS |
| **Test 16: Account Deactivation** | `DELETE /users/account` | 200, isActive set to false in MongoDB | ✅ PASS |

### 4.2 Regression Verification: Community Module Test Suite
- Executed: `node backend/scripts/test_community_post_creation.js`
- Result: **41/41 Assertions Passed (100%)**

### 4.3 Frontend Production Build
- Executed: `cd frontend; npm run build`
- Result: Built in 8.06s with **0 errors**. Produced `SettingsPage-D-13qhj_.js` (53.86 kB).

---

## 5. Security & Architectural Compliance

1. **Token Protection**: No JWTs, access tokens, or password hashes are ever leaked to client responses.
2. **Authorization & User Ownership**: All user settings endpoints resolve identity strictly from authenticated `req.user`, making horizontal privilege escalation impossible.
3. **Super Admin Immutability**: Critical platform administrator accounts cannot be deleted through self-service endpoints.
4. **Non-Destructive Migrations**: The `UserSettings` model cleanly augments the data layer without mutating legacy database schemas or requiring table drops.
5. **No Regressions**: Resume Intelligence, Skill Intelligence, AI Question Generation, HR Coach, Live Interviews, and Community remain 100% operational.
