const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const ApiError = require('../utils/apiError');
const supabaseService = require('../services/supabase.service');
const userSyncService = require('../services/userSync.service');
const User = require('../models/User');
const mongoose = require('mongoose');
const logger = require('../utils/logger');

/**
 * Universal Authentication Middleware.
 * Verifies Supabase JWT access tokens as the primary IdP,
 * resolves canonical user identity across MySQL and MongoDB,
 * and attaches complete user context (UUID, roles, permissions, mongoId) to req.user.
 */
const authenticate = async (req, res, next) => {
  const requestId = req.headers['x-request-id'] || crypto.randomUUID();
  req.id = requestId;

  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw ApiError.unauthorized('Access token is required');
    }

    const token = authHeader.split(' ')[1];
    if (!token || token === 'undefined' || token === 'null') {
      throw ApiError.unauthorized('Access token is required');
    }

    let userContext = null;

    // 1. Try Supabase Auth verification
    try {
      const supaUser = await supabaseService.getUser(token);
      if (supaUser && supaUser.id) {
        userContext = await userSyncService.syncUser(supaUser);
      }
    } catch (supaErr) {
      // If not a valid Supabase token, check if it's a local JWT token
      if (env.JWT_SECRET) {
        try {
          const decoded = jwt.verify(token, env.JWT_SECRET);
          const targetId = decoded.userId || decoded.id;
          const query = [];
          if (targetId && mongoose.isValidObjectId(targetId)) {
            query.push({ _id: targetId });
          }
          if (targetId) {
            query.push({ supabaseId: targetId });
          }
          if (decoded.email) {
            query.push({ email: decoded.email.toLowerCase().trim() });
          }
          const legacyUser = query.length > 0 ? await User.findOne({ $or: query }).select('-password') : null;
          if (legacyUser) {
            // Find or create MySQL record for this user
            const mockSupaUser = {
              id: legacyUser.supabaseId || legacyUser._id.toString(),
              email: legacyUser.email,
              user_metadata: { name: legacyUser.name },
            };
            userContext = await userSyncService.syncUser(mockSupaUser);
            if (decoded.status) {
              userContext.status = decoded.status;
            }
            if (decoded.role) {
              userContext.role = decoded.role;
            }
            if (decoded.roles && Array.isArray(decoded.roles)) {
              userContext.roles = decoded.roles;
            }
          }
        } catch {
          // Fall through to error below
        }
      }

      if (!userContext) {
        throw ApiError.unauthorized('Invalid or expired authentication token');
      }
    }

    if (!userContext) {
      throw ApiError.unauthorized('Invalid or expired authentication token');
    }

    if (userContext.status === 'suspended') {
      throw ApiError.forbidden('Your account has been suspended. Please contact platform administration.');
    }

    req.user = userContext;
    next();
  } catch (error) {
    logger.warn(`Auth failure [${requestId}] ${req.method} ${req.originalUrl}: ${error.message}`);
    next(error);
  }
};

const CANONICAL_ROLES = {
  CANDIDATE: 'CANDIDATE',
  RECRUITER: 'RECRUITER',
  ADMIN: 'ADMIN',
};

/**
 * Normalizes any role string into one of the 3 canonical roles: CANDIDATE, RECRUITER, ADMIN.
 */
const normalizeRole = (role) => {
  if (!role || typeof role !== 'string') return null;
  const lower = role.trim().toLowerCase();
  if (['candidate', 'fresher', 'premium candidate'].includes(lower)) return CANONICAL_ROLES.CANDIDATE;
  if (['recruiter', 'interviewer'].includes(lower)) return CANONICAL_ROLES.RECRUITER;
  if (['admin', 'super admin'].includes(lower)) return CANONICAL_ROLES.ADMIN;
  return null;
};

/**
 * Role-based authorization middleware enforcing the 3 canonical roles.
 * Must be used AFTER authenticate middleware.
 * @param {...string} roles - e.g. 'CANDIDATE', 'RECRUITER', 'ADMIN'
 */
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(ApiError.unauthorized('Authentication required'));
    }

    const rawRoles = req.user.roles || [req.user.role || 'CANDIDATE'];
    const userCanonicalRoles = new Set(
      rawRoles.map(normalizeRole).filter(Boolean)
    );
    if (userCanonicalRoles.size === 0) {
      userCanonicalRoles.add(CANONICAL_ROLES.CANDIDATE);
    }

    const requiredCanonicalRoles = roles.map(normalizeRole).filter(Boolean);

    // Direct role match against canonical roles
    const hasRole = requiredCanonicalRoles.some((r) => userCanonicalRoles.has(r));

    if (!hasRole) {
      // Documented Admin Governance Permission Mechanism:
      // An Admin possesses platform governance permissions ('admin:govern', 'admin.access', or 'ADMIN' role)
      // for platform oversight endpoints, but NOT for candidate-exclusive preparation actions.
      const hasAdminGovernance =
        userCanonicalRoles.has(CANONICAL_ROLES.ADMIN) &&
        (req.user.permissions?.includes('admin:govern') ||
          req.user.permissions?.includes('admin.access') ||
          requiredCanonicalRoles.includes(CANONICAL_ROLES.ADMIN));

      if (hasAdminGovernance) {
        return next();
      }

      logger.warn(
        `Role access denied for ${req.user.email}. User canonical roles: [${Array.from(userCanonicalRoles).join(', ')}]. Required: [${requiredCanonicalRoles.join(', ')}]`
      );
      return next(ApiError.forbidden('You do not have the required role to perform this action'));
    }
    next();
  };
};

/**
 * Permission-based RBAC authorization middleware.
 * Must be used AFTER authenticate middleware.
 * @param {...string} permissions - e.g. 'interview.create', 'profile.update'
 */
const requirePermission = (...permissions) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(ApiError.unauthorized('Authentication required'));
    }

    const userPerms = req.user.permissions || [];
    const hasPermission = permissions.some((p) => userPerms.includes(p));

    if (!hasPermission) {
      logger.warn(`Permission denied for user ${req.user.email}. Required: [${permissions.join(', ')}]`);
      return next(ApiError.forbidden('You do not have permission to perform this action'));
    }
    next();
  };
};

/**
 * Recruiter verification gate middleware.
 * Ensures recruiter account has been approved by an administrator
 * before allowing access to live interviews, matching offers, and candidate pipeline dossiers.
 */
const requireVerifiedRecruiter = (req, res, next) => {
  if (!req.user) {
    return next(ApiError.unauthorized('Authentication required'));
  }

  const rawRoles = req.user.roles || [req.user.role || 'CANDIDATE'];
  const userCanonicalRoles = new Set(
    rawRoles.map(normalizeRole).filter(Boolean)
  );

  // Admin governance access
  if (userCanonicalRoles.has(CANONICAL_ROLES.ADMIN)) {
    return next();
  }

  if (!userCanonicalRoles.has(CANONICAL_ROLES.RECRUITER)) {
    return next(ApiError.forbidden('Only recruiters can access this resource'));
  }

  const verificationStatus = (req.user.recruiter?.verification_status || req.user.verificationStatus || '').toLowerCase();
  if (verificationStatus !== 'verified') {
    logger.warn(`Unverified recruiter access blocked for ${req.user.email} (status: ${verificationStatus || 'unregistered'})`);
    return next(ApiError.forbidden('Recruiter verification is pending administrative approval'));
  }

  next();
};

/**
 * Canonical Interviewer Capability States
 */
const INTERVIEWER_CAPABILITIES = {
  APPLICANT: 'INTERVIEWER_APPLICANT',
  PENDING: 'INTERVIEWER_PENDING_VERIFICATION',
  VERIFIED: 'VERIFIED_INTERVIEWER',
  SUSPENDED: 'SUSPENDED_INTERVIEWER',
  REJECTED: 'REJECTED_INTERVIEWER',
};

const mapDbStatusToCapability = (status) => {
  if (!status) return null;
  const s = status.toLowerCase();
  if (s === 'applicant') return INTERVIEWER_CAPABILITIES.APPLICANT;
  if (s === 'pending') return INTERVIEWER_CAPABILITIES.PENDING;
  if (s === 'verified') return INTERVIEWER_CAPABILITIES.VERIFIED;
  if (s === 'suspended') return INTERVIEWER_CAPABILITIES.SUSPENDED;
  if (s === 'rejected') return INTERVIEWER_CAPABILITIES.REJECTED;
  return null;
};

/**
 * Capability-based Authorization Middleware for Expert Interviewers.
 * Enforces verified interviewer capability via server-side identity check against MySQL.
 * @param {...string} allowedCapabilities - e.g. 'VERIFIED_INTERVIEWER', 'INTERVIEWER_PENDING_VERIFICATION'
 */
const requireInterviewerCapability = (...allowedCapabilities) => {
  return async (req, res, next) => {
    if (!req.user) {
      return next(ApiError.unauthorized('Authentication required'));
    }

    // Admin users possess platform governance permissions to inspect or manage
    const rawRoles = req.user.roles || [req.user.role || 'CANDIDATE'];
    const userCanonicalRoles = new Set(rawRoles.map(normalizeRole).filter(Boolean));
    if (userCanonicalRoles.has(CANONICAL_ROLES.ADMIN)) {
      return next();
    }

    try {
      const mysqlService = require('../services/mysql.service');
      const profile = await mysqlService.queryOne(
        'SELECT id, user_id, verification_status, availability_status, rejection_reason FROM interviewer_profiles WHERE user_id = ?',
        [req.user.id]
      );

      if (!profile) {
        return next(
          ApiError.forbidden(
            'Interviewer capability required: You must apply and be verified as an expert interviewer to access this resource.'
          )
        );
      }

      const currentCapability = mapDbStatusToCapability(profile.verification_status);

      // Map allowed capabilities (support both uppercase constant and lowercase strings)
      const normalizedAllowed = allowedCapabilities.map((cap) => {
        if (cap === 'VERIFIED_INTERVIEWER' || cap === 'verified') return INTERVIEWER_CAPABILITIES.VERIFIED;
        if (cap === 'INTERVIEWER_PENDING_VERIFICATION' || cap === 'pending') return INTERVIEWER_CAPABILITIES.PENDING;
        if (cap === 'INTERVIEWER_APPLICANT' || cap === 'applicant') return INTERVIEWER_CAPABILITIES.APPLICANT;
        if (cap === 'SUSPENDED_INTERVIEWER' || cap === 'suspended') return INTERVIEWER_CAPABILITIES.SUSPENDED;
        if (cap === 'REJECTED_INTERVIEWER' || cap === 'rejected') return INTERVIEWER_CAPABILITIES.REJECTED;
        return cap;
      });

      if (!normalizedAllowed.includes(currentCapability)) {
        let message = `Action not permitted for interviewer in ${currentCapability || profile.verification_status} status.`;
        if (currentCapability === INTERVIEWER_CAPABILITIES.PENDING) {
          message = 'Your interviewer application is currently pending administrative verification.';
        } else if (currentCapability === INTERVIEWER_CAPABILITIES.REJECTED) {
          message = `Your interviewer application was rejected${profile.rejection_reason ? `: "${profile.rejection_reason}"` : '.'} Please update your credentials and re-apply.`;
        } else if (currentCapability === INTERVIEWER_CAPABILITIES.SUSPENDED) {
          message = 'Your expert interviewer privileges are currently suspended. Please contact platform administration.';
        } else if (currentCapability === INTERVIEWER_CAPABILITIES.APPLICANT) {
          message = 'Your interviewer application is in draft status. Please submit your application for verification.';
        }

        logger.warn(
          `Interviewer capability check failed for ${req.user.email}: current=${currentCapability}, required=[${normalizedAllowed.join(', ')}]`
        );
        return next(ApiError.forbidden(message));
      }

      req.user.interviewerProfile = profile;
      req.user.interviewerCapability = currentCapability;
      next();
    } catch (err) {
      next(err);
    }
  };
};

/**
 * Optional Authentication Middleware.
 * If Bearer token is provided, populates req.user. If not provided or invalid, passes through as unauthenticated.
 */
const optionalAuthenticate = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }
  const token = authHeader.split(' ')[1];
  if (!token || token === 'undefined' || token === 'null') {
    return next();
  }
  return authenticate(req, res, (err) => {
    if (err) {
      // If user account is suspended, strictly block
      if (err.statusCode === 403) {
        return next(err);
      }
      // Otherwise allow proceeding without user context
      req.user = null;
      return next();
    }
    return next();
  });
};

module.exports = {
  authenticate,
  authenticateUser: authenticate,
  optionalAuthenticate,
  authorize,
  requireRole: authorize,
  requirePermission,
  requireVerifiedRecruiter,
  requireInterviewerCapability,
  INTERVIEWER_CAPABILITIES,
  mapDbStatusToCapability,
  CANONICAL_ROLES,
  normalizeRole,
};
