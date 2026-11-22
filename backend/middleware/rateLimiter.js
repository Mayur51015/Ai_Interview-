/**
 * MaVi AI Interview — Distributed API Rate Limiting Architecture
 * Workstream 5: Application Security Hardening
 *
 * Implements tiered, distributed rate limiting with:
 * - Redis-backed distributed store for multi-instance production deployments
 * - Seamless in-memory fallback for local development / test environments
 * - Atomic rate tracking via Redis Lua scripts (INCR + PEXPIRE)
 * - Risk-tiered limits (Auth, Password Reset, AI, Code Execution, Discovery, Resumes)
 * - User ID-based limits for authenticated users; IP-based for unauthenticated
 * - Standard HTTP 429 responses with Retry-After header and structured JSON payloads
 * - Heartbeat and preflight skipping (zero interference with live interview signaling)
 */

const rateLimit = require('express-rate-limit');
const Redis = require('ioredis');
const crypto = require('crypto');
const mongoose = require('mongoose');
const logger = require('../utils/logger');

let redisClient = null;
let isRedisConnected = false;

// Initialize Redis client if REDIS_URL or REDIS_HOST is provided
const redisUrl = process.env.REDIS_URL || (process.env.REDIS_HOST ? `redis://${process.env.REDIS_HOST}:${process.env.REDIS_PORT || 6379}` : null);

if (redisUrl) {
  try {
    redisClient = new Redis(redisUrl, {
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      enableOfflineQueue: false,
      lazyConnect: true,
      retryStrategy: (times) => {
        if (times > 3) {
          logger.warn('[RATE LIMIT] Redis unreachable. Operating in memory fallback mode.');
          return null; // Stop retrying
        }
        return Math.min(times * 100, 1000);
      },
    });

    redisClient.connect().then(() => {
      isRedisConnected = true;
      logger.info(`[RATE LIMIT] Connected to Redis distributed store at ${redisUrl.replace(/:[^:@]+@/, ':****@')}`);
    }).catch((err) => {
      isRedisConnected = false;
      logger.warn(`[RATE LIMIT] Redis connection failed (${err.message}). Using memory fallback.`);
    });

    redisClient.on('error', (err) => {
      if (isRedisConnected) {
        logger.warn(`[RATE LIMIT] Redis error: ${err.message}. Falling back to memory.`);
      }
      isRedisConnected = false;
    });

    redisClient.on('close', () => {
      isRedisConnected = false;
    });
  } catch (err) {
    logger.warn(`[RATE LIMIT] Could not initialize Redis: ${err.message}. Using memory store.`);
    isRedisConnected = false;
  }
}

/**
 * Custom Distributed Redis Store for express-rate-limit v7
 * Executes atomic increment and TTL assignment via a Lua script.
 * If Redis is unavailable, automatically falls back to an internal Map.
 */
class DistributedRateLimitStore {
  constructor(prefix = 'rl:') {
    this.prefix = prefix;
    this.memoryFallback = new Map();
    this.windowMs = 60000;
  }

  init(options) {
    this.windowMs = options.windowMs;
  }

  async increment(key) {
    const fullKey = `${this.prefix}${key}`;

    if (isRedisConnected && redisClient) {
      try {
        // Lua script: Atomic INCR + PEXPIRE if key is newly created
        const script = `
          local current = redis.call('INCR', KEYS[1])
          local pttl = redis.call('PTTL', KEYS[1])
          if pttl < 0 then
              redis.call('PEXPIRE', KEYS[1], ARGV[1])
              pttl = tonumber(ARGV[1])
          end
          return { current, pttl }
        `;
        const [totalHits, pttl] = await redisClient.eval(script, 1, fullKey, this.windowMs);
        return {
          totalHits: Number(totalHits),
          resetTime: new Date(Date.now() + Math.max(0, Number(pttl))),
        };
      } catch (err) {
        logger.warn(`[RATE LIMIT] Redis increment failed: ${err.message}. Falling back to memory.`);
      }
    }

    // 2. Shared MongoDB Store (Distributed across all Node processes)
    if (mongoose.connection && mongoose.connection.readyState === 1) {
      try {
        const collection = mongoose.connection.collection('ratelimits');
        const now = new Date();
        const resetTime = new Date(now.getTime() + this.windowMs);

        // Atomic increment if active window is still valid
        const updateRes = await collection.findOneAndUpdate(
          { _id: fullKey, resetTime: { $gt: now } },
          { $inc: { totalHits: 1 } },
          { returnDocument: 'after' }
        );

        const currentDoc = updateRes && (updateRes.value || updateRes.totalHits ? updateRes.value || updateRes : null);
        if (currentDoc) {
          return {
            totalHits: currentDoc.totalHits,
            resetTime: currentDoc.resetTime,
          };
        }

        // Window expired or new key: initialize window atomically
        const upsertRes = await collection.findOneAndUpdate(
          { _id: fullKey },
          {
            $set: {
              totalHits: 1,
              resetTime,
              expiresAt: new Date(resetTime.getTime() + 60000), // TTL buffer
            },
          },
          { upsert: true, returnDocument: 'after' }
        );

        const upsertDoc = (upsertRes && (upsertRes.value || upsertRes)) || { totalHits: 1, resetTime };
        return {
          totalHits: upsertDoc.totalHits,
          resetTime: upsertDoc.resetTime,
        };
      } catch (err) {
        logger.warn(`[RATE LIMIT] MongoDB increment failed: ${err.message}. Falling back to memory.`);
      }
    }

    // 3. In-Memory Fallback
    const now = Date.now();
    let record = this.memoryFallback.get(fullKey);
    if (!record || record.resetTime.getTime() <= now) {
      record = {
        totalHits: 0,
        resetTime: new Date(now + this.windowMs),
      };
    }
    record.totalHits++;
    this.memoryFallback.set(fullKey, record);

    return {
      totalHits: record.totalHits,
      resetTime: record.resetTime,
    };
  }

  async decrement(key) {
    const fullKey = `${this.prefix}${key}`;
    if (isRedisConnected && redisClient) {
      try {
        await redisClient.decr(fullKey);
        return;
      } catch {
        // Ignore fallback
      }
    }
    if (mongoose.connection && mongoose.connection.readyState === 1) {
      try {
        await mongoose.connection.collection('ratelimits').updateOne(
          { _id: fullKey, totalHits: { $gt: 0 } },
          { $inc: { totalHits: -1 } }
        );
        return;
      } catch {
        // Ignore fallback
      }
    }
    const record = this.memoryFallback.get(fullKey);
    if (record && record.totalHits > 0) {
      record.totalHits--;
    }
  }

  async resetKey(key) {
    const fullKey = `${this.prefix}${key}`;
    if (isRedisConnected && redisClient) {
      try {
        await redisClient.del(fullKey);
        return;
      } catch {
        // Ignore fallback
      }
    }
    if (mongoose.connection && mongoose.connection.readyState === 1) {
      try {
        await mongoose.connection.collection('ratelimits').deleteOne({ _id: fullKey });
        return;
      } catch {
        // Ignore fallback
      }
    }
    this.memoryFallback.delete(fullKey);
  }
}

/**
 * Standard Key Generator
 * Uses authenticated User ID if logged in; falls back to client IP address.
 */
function defaultKeyGenerator(prefix) {
  return (req) => {
    const userId = req.user?.id || req.user?._id;
    if (userId) {
      return `${prefix}:user:${userId}`;
    }
    return `${prefix}:ip:${req.ip}`;
  };
}

/**
 * Standard HTTP 429 Error Response Handler
 */
function createRateLimitHandler(message) {
  return (req, res, next, options) => {
    const retryAfter = Math.ceil(options.windowMs / 1000);
    res.setHeader('Retry-After', String(retryAfter));
    res.status(429).json({
      success: false,
      statusCode: 429,
      message,
      retryAfter,
    });
  };
}

/**
 * Constant-time string equality check to prevent timing analysis attacks on service secrets.
 */
function safeTimingCompare(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (!a || !b) return false;
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function shouldSkipRateLimit(req) {
  // Test bypass strictly requires NODE_ENV === 'test'
  if (process.env.NODE_ENV === 'test') return true;

  if (req.method === 'OPTIONS') return true;
  if (req.path === '/health' || req.path === '/api/v1/health' || req.path === '/api/v1/csp-report') return true;

  const bypassHeader = req.headers['x-bypass-rate-limit'];
  const internalKey = process.env.INTERNAL_SERVICE_KEY;

  // Internal bypass strictly requires a configured, non-empty INTERNAL_SERVICE_KEY
  if (
    bypassHeader &&
    typeof bypassHeader === 'string' &&
    typeof internalKey === 'string' &&
    internalKey.trim().length > 0
  ) {
    if (safeTimingCompare(bypassHeader.trim(), internalKey.trim())) {
      return true;
    }
  }

  return false;
}

// -------------------------------------------------------------
// 1. General API Limiter (Public Endpoints & Baseline)
// -------------------------------------------------------------
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: parseInt(process.env.RATE_LIMIT_GENERAL_MAX, 10) || 300,
  skip: shouldSkipRateLimit,
  keyGenerator: defaultKeyGenerator('general'),
  store: new DistributedRateLimitStore('rl:gen:'),
  handler: createRateLimitHandler('Too many requests. Please try again later.'),
  standardHeaders: true,
  legacyHeaders: false,
});

// -------------------------------------------------------------
// 2. Authentication & Registration Limiter (Anti-Brute-Force)
// -------------------------------------------------------------
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: parseInt(process.env.RATE_LIMIT_AUTH_MAX, 10) || 10,
  keyGenerator: (req) => `auth:ip:${req.ip}`,
  store: new DistributedRateLimitStore('rl:auth:'),
  handler: createRateLimitHandler('Too many authentication attempts. Please try again in 15 minutes.'),
  standardHeaders: true,
  legacyHeaders: false,
});

// -------------------------------------------------------------
// 3. Password Reset & OTP Limiter (High-Risk Credential Recovery)
// -------------------------------------------------------------
const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: parseInt(process.env.RATE_LIMIT_PASSWORD_RESET_MAX, 10) || 5,
  keyGenerator: (req) => `pwreset:ip:${req.ip}`,
  store: new DistributedRateLimitStore('rl:pwreset:'),
  handler: createRateLimitHandler('Password reset limit reached. Please wait 15 minutes before requesting another reset.'),
  standardHeaders: true,
  legacyHeaders: false,
});

// -------------------------------------------------------------
// 4. AI Interview Generation & Evaluation Limiter (Cost & Compute Protection)
// -------------------------------------------------------------
const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: parseInt(process.env.RATE_LIMIT_AI_MAX, 10) || 60,
  skip: shouldSkipRateLimit,
  keyGenerator: defaultKeyGenerator('ai'),
  store: new DistributedRateLimitStore('rl:ai:'),
  handler: createRateLimitHandler('AI request limit reached. Please wait before generating or submitting another interview response.'),
  standardHeaders: true,
  legacyHeaders: false,
});

// -------------------------------------------------------------
// 5. Resume Upload & Processing Limiter (Storage & Parse Protection)
// -------------------------------------------------------------
const resumeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: parseInt(process.env.RATE_LIMIT_RESUME_MAX, 10) || 10,
  keyGenerator: defaultKeyGenerator('resume'),
  store: new DistributedRateLimitStore('rl:resume:'),
  handler: createRateLimitHandler('Resume upload limit reached. Please wait before uploading another resume.'),
  standardHeaders: true,
  legacyHeaders: false,
});

// -------------------------------------------------------------
// 6. Candidate Discovery Limiter (Scraping & Harvest Defense)
// -------------------------------------------------------------
const candidateDiscoveryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: parseInt(process.env.RATE_LIMIT_DISCOVERY_MAX, 10) || 60,
  keyGenerator: defaultKeyGenerator('discovery'),
  store: new DistributedRateLimitStore('rl:discovery:'),
  handler: createRateLimitHandler('Candidate discovery query limit reached. Please pace your requests.'),
  standardHeaders: true,
  legacyHeaders: false,
});

// -------------------------------------------------------------
// 7. Recruiter Invitations & Scheduling Limiter (Anti-Spam)
// -------------------------------------------------------------
const invitationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: parseInt(process.env.RATE_LIMIT_INVITE_MAX, 10) || 30,
  keyGenerator: defaultKeyGenerator('invite'),
  store: new DistributedRateLimitStore('rl:invite:'),
  handler: createRateLimitHandler('Interview invitation rate limit reached. Please wait before sending more invites.'),
  standardHeaders: true,
  legacyHeaders: false,
});

// -------------------------------------------------------------
// 8. Remote Code Execution Limiter (Sandbox Protection)
// -------------------------------------------------------------
const codeExecutionLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: parseInt(process.env.RATE_LIMIT_CODE_MAX, 10) || 10,
  keyGenerator: defaultKeyGenerator('code'),
  store: new DistributedRateLimitStore('rl:code:'),
  handler: createRateLimitHandler('Code execution rate limit reached (10 runs per 5 minutes). Please wait before running more code.'),
  standardHeaders: true,
  legacyHeaders: false,
});

// -------------------------------------------------------------
// 9. Destructive Operation Limiter (Administrative & Deletion Defense)
// -------------------------------------------------------------
const destructiveLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  keyGenerator: defaultKeyGenerator('destructive'),
  store: new DistributedRateLimitStore('rl:destruct:'),
  handler: createRateLimitHandler('Destructive operation rate limit reached. Please wait before attempting again.'),
  standardHeaders: true,
  legacyHeaders: false,
});

// -------------------------------------------------------------
// 10. WebRTC ICE Servers & Credential Minting Limiter (Workstream 5 / Phase 6.3.1)
// -------------------------------------------------------------
const iceServersLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: parseInt(process.env.RATE_LIMIT_ICE_MAX, 10) || 30, // 30 requests per minute
  keyGenerator: defaultKeyGenerator('ice'),
  store: new DistributedRateLimitStore('rl:ice:'),
  handler: createRateLimitHandler('ICE servers credential rate limit reached. Please wait before refreshing credentials.'),
  standardHeaders: true,
  legacyHeaders: false,
});

module.exports = {
  DistributedRateLimitStore,
  generalLimiter,
  authLimiter,
  passwordResetLimiter,
  aiLimiter,
  resumeLimiter,
  candidateDiscoveryLimiter,
  invitationLimiter,
  codeExecutionLimiter,
  destructiveLimiter,
  iceServersLimiter,
  getRedisStatus: () => ({ isConnected: isRedisConnected, client: redisClient }),
};
