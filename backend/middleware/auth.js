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

module.exports = {
  authenticate,
  authenticateUser: authenticate,
  authorize,
  requireRole: authorize,
  requirePermission,
  requireVerifiedRecruiter,
  CANONICAL_ROLES,
  normalizeRole,
};
