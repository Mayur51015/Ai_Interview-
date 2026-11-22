const crypto = require('crypto');
const env = require('../config/env');
const mysqlService = require('./mysql.service');
const MongoUser = require('../models/User');
const MongoProfile = require('../models/Profile');
const MongoMetrics = require('../models/PerformanceMetrics');
const logger = require('../utils/logger');
const ApiError = require('../utils/apiError');

class UserSyncService {
  /**
   * Sync and resolve canonical user across Supabase, MySQL, and MongoDB.
   *
   * @param {object} supabaseUser - Decoded or fetched Supabase user object { id, email, user_metadata }
   * @returns {object} Canonical user context { id, uuid, email, status, roles, permissions, mongoId, _id }
   */
  async syncUser(supabaseUser) {
    const uuid = supabaseUser.id;
    const email = supabaseUser.email?.toLowerCase();
    const metadata = supabaseUser.user_metadata || {};
    const name = metadata.full_name || metadata.name || email?.split('@')[0] || 'Candidate';

    if (!uuid || !email) {
      throw ApiError.unauthorized('Invalid Supabase user payload: missing UUID or email');
    }

    // 1. Fetch or create user in MySQL
    let mysqlUser = await mysqlService.queryOne('SELECT * FROM users WHERE id = ?', [uuid]);

    if (!mysqlUser) {
      // Check if user exists by email (e.g. registered before with another identity or migrated)
      const existingByEmail = await mysqlService.queryOne('SELECT * FROM users WHERE email = ?', [email]);
      if (existingByEmail) {
        const oldId = existingByEmail.id;
        if (oldId !== uuid) {
          logger.info(`Remapping user identity for ${email} from ${oldId} to ${uuid}`);
          await mysqlService.transaction(async (conn) => {
            await conn.query('SET FOREIGN_KEY_CHECKS = 0');
            await conn.query('UPDATE users SET id = ? WHERE id = ?', [uuid, oldId]);
            await conn.query('UPDATE user_profiles SET user_id = ? WHERE user_id = ?', [uuid, oldId]);
            await conn.query('UPDATE user_preferences SET user_id = ? WHERE user_id = ?', [uuid, oldId]);
            await conn.query('UPDATE user_career_goals SET user_id = ? WHERE user_id = ?', [uuid, oldId]);
            await conn.query('UPDATE user_subscriptions SET user_id = ? WHERE user_id = ?', [uuid, oldId]);
            await conn.query('UPDATE user_sessions SET user_id = ? WHERE user_id = ?', [uuid, oldId]);
            await conn.query('UPDATE user_files SET user_id = ? WHERE user_id = ?', [uuid, oldId]);
            await conn.query('UPDATE user_roles SET user_id = ? WHERE user_id = ?', [uuid, oldId]);
            await conn.query('UPDATE recruiter_profiles SET user_id = ? WHERE user_id = ?', [uuid, oldId]);
            await conn.query('UPDATE recruiter_profiles SET verified_by = ? WHERE verified_by = ?', [uuid, oldId]);
            await conn.query('UPDATE recruiter_availability SET user_id = ? WHERE user_id = ?', [uuid, oldId]);
            await conn.query('UPDATE interview_requests SET fresher_id = ? WHERE fresher_id = ?', [uuid, oldId]);
            await conn.query('UPDATE interview_requests SET assigned_recruiter_id = ? WHERE assigned_recruiter_id = ?', [uuid, oldId]);
            await conn.query('UPDATE interview_assignments SET recruiter_id = ? WHERE recruiter_id = ?', [uuid, oldId]);
            await conn.query('UPDATE interview_evaluations SET fresher_id = ? WHERE fresher_id = ?', [uuid, oldId]);
            await conn.query('UPDATE interview_evaluations SET recruiter_id = ? WHERE recruiter_id = ?', [uuid, oldId]);
            await conn.query('UPDATE recruiter_reviews SET fresher_id = ? WHERE fresher_id = ?', [uuid, oldId]);
            await conn.query('UPDATE recruiter_reviews SET recruiter_id = ? WHERE recruiter_id = ?', [uuid, oldId]);
            await conn.query('UPDATE notifications SET user_id = ? WHERE user_id = ?', [uuid, oldId]);
            await conn.query('SET FOREIGN_KEY_CHECKS = 1');
          });
        }
        mysqlUser = await mysqlService.queryOne('SELECT * FROM users WHERE id = ?', [uuid]);
      } else {
        // Create new user in MySQL within a transaction
        await mysqlService.transaction(async (conn) => {
          // Insert user
          await conn.execute(
            'INSERT INTO users (id, email, status) VALUES (?, ?, ?)',
            [uuid, email, 'active']
          );

          // Name resolution
          const nameParts = name.split(' ');
          const firstName = nameParts[0] || 'User';
          const lastName = nameParts.slice(1).join(' ') || '';

          const rawRole = (metadata.role || metadata.account_type || '').toLowerCase();
          // SECURITY RULE: Public signup can NEVER create an Admin
          const isRecruiterSignup = rawRole === 'recruiter';

          if (isRecruiterSignup) {
            // 1. Recruiter profile headline
            const company = metadata.company_name || metadata.company || 'Confidential';
            const jobTitle = metadata.job_title || metadata.title || 'Technical Recruiter';
            const headline = `${jobTitle} at ${company}`;

            await conn.execute(
              'INSERT INTO user_profiles (id, user_id, first_name, last_name, headline) VALUES (?, ?, ?, ?, ?)',
              [crypto.randomUUID(), uuid, firstName, lastName, headline]
            );

            // 2. Preferences
            await conn.execute(
              'INSERT INTO user_preferences (id, user_id, theme, email_notifications, sound_effects) VALUES (?, ?, ?, ?, ?)',
              [crypto.randomUUID(), uuid, 'dark', true, true]
            );

            // 3. Assign Recruiter & Interviewer roles
            const [recRoles] = await conn.execute(
              "SELECT id FROM roles WHERE name IN ('Recruiter', 'Interviewer')"
            );
            for (const r of recRoles) {
              await conn.execute(
                'INSERT IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)',
                [uuid, r.id]
              );
            }

            // 4. Create pending recruiter_profile
            const recProfileId = crypto.randomUUID();
            const expYears = parseInt(metadata.years_of_experience || metadata.experience_years || '1', 10);
            const linkedin = metadata.linkedin_url || metadata.linkedin || '';
            await conn.execute(
              `INSERT INTO recruiter_profiles 
               (id, user_id, company_name, job_title, experience_years, linkedin_url, verification_status) 
               VALUES (?, ?, ?, ?, ?, ?, 'pending')
               ON DUPLICATE KEY UPDATE company_name = VALUES(company_name)`,
              [recProfileId, uuid, company, jobTitle, isNaN(expYears) ? 1 : expYears, linkedin]
            );

            // 5. Create default OFFLINE availability record
            const availId = crypto.randomUUID();
            await conn.execute(
              `INSERT INTO recruiter_availability (id, user_id, status) VALUES (?, ?, 'OFFLINE')
               ON DUPLICATE KEY UPDATE status = status`,
              [availId, uuid]
            );

            // 6. Insert recruiter skills if provided
            const rawSkills = metadata.skills || metadata.expertise || [];
            const skills = Array.isArray(rawSkills)
              ? rawSkills
              : typeof rawSkills === 'string'
              ? rawSkills.split(',').map((s) => s.trim()).filter(Boolean)
              : [];
            for (const skill of skills) {
              await conn.execute(
                `INSERT INTO recruiter_skills (recruiter_id, skill_name, category) VALUES (?, ?, 'General')`,
                [recProfileId, skill]
              );
            }

            logger.info(`Provisioned new Recruiter MySQL records for UUID: ${uuid} (${email}) - Pending Verification`);
          } else {
            // Fresher / Candidate signup
            const college = metadata.college || metadata.university || '';
            const gradYear = metadata.graduation_year || metadata.gradYear || '';
            const headline = college ? `Student at ${college}` : 'Aspiring Professional';
            const bio = gradYear ? `Graduation Year: ${gradYear}` : 'Passionate candidate preparing for technical & behavioral interviews.';

            await conn.execute(
              'INSERT INTO user_profiles (id, user_id, first_name, last_name, headline, bio) VALUES (?, ?, ?, ?, ?, ?)',
              [crypto.randomUUID(), uuid, firstName, lastName, headline, bio]
            );

            // Preferences
            await conn.execute(
              'INSERT INTO user_preferences (id, user_id, theme, email_notifications, sound_effects) VALUES (?, ?, ?, ?, ?)',
              [crypto.randomUUID(), uuid, 'dark', true, true]
            );

            // Assign Candidate and Fresher roles
            const [candRoles] = await conn.execute(
              "SELECT id FROM roles WHERE name IN ('Candidate', 'Fresher')"
            );
            for (const r of candRoles) {
              await conn.execute(
                'INSERT IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)',
                [uuid, r.id]
              );
            }

            logger.info(`Provisioned new Fresher MySQL records for UUID: ${uuid} (${email})`);
          }
        });

        mysqlUser = await mysqlService.queryOne('SELECT * FROM users WHERE id = ?', [uuid]);
      }
    }

    // Guarantee Super Admin integrity for protected account (checks immutable UUID and email)
    const protectedSuperAdminEmail = (env.SUPER_ADMIN_EMAIL || 'nodemoon1718@gmail.com').trim().toLowerCase();
    const protectedSuperAdminId = (env.SUPER_ADMIN_USER_ID || '612ccd7c-ae33-487a-a3f7-abad0a642f99').trim();
    if (email === protectedSuperAdminEmail || uuid === protectedSuperAdminId) {
      if (mysqlUser.status !== 'active') {
        await mysqlService.query("UPDATE users SET status = 'active' WHERE id = ?", [uuid]);
        mysqlUser.status = 'active';
      }
      const saRoles = await mysqlService.query("SELECT id FROM roles WHERE name IN ('Super Admin', 'Admin')");
      for (const r of saRoles) {
        await mysqlService.query('INSERT IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)', [uuid, r.id]);
      }
    }

    // Check account status
    if (mysqlUser.status !== 'active') {
      throw ApiError.forbidden(`Account is ${mysqlUser.status}. Please contact support.`);
    }

    // 2. Fetch User Roles and Permissions from MySQL
    const roleRows = await mysqlService.query(
      `SELECT r.name FROM user_roles ur
       JOIN roles r ON ur.role_id = r.id
       WHERE ur.user_id = ?`,
      [uuid]
    );
    const roles = roleRows.map((r) => r.name);
    // Ensure default Candidate role if none assigned
    if (roles.length === 0) {
      roles.push('Candidate');
    }

    const permRows = await mysqlService.query(
      `SELECT DISTINCT p.name FROM user_roles ur
       JOIN role_permissions rp ON ur.role_id = rp.role_id
       JOIN permissions p ON rp.permission_id = p.id
       WHERE ur.user_id = ?`,
      [uuid]
    );
    const permissions = permRows.map((p) => p.name);

    // 3. Resolve and bridge MongoDB User document
    let mongoUser = null;
    try {
      // Find by supabaseId
      mongoUser = await MongoUser.findOne({ supabaseId: uuid });

      // If not found, find by email
      if (!mongoUser) {
        mongoUser = await MongoUser.findOne({ email });
        if (mongoUser) {
          mongoUser.supabaseId = uuid;
          await mongoUser.save();
        }
      }

      // If still not found, create new MongoDB User record
      if (!mongoUser) {
        mongoUser = await MongoUser.create({
          supabaseId: uuid,
          name,
          email,
          role: roles.includes('Admin') || roles.includes('Super Admin') ? 'admin' : 'user',
          isActive: true,
        });

        // Initialize empty Profile and PerformanceMetrics in MongoDB
        await MongoProfile.create({ userId: mongoUser._id });
        await MongoMetrics.create({ userId: mongoUser._id });

        logger.info(`Provisioned corresponding MongoDB record for UUID: ${uuid} (_id: ${mongoUser._id})`);
      }

      // Ensure MySQL has mongo_user_id linked
      if (!mysqlUser.mongo_user_id && mongoUser._id) {
        await mysqlService.query(
          'UPDATE users SET mongo_user_id = ? WHERE id = ?',
          [mongoUser._id.toString(), uuid]
        );
      }
    } catch (mongoError) {
      logger.warn(`MongoDB sync error for user ${uuid}: ${mongoError.message}`);
    }

    // 4. Attach recruiter profile summary if exists
    let recruiterSummary = null;
    try {
      const recRow = await mysqlService.queryOne(
        `SELECT rp.id, rp.company_name, rp.job_title, rp.verification_status, rp.rating,
                ra.status AS availability_status
         FROM recruiter_profiles rp
         LEFT JOIN recruiter_availability ra ON rp.user_id = ra.user_id
         WHERE rp.user_id = ?`,
        [uuid]
      );
      if (recRow) {
        recruiterSummary = recRow;
      }
    } catch {
      // Ignore if table not yet queried
    }

    // 5. Determine canonical single primary role (CANDIDATE, RECRUITER, ADMIN)
    const normalizedRoles = roles.map((r) => (typeof r === 'string' ? r.toLowerCase() : ''));
    let primaryRole = 'CANDIDATE';
    if (normalizedRoles.includes('admin') || normalizedRoles.includes('super admin')) {
      primaryRole = 'ADMIN';
    } else if (normalizedRoles.includes('recruiter') || normalizedRoles.includes('interviewer')) {
      primaryRole = 'RECRUITER';
    }

    const verificationStatus = recruiterSummary?.verification_status || (primaryRole === 'RECRUITER' ? 'pending' : 'verified');

    // 6. Resolve Profile Attributes & Onboarding Status
    let avatar = null;
    let candidateProfile = null;
    try {
      const profRow = await mysqlService.queryOne(
        'SELECT avatar_url, onboarding_status, career_track, experience_level, years_of_experience, target_role, target_role_id FROM user_profiles WHERE user_id = ?',
        [uuid]
      );
      if (profRow) {
        if (profRow.avatar_url) avatar = profRow.avatar_url;
        candidateProfile = {
          onboardingStatus: profRow.onboarding_status || 'pending',
          careerTrack: profRow.career_track || 'UNSPECIFIED',
          experienceLevel: profRow.experience_level || 'UNSPECIFIED',
          yearsOfExperience: profRow.years_of_experience ?? null,
          targetRole: profRow.target_role || '',
          targetRoleId: profRow.target_role_id || '',
        };
      }
    } catch {
      // ignore
    }

    return {
      id: uuid,
      uuid,
      email,
      name,
      status: mysqlUser.status,
      role: primaryRole,
      roles,
      permissions,
      recruiter: recruiterSummary,
      verificationStatus,
      avatar,
      avatarUrl: avatar,
      onboardingStatus: candidateProfile?.onboardingStatus || 'pending',
      careerTrack: candidateProfile?.careerTrack || 'UNSPECIFIED',
      experienceLevel: candidateProfile?.experienceLevel || 'UNSPECIFIED',
      yearsOfExperience: candidateProfile?.yearsOfExperience ?? null,
      targetRole: candidateProfile?.targetRole || '',
      targetRoleId: candidateProfile?.targetRoleId || '',
      mongoId: mongoUser?._id,
      _id: mongoUser?._id, // Backwards compatibility for all existing MongoDB queries
    };
  }
}

module.exports = new UserSyncService();

