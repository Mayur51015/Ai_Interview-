/**
 * Automated Test Suite: Community Post Creation & Feature Regression
 *
 * Verifies:
 * 1. Valid post creation.
 * 2. Missing required content.
 * 3. Empty content (whitespace only).
 * 4. Missing / short title.
 * 5. Invalid / unsupported category.
 * 6. Unsupported post type.
 * 7. Invalid payload data types.
 * 8. Unauthenticated request.
 * 9. Suspended user rejection.
 * 10. Successful database persistence.
 * 11. Content alias normalization (body/text -> content).
 * 12. Community feed displaying the new post.
 * 13. Like/unlike toggle functionality.
 * 14. Comment creation and retrieval.
 * 15. Single post retrieval (getPost / getPostById).
 */

const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const Post = require('../models/Post');
const Comment = require('../models/Comment');

let passedTests = 0;
let totalTests = 0;

function assert(condition, message) {
  totalTests++;
  if (!condition) {
    console.error(`❌ FAIL: ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  }
  passedTests++;
  console.log(`✅ PASS: ${message}`);
}

async function runCommunityTestSuite() {
  console.log('================================================================');
  console.log('COMMUNITY MODULE: POST CREATION & REGRESSION TEST SUITE');
  console.log('================================================================\n');

  const BASE_URL = 'http://localhost:5000/api/v1';

  // Connect to MongoDB
  await mongoose.connect(env.MONGODB_URI || 'mongodb://localhost:27017/mavi-interview');

  // Find or create test candidate
  let candidate = await User.findOne({ email: 'community_candidate@mavi.test' });
  if (!candidate) {
    candidate = await User.create({
      name: 'Community Candidate',
      email: 'community_candidate@mavi.test',
      role: 'user',
      isActive: true,
    });
  }

  const candidateToken = jwt.sign(
    { userId: candidate._id.toString(), role: 'candidate' },
    env.JWT_SECRET,
    { expiresIn: '1h' }
  );

  const suspendedToken = jwt.sign(
    { userId: candidate._id.toString(), role: 'candidate', status: 'suspended' },
    env.JWT_SECRET,
    { expiresIn: '1h' }
  );

  let createdPostId = null;

  try {
    // ── TEST 1: VALID POST CREATION ──────────────────────────────────────────
    console.log('--- Test 1: Valid Post Creation ---');
    const validPayload = {
      title: 'Top 5 Tips for System Design Interviews in 2026',
      content: 'Here are the key distributed systems patterns every candidate should master: load balancing, caching tiers, database sharding, and message queues.',
      type: 'tip',
      tags: ['system-design', 'architecture', 'scalability'],
    };

    const res1 = await fetch(`${BASE_URL}/community/posts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${candidateToken}`,
      },
      body: JSON.stringify(validPayload),
    });

    const data1 = await res1.json();
    assert(res1.status === 201, `Valid post created with HTTP 201 (got ${res1.status})`);
    assert(data1.success === true, 'Response indicates success: true');
    assert(data1.data?.post?.title === validPayload.title, 'Post title matches submitted payload');
    assert(data1.data?.post?.author === candidate._id.toString(), 'Post author matches authenticated candidate ID server-side');
    assert(Array.isArray(data1.data?.post?.tags) && data1.data.post.tags.length === 3, 'Post tags correctly stored');

    createdPostId = data1.data.post._id;

    // ── TEST 2: MISSING REQUIRED CONTENT ─────────────────────────────────────
    console.log('\n--- Test 2: Missing Required Content ---');
    const res2 = await fetch(`${BASE_URL}/community/posts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${candidateToken}`,
      },
      body: JSON.stringify({
        title: 'Valid title for post',
      }),
    });
    const data2 = await res2.json();
    assert(res2.status === 400, `Missing content returns HTTP 400 (got ${res2.status})`);
    assert(data2.errors?.some((e) => e.field === 'content'), 'Error details specify "content" field');

    // ── TEST 3: EMPTY CONTENT (WHITESPACE ONLY) ──────────────────────────────
    console.log('\n--- Test 3: Empty Content (Whitespace Only) ---');
    const res3 = await fetch(`${BASE_URL}/community/posts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${candidateToken}`,
      },
      body: JSON.stringify({
        title: 'Valid title for post',
        content: '          ',
      }),
    });
    const data3 = await res3.json();
    assert(res3.status === 400, `Whitespace-only content returns HTTP 400 (got ${res3.status})`);
    assert(data3.errors?.some((e) => e.field === 'content'), 'Error details specify "content" field');

    // ── TEST 4: MISSING OR SHORT TITLE ───────────────────────────────────────
    console.log('\n--- Test 4: Missing or Short Title (<5 chars) ---');
    const res4 = await fetch(`${BASE_URL}/community/posts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${candidateToken}`,
      },
      body: JSON.stringify({
        title: 'Help',
        content: 'This is a substantive post body explaining the issue in detail.',
      }),
    });
    const data4 = await res4.json();
    assert(res4.status === 400, `Short title (4 chars) returns HTTP 400 (got ${res4.status})`);
    assert(data4.errors?.some((e) => e.field === 'title'), 'Error details specify "title" field');

    // ── TEST 5: INVALID / UNSUPPORTED CATEGORY ───────────────────────────────
    console.log('\n--- Test 5: Invalid / Unsupported Category ---');
    const res5 = await fetch(`${BASE_URL}/community/posts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${candidateToken}`,
      },
      body: JSON.stringify({
        title: 'Valid title about coding',
        content: 'This is a substantive post body explaining the issue in detail.',
        category: 'unsupported_gaming_category',
      }),
    });
    const data5 = await res5.json();
    assert(res5.status === 400, `Unsupported category returns HTTP 400 (got ${res5.status})`);
    assert(data5.errors?.some((e) => e.field === 'category' && e.message.includes('Unsupported category')), 'Error clearly rejects unsupported category');

    // ── TEST 6: UNSUPPORTED POST TYPE ────────────────────────────────────────
    console.log('\n--- Test 6: Unsupported Post Type ---');
    const res6 = await fetch(`${BASE_URL}/community/posts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${candidateToken}`,
      },
      body: JSON.stringify({
        title: 'Valid title about coding',
        content: 'This is a substantive post body explaining the issue in detail.',
        type: 'unsupported_meme_type',
      }),
    });
    const data6 = await res6.json();
    assert(res6.status === 400, `Unsupported post type returns HTTP 400 (got ${res6.status})`);
    assert(data6.errors?.some((e) => e.field === 'type'), 'Error details specify "type" field');

    // ── TEST 7: INVALID PAYLOAD DATA TYPES (>5 tags, title as object) ────────
    console.log('\n--- Test 7: Invalid Payload Data Types ---');
    const res7 = await fetch(`${BASE_URL}/community/posts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${candidateToken}`,
      },
      body: JSON.stringify({
        title: 'Valid title about coding',
        content: 'This is a substantive post body explaining the issue in detail.',
        tags: ['one', 'two', 'three', 'four', 'five', 'six'], // 6 tags (> 5 max)
      }),
    });
    const data7 = await res7.json();
    assert(res7.status === 400, `More than 5 tags returns HTTP 400 (got ${res7.status})`);
    assert(data7.errors?.some((e) => e.field === 'tags'), 'Error details specify "tags" field');

    // ── TEST 8: UNAUTHENTICATED REQUEST ──────────────────────────────────────
    console.log('\n--- Test 8: Unauthenticated Request ---');
    const res8 = await fetch(`${BASE_URL}/community/posts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(validPayload),
    });
    assert(res8.status === 401, `Unauthenticated request rejected with HTTP 401 (got ${res8.status})`);

    // ── TEST 9: SUSPENDED USER REJECTION ─────────────────────────────────────
    console.log('\n--- Test 9: Suspended User Rejection ---');
    const res9 = await fetch(`${BASE_URL}/community/posts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${suspendedToken}`,
      },
      body: JSON.stringify(validPayload),
    });
    assert(res9.status === 403, `Suspended user request rejected with HTTP 403 (got ${res9.status})`);

    // ── TEST 10: SUCCESSFUL DATABASE PERSISTENCE ─────────────────────────────
    console.log('\n--- Test 10: Database Persistence Verification ---');
    const dbPost = await Post.findById(createdPostId);
    assert(dbPost !== null, 'Post record exists in MongoDB');
    assert(dbPost.author.toString() === candidate._id.toString(), 'Persisted author matches candidate ObjectId');
    assert(dbPost.isVisible === true, 'Post is marked isVisible: true');
    assert(dbPost.likeCount === 0, 'Initial likeCount is 0');
    assert(dbPost.commentCount === 0, 'Initial commentCount is 0');

    // ── TEST 11: CONTENT ALIAS NORMALIZATION (body -> content) ───────────────
    console.log('\n--- Test 11: Content Alias Normalization ---');
    const aliasPayload = {
      title: 'Question regarding React hooks lifecycle',
      body: 'Can someone explain when useEffect cleanup runs relative to the next render pass?',
      type: 'question',
      tags: ['react', 'hooks'],
    };
    const res11 = await fetch(`${BASE_URL}/community/posts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${candidateToken}`,
      },
      body: JSON.stringify(aliasPayload),
    });
    const data11 = await res11.json();
    assert(res11.status === 201, `Post with body alias accepted with HTTP 201 (got ${res11.status})`);
    assert(data11.data?.post?.content === aliasPayload.body, 'Content field correctly normalized from body');

    // ── TEST 12: COMMUNITY FEED DISPLAYING NEW POST ──────────────────────────
    console.log('\n--- Test 12: Community Feed Retrieval ---');
    const feedRes = await fetch(`${BASE_URL}/community/posts?limit=20`);
    const feedData = await feedRes.json();
    assert(feedRes.status === 200, `Feed retrieved with HTTP 200 (got ${feedRes.status})`);
    assert(Array.isArray(feedData.data), 'Feed returns array of posts');
    const foundCreated = feedData.data.some((p) => p._id === createdPostId);
    assert(foundCreated, 'Newly created post is visible in community feed');

    // ── TEST 13: GET SINGLE POST (getPost & getPostById alias) ───────────────
    console.log('\n--- Test 13: Single Post Retrieval ---');
    const singleRes = await fetch(`${BASE_URL}/community/posts/${createdPostId}`);
    const singleData = await singleRes.json();
    assert(singleRes.status === 200, `Single post retrieved with HTTP 200 (got ${singleRes.status})`);
    assert(singleData.data?.post?._id === createdPostId, 'Retrieved post ID matches');
    assert(singleData.data?.post?.title === validPayload.title, 'Retrieved post title matches');

    // ── TEST 14: LIKE / UNLIKE TOGGLE ────────────────────────────────────────
    console.log('\n--- Test 14: Like / Unlike Toggle ---');
    const likeRes = await fetch(`${BASE_URL}/community/posts/${createdPostId}/like`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${candidateToken}`,
      },
    });
    const likeData = await likeRes.json();
    assert(likeRes.status === 200, `Like toggled with HTTP 200 (got ${likeRes.status})`);
    assert(likeData.data?.liked === true, 'Post state is liked: true');
    assert(likeData.data?.likeCount === 1, 'likeCount incremented to 1');

    // Unlike
    const unlikeRes = await fetch(`${BASE_URL}/community/posts/${createdPostId}/like`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${candidateToken}`,
      },
    });
    const unlikeData = await unlikeRes.json();
    assert(unlikeData.data?.liked === false, 'Post state toggled back to liked: false');
    assert(unlikeData.data?.likeCount === 0, 'likeCount decremented back to 0');

    // ── TEST 15: COMMENT CREATION AND RETRIEVAL ──────────────────────────────
    console.log('\n--- Test 15: Comment Creation and Retrieval ---');
    const commentRes = await fetch(`${BASE_URL}/community/posts/${createdPostId}/comments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${candidateToken}`,
      },
      body: JSON.stringify({
        content: 'Great tips! I also recommend practicing Alex Xu System Design books.',
      }),
    });
    const commentData = await commentRes.json();
    assert(commentRes.status === 201, `Comment created with HTTP 201 (got ${commentRes.status})`);
    assert(commentData.data?.comment?.content.includes('Alex Xu'), 'Comment content persisted correctly');

    const getCommentsRes = await fetch(`${BASE_URL}/community/posts/${createdPostId}/comments`);
    const getCommentsData = await getCommentsRes.json();
    assert(getCommentsRes.status === 200, `Comments retrieved with HTTP 200 (got ${getCommentsRes.status})`);
    assert(Array.isArray(getCommentsData.data) && getCommentsData.data.length >= 1, 'Comments array returned with new comment');

    console.log('\n================================================================');
    console.log(`ALL ${passedTests}/${totalTests} COMMUNITY TESTS PASSED SUCCESSFULLY!`);
    console.log('================================================================\n');
  } finally {
    // Clean up created test posts and comments
    if (createdPostId) {
      await Post.findByIdAndDelete(createdPostId);
      await Comment.deleteMany({ postId: createdPostId });
    }
    await Post.deleteMany({ title: 'Question regarding React hooks lifecycle' });
    await User.deleteOne({ email: 'community_candidate@mavi.test' });
    await mongoose.disconnect();
  }
}

runCommunityTestSuite().catch((err) => {
  console.error('Test suite failed:', err);
  process.exit(1);
});
