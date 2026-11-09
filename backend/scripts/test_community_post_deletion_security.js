const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
require('../models/User');
require('../models/Post');
require('../models/Comment');

const API_BASE = 'http://localhost:5000/api/v1';
const MONGO_URI = env.MONGODB_URI || 'mongodb://localhost:27017/mavi-interview';
const JWT_SECRET = env.JWT_SECRET || 'your-super-secret-jwt-key-change-in-production-min-32-chars';

let passed = 0;
let failed = 0;

function assert(condition, testName, details = '') {
  if (condition) {
    console.log(`✅ PASS: ${testName}`);
    passed++;
  } else {
    console.error(`❌ FAIL: ${testName} - ${details}`);
    failed++;
  }
}

async function apiRequest(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint}`;
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  const fetchOptions = {
    method: options.method || 'GET',
    headers,
  };
  if (options.body) {
    fetchOptions.body = JSON.stringify(options.body);
  }
  const response = await fetch(url, fetchOptions);
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  return {
    status: response.status,
    ok: response.ok,
    data,
  };
}

async function runTestSuite() {
  console.log('\n================================================================');
  console.log('COMMUNITY MODULE: OWNER-BASED POST DELETION & SECURITY SUITE');
  console.log('================================================================\n');

  await mongoose.connect(MONGO_URI);
  const User = mongoose.model('User');
  const Post = mongoose.model('Post');
  const Comment = mongoose.model('Comment');

  // Setup Test Users: Owner Candidate, Other Candidate, Admin User
  let ownerUser = await User.findOne({ email: 'owner.candidate@mavi.test' });
  if (!ownerUser) {
    ownerUser = await User.create({
      name: 'Post Owner Candidate',
      email: 'owner.candidate@mavi.test',
      role: 'user',
      isActive: true,
    });
  }

  let otherUser = await User.findOne({ email: 'other.candidate@mavi.test' });
  if (!otherUser) {
    otherUser = await User.create({
      name: 'Other Candidate',
      email: 'other.candidate@mavi.test',
      role: 'user',
      isActive: true,
    });
  }

  let adminUser = await User.findOne({ email: 'admin.moderator@mavi.test' });
  if (!adminUser) {
    adminUser = await User.create({
      name: 'Community Moderator Admin',
      email: 'admin.moderator@mavi.test',
      role: 'admin',
      isActive: true,
    });
  }

  const ownerToken = jwt.sign(
    { userId: ownerUser._id.toString(), role: 'candidate', roles: ['Candidate'], status: 'active' },
    JWT_SECRET,
    { expiresIn: '1h' }
  );

  const otherToken = jwt.sign(
    { userId: otherUser._id.toString(), role: 'candidate', roles: ['Candidate'], status: 'active' },
    JWT_SECRET,
    { expiresIn: '1h' }
  );

  const adminToken = jwt.sign(
    { userId: adminUser._id.toString(), role: 'admin', roles: ['Admin'], status: 'active' },
    JWT_SECRET,
    { expiresIn: '1h' }
  );

  // ---------------------------------------------------------------------------
  // Step 1: Create a Post Owned by Owner
  // ---------------------------------------------------------------------------
  console.log('--- Step 1: Create Post by Owner ---');
  const createRes = await apiRequest('/community/posts', {
    method: 'POST',
    headers: { Authorization: `Bearer ${ownerToken}` },
    body: {
      title: 'Distributed Systems & Caching Architectures Discussion',
      content: 'Here is a comprehensive breakdown of Redis caching patterns including cache-aside, write-through, and cache stampede prevention.',
      type: 'discussion',
      tags: ['caching', 'redis', 'system-design'],
    },
  });
  assert(createRes.status === 201, 'Owner creates post successfully with HTTP 201', `Got ${createRes.status}`);
  const post = createRes.data?.data?.post;
  assert(Boolean(post?._id), 'Created post has valid _id');
  const postId = post?._id;

  // Add a comment to the post
  const commentRes = await apiRequest(`/community/posts/${postId}/comments`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${otherToken}` },
    body: { content: 'Excellent explanation! What are your thoughts on cache penetration with Bloom filters?' },
  });
  assert(commentRes.status === 201, 'Other candidate can add a comment with HTTP 201');

  // Verify comment count in database
  const initialComments = await Comment.countDocuments({ postId, isVisible: true });
  assert(initialComments === 1, 'Initial visible comment count is 1 in database');

  // ---------------------------------------------------------------------------
  // Step 2: Unauthenticated Deletion Attempt (401)
  // ---------------------------------------------------------------------------
  console.log('\n--- Step 2: Unauthenticated Deletion Attempt ---');
  const unauthRes = await apiRequest(`/community/posts/${postId}`, {
    method: 'DELETE',
  });
  assert(unauthRes.status === 401, 'Unauthenticated deletion request rejected with HTTP 401', `Got ${unauthRes.status}`);

  // ---------------------------------------------------------------------------
  // Step 3: Non-Owner Deletion Attempt (403 Forbidden)
  // ---------------------------------------------------------------------------
  console.log('\n--- Step 3: Non-Owner Deletion Attempt (Authorization Guard) ---');
  const nonOwnerRes = await apiRequest(`/community/posts/${postId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${otherToken}` },
  });
  assert(nonOwnerRes.status === 403, 'Non-owner deletion request rejected with HTTP 403 Forbidden', `Got ${nonOwnerRes.status}`);
  assert(
    nonOwnerRes.data?.message?.includes('permission') || nonOwnerRes.data?.message?.includes('author'),
    'Error message explicitly states permission / ownership rejection'
  );

  // Verify post is still visible
  const postCheck1 = await Post.findById(postId);
  assert(postCheck1.isVisible === true, 'Post remains visible in database after rejected non-owner attempt');

  // ---------------------------------------------------------------------------
  // Step 4: Invalid Post ID Rejection (400 Bad Request)
  // ---------------------------------------------------------------------------
  console.log('\n--- Step 4: Invalid Post ID Format Validation ---');
  const invalidIdRes = await apiRequest('/community/posts/not-a-valid-mongo-id', {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${ownerToken}` },
  });
  assert(invalidIdRes.status === 400, 'Malformed post ID rejected with HTTP 400 Bad Request', `Got ${invalidIdRes.status}`);

  // ---------------------------------------------------------------------------
  // Step 5: Non-Existent Post ID (404 Not Found)
  // ---------------------------------------------------------------------------
  console.log('\n--- Step 5: Non-Existent Post ID Handling ---');
  const fakeId = new mongoose.Types.ObjectId().toString();
  const notFoundRes = await apiRequest(`/community/posts/${fakeId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${ownerToken}` },
  });
  assert(notFoundRes.status === 404, 'Non-existent post returns HTTP 404 Not Found', `Got ${notFoundRes.status}`);

  // ---------------------------------------------------------------------------
  // Step 6: Owner Deletes Own Post (200 Success)
  // ---------------------------------------------------------------------------
  console.log('\n--- Step 6: Legitimate Owner Deletes Own Post ---');
  const deleteRes = await apiRequest(`/community/posts/${postId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${ownerToken}` },
  });
  assert(deleteRes.status === 200, 'Owner successfully deletes post with HTTP 200', `Got ${deleteRes.status}`);
  assert(deleteRes.data?.success === true, 'Response payload indicates success: true');

  // ---------------------------------------------------------------------------
  // Step 7: Database State & Referential Integrity Verification
  // ---------------------------------------------------------------------------
  console.log('\n--- Step 7: Data Integrity & Soft-Delete Verification ---');
  const deletedPostDoc = await Post.findById(postId);
  assert(deletedPostDoc !== null, 'Post record preserved in database for audit integrity');
  assert(deletedPostDoc.isVisible === false, 'Post status updated to isVisible: false (soft-delete)');

  // Verify comments on the deleted post are also soft-deleted
  const commentsAfterDelete = await Comment.find({ postId });
  assert(commentsAfterDelete.length > 0, 'Comment records preserved in database');
  assert(commentsAfterDelete.every((c) => c.isVisible === false), 'All associated comments set to isVisible: false');

  // ---------------------------------------------------------------------------
  // Step 8: Already-Deleted Post Cannot Be Deleted Again (404 Not Found)
  // ---------------------------------------------------------------------------
  console.log('\n--- Step 8: Re-Deletion of Soft-Deleted Post Rejection ---');
  const reDeleteRes = await apiRequest(`/community/posts/${postId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${ownerToken}` },
  });
  assert(reDeleteRes.status === 404, 'Already-deleted post rejected with HTTP 404 Not Found', `Got ${reDeleteRes.status}`);

  // ---------------------------------------------------------------------------
  // Step 9: Feed Exclusion Verification
  // ---------------------------------------------------------------------------
  console.log('\n--- Step 9: Feed Exclusion Verification ---');
  const feedRes = await apiRequest('/community/posts?limit=50');
  assert(feedRes.status === 200, 'Feed retrieved with HTTP 200');
  const feedPosts = feedRes.data?.data || [];
  const foundInFeed = feedPosts.some((p) => p._id.toString() === postId.toString());
  assert(foundInFeed === false, 'Soft-deleted post is excluded from public community feed');

  // ---------------------------------------------------------------------------
  // Step 10: Admin / Staff Moderation Deletion Capability
  // ---------------------------------------------------------------------------
  console.log('\n--- Step 10: Admin / Moderator Deletion Permission ---');
  // Create another post by owner
  const post2Res = await apiRequest('/community/posts', {
    method: 'POST',
    headers: { Authorization: `Bearer ${ownerToken}` },
    body: {
      title: 'Spam or Offensive Post Simulation for Moderator Review',
      content: 'This post is created specifically to verify that platform administrators can moderate and delete community posts.',
      type: 'discussion',
      tags: ['moderation-test'],
    },
  });
  assert(post2Res.status === 201, 'Moderation test post created with HTTP 201');
  const post2Id = post2Res.data?.data?.post?._id;

  // Admin deletes post
  const adminDeleteRes = await apiRequest(`/community/posts/${post2Id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert(adminDeleteRes.status === 200, 'Admin / Moderator successfully deletes post with HTTP 200');
  const post2Doc = await Post.findById(post2Id);
  assert(post2Doc.isVisible === false, 'Post moderated and soft-deleted by admin');

  // ---------------------------------------------------------------------------
  // Step 11: Like & Comment Operations on Active Post Regression
  // ---------------------------------------------------------------------------
  console.log('\n--- Step 11: Active Post Like & Comment Regression Verification ---');
  const activePostRes = await apiRequest('/community/posts', {
    method: 'POST',
    headers: { Authorization: `Bearer ${ownerToken}` },
    body: {
      title: 'Top 3 Frontend Interview Questions in React 19',
      content: 'Let us discuss useActionState, useOptimistic, and Server Actions in React 19.',
      type: 'tip',
      tags: ['react', 'frontend', 'react19'],
    },
  });
  assert(activePostRes.status === 201, 'Active post created with HTTP 201');
  const activePostId = activePostRes.data?.data?.post?._id;

  // Toggle Like
  const likeRes = await apiRequest(`/community/posts/${activePostId}/like`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${otherToken}` },
  });
  assert(likeRes.status === 200, 'Post like toggled with HTTP 200');
  assert(likeRes.data?.data?.liked === true, 'Liked status is true');

  // Add Comment
  const addComRes = await apiRequest(`/community/posts/${activePostId}/comments`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${otherToken}` },
    body: { content: 'useActionState simplifies async form handling significantly!' },
  });
  assert(addComRes.status === 201, 'Comment added with HTTP 201');

  // Retrieve Comments
  const getComRes = await apiRequest(`/community/posts/${activePostId}/comments`);
  assert(getComRes.status === 200, 'Comments retrieved with HTTP 200');
  assert(getComRes.data?.data?.length === 1, 'Comments array contains newly added comment');

  await mongoose.disconnect();

  console.log('\n================================================================');
  console.log(`TEST RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log('================================================================\n');

  process.exit(failed > 0 ? 1 : 0);
}

runTestSuite().catch((err) => {
  console.error('Test suite uncaught error:', err);
  process.exit(1);
});
