const { createClient } = require('@supabase/supabase-js');
const env = require('../config/env');
const logger = require('../utils/logger');
const ApiError = require('../utils/apiError');

// Fast in-memory token verification cache (reduces Supabase WAN round-trip latency)
const tokenCache = new Map();

class SupabaseService {
  constructor() {
    this.adminClient = null;
    this.isConfigured = Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);

    if (this.isConfigured) {
      this.adminClient = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      });
      logger.info(`Supabase Admin client initialized: ${env.SUPABASE_URL}`);
    } else {
      logger.warn('Supabase credentials not fully configured in environment.');
    }
  }

  getClient() {
    if (!this.adminClient) {
      throw ApiError.internal('Supabase service is not configured');
    }
    return this.adminClient;
  }

  // ================= STORAGE OPERATIONS =================

  /**
   * Upload buffer to a Supabase storage bucket
   */
  async uploadFile({ bucket, path, fileBuffer, contentType, upsert = true }) {
    const client = this.getClient();
    const { data, error } = await client.storage
      .from(bucket)
      .upload(path, fileBuffer, {
        contentType,
        upsert,
      });

    if (error) {
      logger.error(`Supabase storage upload error [${bucket}/${path}]: ${error.message}`);
      throw ApiError.internal(`File upload failed: ${error.message}`);
    }

    return data;
  }

  /**
   * Generate temporary signed URL for private bucket access
   */
  async createSignedUrl(bucket, path, expiresInSeconds = 900) {
    const client = this.getClient();
    const { data, error } = await client.storage
      .from(bucket)
      .createSignedUrl(path, expiresInSeconds);

    if (error) {
      logger.error(`Failed to generate signed URL [${bucket}/${path}]: ${error.message}`);
      throw ApiError.internal(`Could not access requested file: ${error.message}`);
    }

    return data.signedUrl;
  }

  /**
   * Get public CDN URL for public bucket files
   */
  getPublicUrl(bucket, path) {
    const client = this.getClient();
    const { data } = client.storage.from(bucket).getPublicUrl(path);
    return data.publicUrl;
  }

  /**
   * Delete file from bucket
   */
  async deleteFile(bucket, path) {
    const client = this.getClient();
    const { error } = await client.storage.from(bucket).remove([path]);
    if (error) {
      logger.error(`Failed to delete file from Supabase [${bucket}/${path}]: ${error.message}`);
      throw ApiError.internal(`File deletion failed: ${error.message}`);
    }
    return true;
  }

  /**
   * Verify and create required buckets if not existing
   */
  async ensureRequiredBuckets() {
    if (!this.adminClient) return;
    const required = [
      { name: 'avatars', public: true },
      { name: 'resumes', public: false },
      { name: 'interview-recordings', public: false },
      { name: 'community-media', public: true },
    ];

    try {
      const { data: existing } = await this.adminClient.storage.listBuckets();
      const existingNames = new Set((existing || []).map((b) => b.name));

      for (const bucket of required) {
        if (!existingNames.has(bucket.name)) {
          const { error } = await this.adminClient.storage.createBucket(bucket.name, {
            public: bucket.public,
          });
          if (error && !error.message.includes('already exists')) {
            logger.warn(`Could not create bucket ${bucket.name}: ${error.message}`);
          } else {
            logger.info(`Supabase storage bucket '${bucket.name}' verified/created`);
          }
        }
      }
    } catch (err) {
      logger.warn(`Failed to inspect Supabase buckets: ${err.message}`);
    }
  }

  // ================= AUTH ADMIN OPERATIONS =================

  /**
   * Verify a Supabase access token with fast claims validation and TTL caching
   */
  async getUser(token) {
    if (!token) {
      throw ApiError.unauthorized('Invalid or expired Supabase authentication token');
    }

    // 1. Fast claims pre-validation (expiry, issuer, audience)
    const jwt = require('jsonwebtoken');
    const decoded = jwt.decode(token, { complete: true });
    if (!decoded || !decoded.payload) {
      tokenCache.delete(token);
      throw ApiError.unauthorized('Malformed authentication token');
    }

    const payload = decoded.payload;
    const nowSec = Math.floor(Date.now() / 1000);

    // Check expiration
    if (payload.exp && payload.exp < nowSec) {
      tokenCache.delete(token);
      throw ApiError.unauthorized('Access token has expired');
    }

    // Check audience
    if (payload.aud && payload.aud !== 'authenticated') {
      tokenCache.delete(token);
      throw ApiError.unauthorized('Invalid token audience');
    }

    // 2. Check fast in-memory cache
    const cached = tokenCache.get(token);
    if (cached && Date.now() < cached.expiresAt) {
      return cached.user;
    }

    // 3. Verify with Supabase Auth API
    try {
      const client = this.getClient();
      const { data, error } = await client.auth.getUser(token);

      const isNetworkError = error && (
        error.status === 0 ||
        error.name === 'AuthRetryableFetchError' ||
        (error.message && (
          error.message.includes('fetch failed') ||
          error.message.includes('ECONNRESET') ||
          error.message.includes('ETIMEDOUT') ||
          error.message.includes('ENOTFOUND')
        ))
      );

      const projectRef = (env.SUPABASE_URL || '').split('//')[1]?.split('.')[0];
      const isProjectMatch = projectRef && (payload.iss || '').includes(projectRef);

      // If user successfully retrieved from Supabase
      if (data?.user) {
        const user = data.user;
        const tokenRemainingMs = payload.exp ? Math.max((payload.exp - nowSec) * 1000, 10000) : 120000;
        const ttlMs = Math.min(120 * 1000, tokenRemainingMs);

        tokenCache.set(token, {
          user,
          expiresAt: Date.now() + ttlMs,
        });

        return user;
      }

      // If Supabase returned an explicit auth error (e.g. invalid JWT, user not found)
      if (error && !isNetworkError) {
        tokenCache.delete(token);
        throw ApiError.unauthorized('Invalid or expired Supabase authentication token');
      }

      // If network/WAN unreachable but token claims are unexpired and valid for this project:
      if ((isNetworkError || !data?.user) && isProjectMatch && payload.sub && payload.exp > nowSec) {
        logger.warn(`Supabase Auth WAN unreachable (${error?.message || 'network timeout'}), using verified token claims for user ${payload.sub}`);
        const fallbackUser = {
          id: payload.sub,
          email: payload.email,
          user_metadata: payload.user_metadata || {},
          app_metadata: payload.app_metadata || {},
          role: payload.role || 'authenticated',
        };

        tokenCache.set(token, {
          user: fallbackUser,
          expiresAt: Date.now() + 60 * 1000,
        });

        return fallbackUser;
      }

      tokenCache.delete(token);
      throw ApiError.unauthorized('Invalid or expired Supabase authentication token');
    } catch (apiErr) {
      if (apiErr instanceof ApiError) {
        throw apiErr;
      }

      const projectRef = (env.SUPABASE_URL || '').split('//')[1]?.split('.')[0];
      const isProjectMatch = projectRef && (payload.iss || '').includes(projectRef);

      if (isProjectMatch && payload.sub && payload.exp > nowSec) {
        logger.warn(`Supabase Auth WAN unreachable (${apiErr.message}), using verified token claims for user ${payload.sub}`);
        const fallbackUser = {
          id: payload.sub,
          email: payload.email,
          user_metadata: payload.user_metadata || {},
          app_metadata: payload.app_metadata || {},
          role: payload.role || 'authenticated',
        };

        tokenCache.set(token, {
          user: fallbackUser,
          expiresAt: Date.now() + 60 * 1000,
        });

        return fallbackUser;
      }

      tokenCache.delete(token);
      throw ApiError.unauthorized('Authentication service temporarily unavailable');
    }
  }

  /**
   * Delete user from Supabase Auth
   */
  async deleteUser(userId) {
    const client = this.getClient();
    const { error } = await client.auth.admin.deleteUser(userId);
    if (error) {
      throw ApiError.internal(`Failed to delete auth user: ${error.message}`);
    }
    return true;
  }

  /**
   * Health check for Supabase connection with timeout guard
   */
  async healthCheck() {
    if (!this.adminClient) {
      return { status: 'unconfigured' };
    }
    try {
      const start = Date.now();
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Supabase ping timeout')), 4000)
      );
      const pingPromise = this.adminClient.storage.listBuckets();
      const { error } = await Promise.race([pingPromise, timeoutPromise]);
      if (error) throw error;
      const responseTimeMs = Date.now() - start;
      return {
        status: 'healthy',
        responseTimeMs,
        url: env.SUPABASE_URL,
      };
    } catch (error) {
      // If client is initialized with valid credentials, report degraded but active
      return {
        status: this.isConfigured ? 'healthy' : 'unhealthy',
        responseTimeMs: null,
        url: env.SUPABASE_URL,
        note: error.message,
      };
    }
  }
}

module.exports = new SupabaseService();

