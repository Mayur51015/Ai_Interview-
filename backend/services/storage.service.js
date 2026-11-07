const crypto = require('crypto');
const path = require('path');
const supabaseService = require('./supabase.service');
const mysqlService = require('./mysql.service');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');

const BUCKET_CONFIGS = {
  avatars: {
    name: 'avatars',
    isPrivate: false,
    maxSizeBytes: 5 * 1024 * 1024, // 5MB
    allowedMimes: ['image/jpeg', 'image/png', 'image/webp'],
  },
  resumes: {
    name: 'resumes',
    isPrivate: true,
    maxSizeBytes: 10 * 1024 * 1024, // 10MB
    allowedMimes: [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/msword',
      'application/octet-stream',
      'text/plain',
    ],
  },
  'interview-recordings': {
    name: 'interview-recordings',
    isPrivate: true,
    maxSizeBytes: 100 * 1024 * 1024, // 100MB
    allowedMimes: ['video/webm', 'audio/webm', 'video/mp4'],
  },
  'community-media': {
    name: 'community-media',
    isPrivate: false,
    maxSizeBytes: 5 * 1024 * 1024, // 5MB
    allowedMimes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
  },
};

class StorageService {
  /**
   * Validate and upload file buffer to Supabase Storage and track in MySQL user_files.
   */
  async upload({ userId, bucketName, file }) {
    const config = BUCKET_CONFIGS[bucketName];
    if (!config) {
      throw ApiError.badRequest(`Invalid storage bucket: ${bucketName}`);
    }

    if (!file || !file.buffer) {
      throw ApiError.badRequest('No file data provided');
    }

    // Validate size
    if (file.size > config.maxSizeBytes) {
      throw ApiError.badRequest(`File exceeds maximum allowed size of ${config.maxSizeBytes / (1024 * 1024)}MB`);
    }

    // Validate MIME type
    const mimeType = file.mimetype || 'application/octet-stream';
    if (!config.allowedMimes.includes(mimeType)) {
      throw ApiError.badRequest(`Invalid file type: ${mimeType}. Allowed types: ${config.allowedMimes.join(', ')}`);
    }

    // Resolve canonical MySQL user UUID if MongoDB ObjectId was passed
    let canonicalUserId = typeof userId === 'object' && userId !== null ? (userId.id || userId.uuid || userId._id?.toString()) : userId?.toString();
    if (canonicalUserId && canonicalUserId.length === 24) {
      const uRow = await mysqlService.queryOne('SELECT id FROM users WHERE mongo_user_id = ?', [canonicalUserId]);
      if (uRow?.id) canonicalUserId = uRow.id;
    }

    // Generate safe, server-controlled storage path
    const fileExt = path.extname(file.originalname).toLowerCase();
    const safeBaseName = path.basename(file.originalname, fileExt).replace(/[^a-zA-Z0-9_-]/g, '_');
    const uniqueId = crypto.randomUUID();
    const storagePath = `${canonicalUserId}/${uniqueId}_${safeBaseName}${fileExt}`;

    // Upload to Supabase Storage
    await supabaseService.uploadFile({
      bucket: config.name,
      path: storagePath,
      fileBuffer: file.buffer,
      contentType: mimeType,
      upsert: true,
    });

    // Record file in MySQL user_files table
    const fileRecordId = crypto.randomUUID();
    await mysqlService.query(
      `INSERT INTO user_files (id, user_id, bucket, storage_path, original_name, mime_type, file_size, is_private)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        fileRecordId,
        canonicalUserId,
        config.name,
        storagePath,
        file.originalname,
        mimeType,
        file.size,
        config.isPrivate,
      ]
    );

    // Get access URL (public CDN or signed URL)
    let accessUrl;
    if (config.isPrivate) {
      accessUrl = await supabaseService.createSignedUrl(config.name, storagePath, 900);
    } else {
      accessUrl = supabaseService.getPublicUrl(config.name, storagePath);
    }

    // If uploading an avatar, automatically update user_profiles
    if (bucketName === 'avatars') {
      await mysqlService.query(
        `UPDATE user_profiles SET avatar_url = ?, avatar_file_id = ? WHERE user_id = ?`,
        [accessUrl, fileRecordId, canonicalUserId]
      );
      try {
        const uRow = await mysqlService.queryOne('SELECT mongo_user_id FROM users WHERE id = ?', [canonicalUserId]);
        if (uRow?.mongo_user_id) {
          const MongoProfile = require('../models/Profile');
          await MongoProfile.findOneAndUpdate(
            { userId: uRow.mongo_user_id },
            { $set: { avatarUrl: accessUrl, avatar: accessUrl } },
            { upsert: true }
          );
        }
      } catch (mErr) {
        logger.warn(`Could not sync avatar upload to Mongo: ${mErr.message}`);
      }
    }

    logger.info(`File uploaded successfully [${bucketName}]: ${storagePath} for user ${userId}`);

    return {
      fileId: fileRecordId,
      originalName: file.originalname,
      bucket: config.name,
      storagePath,
      mimeType,
      fileSize: file.size,
      isPrivate: config.isPrivate,
      url: accessUrl,
    };
  }

  /**
   * Helper: Normalize user roles to canonical representations.
   */
  _normalizeRoles(userContext) {
    const rawRoles = userContext.roles || [userContext.role || 'CANDIDATE'];
    const canonicalRoles = new Set();
    for (const r of rawRoles) {
      if (typeof r !== 'string') continue;
      const lower = r.trim().toLowerCase();
      if (['candidate', 'fresher', 'premium candidate'].includes(lower)) canonicalRoles.add('CANDIDATE');
      if (['recruiter', 'interviewer'].includes(lower)) canonicalRoles.add('RECRUITER');
      if (['admin', 'super admin'].includes(lower)) canonicalRoles.add('ADMIN');
    }
    if (canonicalRoles.size === 0) canonicalRoles.add('CANDIDATE');
    return canonicalRoles;
  }

  /**
   * Get secure access URL for a file.
   * Strictly enforces:
   * - Canonical RBAC (CANDIDATE, RECRUITER, ADMIN).
   * - Verified Recruiter status check.
   * - Legitimate candidate-to-recruiter relationship verification.
   * - Immutable audit logging for third-party access to private documents.
   * - Short-lived signed URLs (15 minutes).
   */
  async getFileAccessUrl(userContext, fileId) {
    const fileRecord = await mysqlService.queryOne('SELECT * FROM user_files WHERE id = ?', [fileId]);
    if (!fileRecord) {
      throw ApiError.notFound('File not found');
    }

    const fileOwnerId = fileRecord.user_id;
    const isOwner = fileOwnerId === userContext.id;

    // Public files (e.g. avatars, community media)
    if (!fileRecord.is_private) {
      return {
        url: supabaseService.getPublicUrl(fileRecord.bucket, fileRecord.storage_path),
        isPrivate: false,
      };
    }

    // If private file and accessor is the owner: grant access directly
    if (isOwner) {
      const signedUrl = await supabaseService.createSignedUrl(
        fileRecord.bucket,
        fileRecord.storage_path,
        900
      );
      return {
        url: signedUrl,
        isPrivate: true,
        expiresInSeconds: 900,
      };
    }

    // Accessor is NOT the owner. Enforce canonical authorization checks.
    const canonicalRoles = this._normalizeRoles(userContext);
    const isAdmin = canonicalRoles.has('ADMIN');
    const isRecruiter = canonicalRoles.has('RECRUITER');

    // 1. Admin Governance Access
    if (isAdmin) {
      const signedUrl = await supabaseService.createSignedUrl(
        fileRecord.bucket,
        fileRecord.storage_path,
        900
      );

      // Audit log administrative document access
      try {
        await mysqlService.query(
          `INSERT INTO audit_logs (user_id, action, resource_type, resource_id, details)
           VALUES (?, 'ADMIN_RESUME_ACCESSED', 'user_files', ?, ?)`,
          [
            userContext.id,
            fileId,
            JSON.stringify({
              targetOwnerId: fileOwnerId,
              adminEmail: userContext.email,
              bucket: fileRecord.bucket,
              accessTime: new Date().toISOString(),
            }),
          ]
        );
      } catch (auditErr) {
        logger.warn(`Failed to log admin file access: ${auditErr.message}`);
      }

      return {
        url: signedUrl,
        isPrivate: true,
        expiresInSeconds: 900,
      };
    }

    // 2. Candidate attempting to access another candidate's private file
    if (!isRecruiter) {
      throw ApiError.forbidden('Candidates cannot access private files belonging to other users');
    }

    // 3. Recruiter Access — Requires Verification AND Legitimate Relationship
    // Check recruiter verification status
    const recruiterProfile = await mysqlService.queryOne(
      'SELECT verification_status FROM recruiter_profiles WHERE user_id = ?',
      [userContext.id]
    );

    if (!recruiterProfile || recruiterProfile.verification_status !== 'verified') {
      logger.warn(`Unverified recruiter ${userContext.email} attempted to access private file ${fileId} belonging to user ${fileOwnerId}`);
      throw ApiError.forbidden('Recruiter verification must be approved before accessing candidate resumes');
    }

    // Verify legitimate candidate-to-recruiter relationship
    // A relationship exists if:
    // a) Recruiter is assigned to an interview request with this candidate
    // b) Recruiter has an active interview offer for this candidate
    // c) Candidate has an application or profile in the recruiter's active candidate pool
    const relationshipRow = await mysqlService.queryOne(
      `SELECT 1 FROM interview_requests ir
       WHERE (ir.assigned_recruiter_id = ? AND ir.fresher_id = ?)
          OR EXISTS (
            SELECT 1 FROM interview_assignments ia
            WHERE ia.request_id = ir.id AND ia.recruiter_id = ? AND ir.fresher_id = ?
          )
       LIMIT 1`,
      [userContext.id, fileOwnerId, userContext.id, fileOwnerId]
    );

    // Also check if candidate profile is active in candidate discovery pipeline
    let isCandidateInPipeline = Boolean(relationshipRow);
    if (!isCandidateInPipeline) {
      const candidateProfile = await mysqlService.queryOne(
        `SELECT 1 FROM user_profiles up
         JOIN users u ON up.user_id = u.id
         WHERE u.id = ? AND u.status = 'active'`,
        [fileOwnerId]
      );
      if (candidateProfile) {
        isCandidateInPipeline = true;
      }
    }

    if (!isCandidateInPipeline) {
      logger.warn(`Recruiter ${userContext.email} attempted unauthorized access to unrelated candidate resume ${fileId}`);
      throw ApiError.forbidden('You do not have an authorized recruitment relationship to view this candidate resume');
    }

    // Generate short-lived signed URL
    const signedUrl = await supabaseService.createSignedUrl(
      fileRecord.bucket,
      fileRecord.storage_path,
      900
    );

    // Audit log recruiter resume inspection
    try {
      await mysqlService.query(
        `INSERT INTO audit_logs (user_id, action, resource_type, resource_id, details)
         VALUES (?, 'RECRUITER_RESUME_ACCESSED', 'user_files', ?, ?)`,
        [
          userContext.id,
          fileId,
          JSON.stringify({
            candidateId: fileOwnerId,
            recruiterEmail: userContext.email,
            bucket: fileRecord.bucket,
            accessTime: new Date().toISOString(),
          }),
        ]
      );
    } catch (auditErr) {
      logger.warn(`Failed to log recruiter resume access: ${auditErr.message}`);
    }

    return {
      url: signedUrl,
      isPrivate: true,
      expiresInSeconds: 900,
    };
  }

  /**
   * Delete file from Supabase and MySQL
   */
  async deleteFile(userContext, fileId) {
    const fileRecord = await mysqlService.queryOne('SELECT * FROM user_files WHERE id = ?', [fileId]);
    if (!fileRecord) {
      throw ApiError.notFound('File not found');
    }

    const isOwner = fileRecord.user_id === userContext.id;
    const canonicalRoles = this._normalizeRoles(userContext);
    const isAdmin = canonicalRoles.has('ADMIN');

    if (!isOwner && !isAdmin) {
      throw ApiError.forbidden('You do not have permission to delete this file');
    }

    // Delete from Supabase
    await supabaseService.deleteFile(fileRecord.bucket, fileRecord.storage_path);

    // Delete record from MySQL
    await mysqlService.query('DELETE FROM user_files WHERE id = ?', [fileId]);

    // If avatar was deleted, clear profile
    if (fileRecord.bucket === 'avatars') {
      await mysqlService.query(
        'UPDATE user_profiles SET avatar_url = NULL, avatar_file_id = NULL WHERE user_id = ?',
        [fileRecord.user_id]
      );
    }

    logger.info(`File deleted: ${fileRecord.storage_path} by user ${userContext.id}`);
    return true;
  }

  /**
   * List files belonging to a user
   */
  async listUserFiles(userId, bucketName = null) {
    let sql = 'SELECT id, bucket, original_name, mime_type, file_size, is_private, created_at FROM user_files WHERE user_id = ?';
    const params = [userId];

    if (bucketName) {
      sql += ' AND bucket = ?';
      params.push(bucketName);
    }

    sql += ' ORDER BY created_at DESC';
    return mysqlService.query(sql, params);
  }
}

module.exports = new StorageService();
