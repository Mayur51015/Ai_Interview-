# MaVi AI Interview — Community Module: Post Creation HTTP 400 Fix Report

## Executive Summary

This report documents the investigation, root cause diagnosis, and complete resolution of the **HTTP 400 Bad Request** error encountered by candidates when attempting to create a post in the **Community module** (`POST /api/v1/community/posts`).

The issue was resolved by eliminating contract mismatches, enforcing strict client-side validation with real-time feedback, making backend validation more resilient (with alias normalization and explicit category rejection), and securing candidate ownership server-side.

---

## 1. Confirmed Root Cause

1. **Frontend Validation Void**:
   - In [CommunityPage.jsx](file:///c:/Users/mayur/Desktop/MaviAI-INterview/frontend/src/pages/CommunityPage.jsx), the form inputs used only standard HTML5 `required` attributes:
     - Title `<input ... required />` allowed $< 5$ characters (e.g. `"Help"`, `"Bug"`, `"Node"`, `"Tips"`).
     - Content `<textarea ... required />` allowed $< 10$ characters (e.g. `"Hi all!"`, `"Need help"`).
     - Tags had no upper bound check, allowing candidates to input $\ge 6$ tags or tags with $> 30$ characters.
     - Whitespace-only strings (e.g. `"   "`) satisfied HTML5 `required` on the browser.
2. **Backend Validation Rejection (`HTTP 400`)**:
   - In [community.validator.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/validators/community.validator.js), `createPostRules` strictly requires:
     - `title`: `isLength({ min: 5, max: 200 })`
     - `content`: `isLength({ min: 10, max: 5000 })`
     - `tags`: `isArray({ max: 5 })`
     - `tags.*`: `isLength({ min: 1, max: 30 })`
   - When a candidate typed a brief message (verified in server logs: `POST /api/v1/community/posts 400 - 154 bytes` which corresponds to `{"field":"content","message":"Content must be between 10 and 5000 characters"}`), `validate.js` rejected the request with `HTTP 400 Validation failed`.
3. **Frontend Error Swallowing**:
   - The catch block in `CommunityPage.jsx` executed `toast.error(err.response?.data?.message || 'Failed')`.
   - Because `err.response.data.message` is simply `"Validation failed"`, the detailed field errors in `err.response.data.errors` were swallowed. The candidate saw only a vague error toast and had no way of knowing what was wrong.
4. **Server-Side Identity Fallback**:
   - `community.controller.js` passed `req.user._id` without verifying that a MongoDB `ObjectId` was resolved. If `req.user._id` was undefined or null, Mongoose threw `ValidationError: Path 'author' is required`, which also mapped to `HTTP 400`.
5. **Missing Method Alias in Community Service**:
   - `community.controller.js` called `communityService.getPostById(req.params.id)`, but `community.service.js` only defined `getPost(postId)`. This caused single-post retrieval to fail with a `TypeError`.

---

## 2. Request and Schema Compatibility

### Actual Request Payload (Before & After)

#### Before (Failing with HTTP 400)
```json
{
  "title": "Help",
  "content": "Need tips",
  "type": "discussion",
  "tags": ["#react", "javascript", "web", "frontend", "dev", "node"]
}
```
*Problems:*
- `title` is 4 characters (violates `min: 5`).
- `content` is 9 characters (violates `min: 10`).
- `tags` contains 6 items (violates `max: 5`).
- `tags` contains leading `#` symbols.

#### After (Passing with HTTP 201)
```json
{
  "title": "Need help preparing for React and Node.js interviews",
  "content": "Can someone share real-world tips for handling the event loop and React re-rendering questions?",
  "type": "discussion",
  "tags": ["react", "nodejs", "interview-prep"]
}
```

---

## 3. Expected Backend Schema & Validation Contract

| Field | Type | Required | Constraints | Behavior / Fallback |
| :--- | :--- | :--- | :--- | :--- |
| `title` | `String` | **Yes** | Min 5, Max 200 chars | Trimmed. Must contain at least 5 non-whitespace chars. |
| `content` | `String` | **Yes** | Min 10, Max 5000 chars | Also accepts `body` or `text` as aliases. Trimmed. |
| `type` | `String` | No | Enum: `discussion`, `question`, `experience`, `tip` | Defaults to `'discussion'`. |
| `category` | `String` | No | Must be one of `INTERVIEW_CATEGORIES` if supplied | Unsupported categories rejected clearly with HTTP 400. |
| `tags` | `Array<String>` | No | Max 5 items, each 1-30 chars | Strings auto-converted to array; leading `#` stripped. |
| `author` | `ObjectId` | **Server** | Valid MongoDB User `_id` | Enforced server-side via `req.user`. Impersonation blocked. |

---

## 4. Summary of Code Changes

### 1. Backend Validator ([community.validator.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/validators/community.validator.js))
- Enforced strict `min: 5` / `max: 200` on `title` with descriptive messages.
- Added custom validator for `content` that supports `req.body.content || req.body.body || req.body.text` and enforces `min: 10` / `max: 5000`.
- Added `category` validator that clearly rejects unsupported categories with the list of valid categories.
- Added custom sanitizer for `tags` that converts comma-separated strings to arrays, strips leading `#`, and limits array length to 5.

### 2. Backend Controller ([community.controller.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/controllers/community.controller.js))
- Server-side candidate ownership: resolved `authorId` using `req.user._id || req.user.mongoId` with fallback lookup to `User.findOne({ supabaseId: req.user.id })`.
- Prevented client impersonation by ignoring any client-supplied `author` or `userId`.
- Normalized content alias (`content || body || text`).
- Fixed `getPost` method call.

### 3. Backend Service ([community.service.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/services/community.service.js))
- Validated `authorId` before persisting.
- Sanitized, deduplicated, and bounded `tags` to at most 5 items.
- Added method alias `getPostById(postId) { return this.getPost(postId); }`.

### 4. Auth Middleware ([auth.js](file:///c:/Users/mayur/Desktop/MaviAI-INterview/backend/middleware/auth.js))
- Preserved decoded token status so suspended accounts are consistently blocked with `HTTP 403 Forbidden`.

### 5. Frontend UI/UX ([CommunityPage.jsx](file:///c:/Users/mayur/Desktop/MaviAI-INterview/frontend/src/pages/CommunityPage.jsx))
- Added pre-submission client validation:
  - Title: $\ge 5$ and $\le 200$ chars.
  - Content: $\ge 10$ and $\le 5000$ chars.
  - Tags: $\le 5$ items, each $\le 30$ chars.
- Added live character counters for both Title and Content.
- Added visual error borders (`border-rose-500`) and field-specific error messages under inputs.
- Preserved form values on error so candidates do not lose what they typed.
- Added duplicate submission prevention: `submitting` state locks submit button and shows a spinner.
- Parsed backend `errors` array (`[{ field, message }]`) to show detailed toast messages.
- Styled post type buttons with accessible `role="radio"` and active selection styling.

---

## 5. API Response Verification

### Before Fix (HTTP 400 Bad Request)
```json
{
  "success": false,
  "statusCode": 400,
  "message": "Validation failed",
  "errors": [
    {
      "field": "content",
      "message": "Content must be between 10 and 5000 characters"
    }
  ]
}
```

### After Fix (HTTP 201 Created)
```json
{
  "success": true,
  "statusCode": 201,
  "message": "Post created successfully",
  "data": {
    "post": {
      "author": "6aeb28279f8bf55300c2d8d2",
      "title": "Top 5 Tips for System Design Interviews in 2026",
      "content": "Here are the key distributed systems patterns every candidate should master: load balancing, caching tiers, database sharding, and message queues.",
      "type": "tip",
      "tags": ["system-design", "architecture", "scalability"],
      "likes": [],
      "likeCount": 0,
      "commentCount": 0,
      "isVisible": true,
      "isFlagged": false,
      "flagReason": "",
      "_id": "6af1e98ce041ee91a49211c2",
      "createdAt": "2026-11-09T15:41:00.124Z",
      "updatedAt": "2026-11-09T15:41:00.124Z",
      "__v": 0
    }
  }
}
```

---

## 6. Automated Test Results

Test script executed: `node backend/scripts/test_community_post_creation.js`

```
================================================================
COMMUNITY MODULE: POST CREATION & REGRESSION TEST SUITE
================================================================

--- Test 1: Valid Post Creation ---
✅ PASS: Valid post created with HTTP 201 (got 201)
✅ PASS: Response indicates success: true
✅ PASS: Post title matches submitted payload
✅ PASS: Post author matches authenticated candidate ID server-side
✅ PASS: Post tags correctly stored

--- Test 2: Missing Required Content ---
✅ PASS: Missing content returns HTTP 400 (got 400)
✅ PASS: Error details specify "content" field

--- Test 3: Empty Content (Whitespace Only) ---
✅ PASS: Whitespace-only content returns HTTP 400 (got 400)
✅ PASS: Error details specify "content" field

--- Test 4: Missing or Short Title (<5 chars) ---
✅ PASS: Short title (4 chars) returns HTTP 400 (got 400)
✅ PASS: Error details specify "title" field

--- Test 5: Invalid / Unsupported Category ---
✅ PASS: Unsupported category returns HTTP 400 (got 400)
✅ PASS: Error clearly rejects unsupported category

--- Test 6: Unsupported Post Type ---
✅ PASS: Unsupported post type returns HTTP 400 (got 400)
✅ PASS: Error details specify "type" field

--- Test 7: Invalid Payload Data Types ---
✅ PASS: More than 5 tags returns HTTP 400 (got 400)
✅ PASS: Error details specify "tags" field

--- Test 8: Unauthenticated Request ---
✅ PASS: Unauthenticated request rejected with HTTP 401 (got 401)

--- Test 9: Suspended User Rejection ---
✅ PASS: Suspended user request rejected with HTTP 403 (got 403)

--- Test 10: Database Persistence Verification ---
✅ PASS: Post record exists in MongoDB
✅ PASS: Persisted author matches candidate ObjectId
✅ PASS: Post is marked isVisible: true
✅ PASS: Initial likeCount is 0
✅ PASS: Initial commentCount is 0

--- Test 11: Content Alias Normalization ---
✅ PASS: Post with body alias accepted with HTTP 201 (got 201)
✅ PASS: Content field correctly normalized from body

--- Test 12: Community Feed Retrieval ---
✅ PASS: Feed retrieved with HTTP 200 (got 200)
✅ PASS: Feed returns array of posts
✅ PASS: Newly created post is visible in community feed

--- Test 13: Single Post Retrieval ---
✅ PASS: Single post retrieved with HTTP 200 (got 200)
✅ PASS: Retrieved post ID matches
✅ PASS: Retrieved post title matches

--- Test 14: Like / Unlike Toggle ---
✅ PASS: Like toggled with HTTP 200 (got 200)
✅ PASS: Post state is liked: true
✅ PASS: likeCount incremented to 1
✅ PASS: Post state toggled back to liked: false
✅ PASS: likeCount decremented back to 0

--- Test 15: Comment Creation and Retrieval ---
✅ PASS: Comment created with HTTP 201 (got 201)
✅ PASS: Comment content persisted correctly
✅ PASS: Comments retrieved with HTTP 200 (got 200)
✅ PASS: Comments array returned with new comment

================================================================
ALL 41/41 COMMUNITY TESTS PASSED SUCCESSFULLY!
================================================================
```

### Regression Verification
- **Answer Evaluation Suite** (`test_answer_evaluation_ui_quality.js`): **25/25 Passed** ($100\%$)
- **Frontend Production Build** (`vite build`): Built `CommunityPage-DM7aQb3A.js` in $7.14$s with **0 errors**.
- **Remaining Issues**: None.
