const crypto = require('crypto');
const mysqlService = require('./mysql.service');
const notificationService = require('./notification.service');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');
const { INTERVIEW_TYPES } = require('../utils/interviewConfigEngine');
const { INTERVIEWER_CAPABILITIES, mapDbStatusToCapability } = require('../middleware/auth');
const dualEvaluationSynthesisService = require('./dualEvaluationSynthesis.service');
const Report = require('../models/Report');

/**
 * Valid capability state machine transitions for expert interviewers
 */
const VALID_STATE_TRANSITIONS = {
  applicant: ['pending'],
  pending: ['verified', 'rejected'],
  verified: ['suspended'],
  suspended: ['verified'],
  rejected: ['pending'],
};

/**
 * Validates whether a given string is a valid IANA timezone identifier
 */
function validateIanaTimezone(tz) {
  if (!tz || typeof tz !== 'string') return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/**
 * Sanitizes user-generated string against XSS injection
 */
function sanitizeText(str, maxLength = 3000) {
  if (!str || typeof str !== 'string') return '';
  return str
    .trim()
    .slice(0, maxLength)
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/on\w+=/gi, '');
}

/**
 * Calculates exact UTC timezone offset in milliseconds for a given date in an IANA timezone
 */
function getTimeZoneOffset(date, timeZone) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(date);
  const p = {};
  parts.forEach((part) => {
    p[part.type] = part.value;
  });
  const asUtcStr = `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`;
  const asUtc = new Date(asUtcStr);
  return asUtc.getTime() - date.getTime();
}

/**
 * Converts a local date and time string in an IANA timezone to a concrete UTC Date object
 */
function localToUtc(dateStr, timeStr, timeZone) {
  const normalizedTime = timeStr.length === 5 ? `${timeStr}:00` : timeStr;
  const targetUtc = new Date(`${dateStr}T${normalizedTime}Z`);
  const offset = getTimeZoneOffset(targetUtc, timeZone);
  return new Date(targetUtc.getTime() - offset);
}

/**
 * Expert Interviewer Service — Free Human Interviewer Marketplace
 * Handles interviewer registration, profile management, admin verification,
 * dynamic availability calculation, transactional free booking lifecycle,
 * live room integration, post-interview evaluations, and candidate reviews.
 */
class ExpertInterviewerService {
  /**
   * Helper: Resolve interviewer profile for a given user ID
   */
  async getProfileByUserId(userId) {
    if (!userId) return null;
    const profile = await mysqlService.queryOne(
      `SELECT ip.*, u.email, up.first_name, up.last_name, up.avatar_url
       FROM interviewer_profiles ip
       JOIN users u ON ip.user_id = u.id
       LEFT JOIN user_profiles up ON u.id = up.user_id
       WHERE ip.user_id = ?`,
      [userId]
    );

    if (!profile) return null;

    // Attach skills and experience
    const skills = await mysqlService.query(
      'SELECT id, skill_name, category, proficiency, years_of_experience FROM interviewer_skills WHERE interviewer_id = ? ORDER BY proficiency DESC, skill_name ASC',
      [profile.id]
    );

    const experience = await mysqlService.query(
      'SELECT id, title, company, location, start_date, end_date, is_current, description FROM interviewer_experience WHERE interviewer_id = ? ORDER BY is_current DESC, start_date DESC',
      [profile.id]
    );

    return this._formatProfile(profile, skills, experience);
  }

  /**
   * Helper: Get public profile by interviewer profile ID
   */
  async getProfileById(interviewerId, userContext = null) {
    const profile = await mysqlService.queryOne(
      `SELECT ip.*, u.email, up.first_name, up.last_name, up.avatar_url
       FROM interviewer_profiles ip
       JOIN users u ON ip.user_id = u.id
       LEFT JOIN user_profiles up ON u.id = up.user_id
       WHERE ip.id = ?`,
      [interviewerId]
    );

    if (!profile) {
      throw ApiError.notFound('Expert interviewer profile not found');
    }

    const isOwner = userContext?.id === profile.user_id;
    const isAdmin =
      userContext?.role?.toUpperCase() === 'ADMIN' ||
      (userContext?.roles && userContext.roles.map((r) => String(r).toUpperCase()).includes('ADMIN'));

    // Non-verified profiles are only visible to the owner or admins
    if (profile.verification_status !== 'verified' && !isOwner && !isAdmin) {
      throw ApiError.forbidden('This interviewer profile is currently pending verification or inactive');
    }

    const skills = await mysqlService.query(
      'SELECT id, skill_name, category, proficiency, years_of_experience FROM interviewer_skills WHERE interviewer_id = ? ORDER BY proficiency DESC, skill_name ASC',
      [profile.id]
    );

    const experience = await mysqlService.query(
      'SELECT id, title, company, location, start_date, end_date, is_current, description FROM interviewer_experience WHERE interviewer_id = ? ORDER BY is_current DESC, start_date DESC',
      [profile.id]
    );

    return this._formatProfile(profile, skills, experience, !isOwner && !isAdmin);
  }

  /**
   * Register or Update an Expert Interviewer Profile
   */
  async registerOrUpdateProfile(userId, profileData) {
    if (!userId) {
      throw ApiError.unauthorized('Authentication required to register as an expert interviewer');
    }

    const {
      headline,
      companyName,
      designation,
      experienceYears = 1,
      careerTrack = 'TECHNICAL',
      jobFamilies = [],
      modalities = [],
      bio,
      areasOfExpertise = [],
      interviewCategories = [],
      preferredLanguages = ['English'],
      educationCertifications = [],
      verificationDocuments = [],
      linkedinUrl = null,
      githubUrl = null,
      portfolioUrl = null,
      minNoticeHours = 24,
      maxHorizonDays = 14,
      skills = [],
      experience = [],
      isDraft = false,
    } = profileData;

    const existing = await mysqlService.queryOne(
      'SELECT id, verification_status, career_track, modalities FROM interviewer_profiles WHERE user_id = ?',
      [userId]
    );

    // Prevent suspended interviewers from altering profile
    if (existing && existing.verification_status === 'suspended') {
      throw ApiError.forbidden('Your interviewer profile is currently suspended. Profile modifications are not permitted.');
    }

    // Determine target verification status based on draft flag and state machine
    let targetStatus = isDraft ? 'applicant' : 'pending';
    if (existing) {
      if (existing.verification_status === 'verified') {
        targetStatus = 'verified'; // Profile edits by verified interviewers retain verified status
      } else if (existing.verification_status === 'rejected') {
        targetStatus = isDraft ? 'rejected' : 'pending'; // Re-submission transitions to pending
      } else if (existing.verification_status === 'pending') {
        targetStatus = 'pending';
      } else if (existing.verification_status === 'applicant') {
        targetStatus = isDraft ? 'applicant' : 'pending';
      }
    }

    // Input Validation (Strict for formal submission, lenient for draft)
    if (!isDraft) {
      if (!headline || !designation || !bio) {
        throw ApiError.badRequest('Headline, job designation, and professional bio are required to submit an application.');
      }

      if (!['TECHNICAL', 'NON_TECHNICAL'].includes(careerTrack)) {
        throw ApiError.badRequest("Career track must be either 'TECHNICAL' or 'NON_TECHNICAL'.");
      }

      const parsedExp = parseInt(experienceYears, 10);
      if (isNaN(parsedExp) || parsedExp < 0 || parsedExp > 60) {
        throw ApiError.badRequest('Years of experience must be an integer between 0 and 60.');
      }

      // Validate Modalities against 26 canonical modalities and career track
      if (!Array.isArray(modalities) || modalities.length === 0) {
        throw ApiError.badRequest('At least one supported canonical interview modality is required to submit an application.');
      }

      for (const mod of modalities) {
        const def = INTERVIEW_TYPES[mod];
        if (!def) {
          throw ApiError.badRequest(`Unsupported interview modality "${mod}". Modality must be one of the 26 canonical modalities.`);
        }
        if (def.track !== careerTrack) {
          throw ApiError.badRequest(
            `Contradictory track combination: Modality "${mod}" (${def.label}) belongs to track ${def.track}, but profile career track is ${careerTrack}.`
          );
        }
      }
    }

    // XSS Sanitization
    const cleanHeadline = sanitizeText(headline, 150);
    const cleanCompany = sanitizeText(companyName, 150);
    const cleanDesignation = sanitizeText(designation, 150);
    const cleanBio = sanitizeText(bio, 3000);
    const cleanTrack = ['TECHNICAL', 'NON_TECHNICAL'].includes(careerTrack) ? careerTrack : 'TECHNICAL';
    const cleanNoticeHours = Math.max(1, Math.min(168, parseInt(minNoticeHours, 10) || 24));
    const cleanHorizonDays = Math.max(1, Math.min(90, parseInt(maxHorizonDays, 10) || 14));

    let profileId = existing?.id;
    const areasJson = JSON.stringify(Array.isArray(areasOfExpertise) ? areasOfExpertise : []);
    const categoriesJson = JSON.stringify(Array.isArray(interviewCategories) ? interviewCategories : []);
    const modalitiesJson = JSON.stringify(Array.isArray(modalities) ? modalities : []);
    const jobFamiliesJson = JSON.stringify(Array.isArray(jobFamilies) ? jobFamilies : []);
    const languagesJson = JSON.stringify(Array.isArray(preferredLanguages) ? preferredLanguages : ['English']);
    const educationJson = JSON.stringify(Array.isArray(educationCertifications) ? educationCertifications : []);
    const docsJson = JSON.stringify(Array.isArray(verificationDocuments) ? verificationDocuments : []);

    if (existing) {
      await mysqlService.query(
        `UPDATE interviewer_profiles
         SET headline = ?, company_name = ?, designation = ?, experience_years = ?, career_track = ?,
             job_families = ?, bio = ?, areas_of_expertise = ?, interview_categories = ?, modalities = ?,
             preferred_languages = ?, education_certifications = ?, linkedin_url = ?, github_url = ?,
             portfolio_url = ?, verification_documents = ?, min_notice_hours = ?, max_horizon_days = ?,
             verification_status = ?,
             rejection_reason = IF(verification_status = 'pending', NULL, rejection_reason),
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [
          cleanHeadline,
          cleanCompany || null,
          cleanDesignation,
          parseInt(experienceYears, 10) || 1,
          cleanTrack,
          jobFamiliesJson,
          cleanBio,
          areasJson,
          categoriesJson,
          modalitiesJson,
          languagesJson,
          educationJson,
          linkedinUrl || null,
          githubUrl || null,
          portfolioUrl || null,
          docsJson,
          cleanNoticeHours,
          cleanHorizonDays,
          targetStatus,
          profileId,
        ]
      );
    } else {
      profileId = crypto.randomUUID();
      await mysqlService.query(
        `INSERT INTO interviewer_profiles
         (id, user_id, headline, company_name, designation, experience_years, career_track,
          job_families, bio, areas_of_expertise, interview_categories, modalities,
          preferred_languages, education_certifications, linkedin_url, github_url, portfolio_url,
          verification_documents, min_notice_hours, max_horizon_days, verification_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          profileId,
          userId,
          cleanHeadline,
          cleanCompany || null,
          cleanDesignation,
          parseInt(experienceYears, 10) || 1,
          cleanTrack,
          jobFamiliesJson,
          cleanBio,
          areasJson,
          categoriesJson,
          modalitiesJson,
          languagesJson,
          educationJson,
          linkedinUrl || null,
          githubUrl || null,
          portfolioUrl || null,
          docsJson,
          cleanNoticeHours,
          cleanHorizonDays,
          targetStatus,
        ]
      );

      // Notify platform admins if submitted for review (not draft)
      if (targetStatus === 'pending') {
        const admins = await mysqlService.query(
          "SELECT u.id FROM users u JOIN user_roles ur ON u.id = ur.user_id JOIN roles r ON ur.role_id = r.id WHERE r.name IN ('Admin', 'Super Admin') LIMIT 5"
        );
        for (const admin of admins) {
          await notificationService
            .createNotification({
              userId: admin.id,
              type: 'interviewer_application',
              title: 'New Expert Interviewer Application',
              message: `A new interviewer application from ${cleanDesignation} (${cleanCompany || 'Independent'}) requires review.`,
              link: '/admin/expert-interviewers',
            })
            .catch((err) => logger.warn(`Failed to notify admin of interviewer app: ${err.message}`));
        }
      }
    }

    // Sync Skills
    if (Array.isArray(skills)) {
      await mysqlService.query('DELETE FROM interviewer_skills WHERE interviewer_id = ?', [profileId]);
      for (const s of skills) {
        if (!s.name && !s.skill_name) continue;
        const skillName = sanitizeText(s.name || s.skill_name, 100);
        const category = s.category || 'technology';
        const proficiency = s.proficiency || 'expert';
        const yrs = parseInt(s.years_of_experience || s.experienceYears, 10) || 1;

        await mysqlService.query(
          `INSERT IGNORE INTO interviewer_skills
           (interviewer_id, skill_name, category, proficiency, years_of_experience)
           VALUES (?, ?, ?, ?, ?)`,
          [profileId, skillName, category, proficiency, yrs]
        );
      }
    }

    // Sync Experience items
    if (Array.isArray(experience)) {
      await mysqlService.query('DELETE FROM interviewer_experience WHERE interviewer_id = ?', [profileId]);
      for (const exp of experience) {
        if (!exp.title || !exp.company) continue;
        const expId = exp.id && exp.id.length === 36 ? exp.id : crypto.randomUUID();
        await mysqlService.query(
          `INSERT INTO interviewer_experience
           (id, interviewer_id, title, company, location, start_date, end_date, is_current, description)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            expId,
            profileId,
            sanitizeText(exp.title, 150),
            sanitizeText(exp.company, 150),
            sanitizeText(exp.location || '', 150) || null,
            exp.startDate || exp.start_date || '2022-01-01',
            exp.isCurrent || exp.is_current ? null : exp.endDate || exp.end_date || null,
            Boolean(exp.isCurrent || exp.is_current),
            sanitizeText(exp.description || '', 2000) || null,
          ]
        );
      }
    }

    logger.info(`Interviewer profile ${profileId} saved for user ${userId} (status: ${targetStatus})`);
    return this.getProfileById(profileId, { id: userId });
  }

  /**
   * Toggle Availability Status (available | busy | offline)
   */
  async setAvailabilityStatus(userId, status) {
    if (!['available', 'busy', 'offline'].includes(status)) {
      throw ApiError.badRequest("Invalid availability status. Must be 'available', 'busy', or 'offline'.");
    }

    const profile = await mysqlService.queryOne(
      'SELECT id, verification_status FROM interviewer_profiles WHERE user_id = ?',
      [userId]
    );

    if (!profile) {
      throw ApiError.notFound('Interviewer profile not found for this user');
    }

    if (profile.verification_status !== 'verified') {
      throw ApiError.forbidden('Only verified interviewers can update availability status');
    }

    await mysqlService.query(
      'UPDATE interviewer_profiles SET availability_status = ? WHERE id = ?',
      [status, profile.id]
    );

    return { interviewerId: profile.id, availabilityStatus: status };
  }

  /**
   * Candidate Discovery: List Verified Interviewers with Search & Filtering
   */
  async listVerifiedInterviewers({
    search = '',
    track = '',
    modality = '',
    skill = '',
    expertise = '',
    interviewType = '',
    minExperience = 0,
    maxExperience = 50,
    minRating = 0,
    availability = '',
    sort = 'rating',
    page = 1,
    limit = 12,
  } = {}) {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 12));
    const offset = (pageNum - 1) * limitNum;

    const whereClauses = ["ip.verification_status = 'verified'"];
    const params = [];

    // Career Track Filter (TECHNICAL vs NON_TECHNICAL)
    if (track && ['TECHNICAL', 'NON_TECHNICAL'].includes(track.toUpperCase())) {
      whereClauses.push('ip.career_track = ?');
      params.push(track.toUpperCase());
    }

    // Modality Filter
    if (modality && modality.trim()) {
      whereClauses.push("JSON_SEARCH(ip.modalities, 'one', ?) IS NOT NULL");
      params.push(modality.trim());
    }

    // Keyword Search (Name, Headline, Company, Designation)
    if (search && search.trim()) {
      whereClauses.push(
        `(up.first_name LIKE ? OR up.last_name LIKE ? OR ip.headline LIKE ? OR ip.company_name LIKE ? OR ip.designation LIKE ?)`
      );
      const searchParam = `%${search.trim()}%`;
      params.push(searchParam, searchParam, searchParam, searchParam, searchParam);
    }

    // Skill Filter
    if (skill && skill.trim()) {
      whereClauses.push(
        `EXISTS (SELECT 1 FROM interviewer_skills isk WHERE isk.interviewer_id = ip.id AND isk.skill_name LIKE ?)`
      );
      params.push(`%${skill.trim()}%`);
    }

    // Expertise Filter
    if (expertise && expertise.trim()) {
      whereClauses.push(
        `JSON_SEARCH(ip.areas_of_expertise, 'one', ?) IS NOT NULL`
      );
      params.push(`%${expertise.trim()}%`);
    }

    // Interview Type Filter
    if (interviewType && interviewType.trim()) {
      whereClauses.push(
        `JSON_SEARCH(ip.interview_categories, 'one', ?) IS NOT NULL`
      );
      params.push(`%${interviewType.trim()}%`);
    }

    // Experience Filter
    const minExp = parseInt(minExperience, 10) || 0;
    const maxExp = parseInt(maxExperience, 10) || 50;
    if (minExp > 0) {
      whereClauses.push('ip.experience_years >= ?');
      params.push(minExp);
    }
    if (maxExp < 50) {
      whereClauses.push('ip.experience_years <= ?');
      params.push(maxExp);
    }

    // Rating Filter
    const minRat = parseFloat(minRating) || 0;
    if (minRat > 0) {
      whereClauses.push('ip.rating >= ?');
      params.push(minRat);
    }

    // Availability Filter
    if (availability && ['available', 'busy'].includes(availability)) {
      whereClauses.push('ip.availability_status = ?');
      params.push(availability);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    // Sorting
    let orderSql = 'ORDER BY ip.rating DESC, ip.total_interviews DESC';
    if (sort === 'experience') {
      orderSql = 'ORDER BY ip.experience_years DESC, ip.rating DESC';
    } else if (sort === 'availability') {
      orderSql = "ORDER BY FIELD(ip.availability_status, 'available', 'busy', 'offline'), ip.rating DESC";
    } else if (sort === 'reviews') {
      orderSql = 'ORDER BY ip.total_reviews DESC, ip.rating DESC';
    }

    // Total Count Query
    const countRow = await mysqlService.queryOne(
      `SELECT COUNT(DISTINCT ip.id) as total
       FROM interviewer_profiles ip
       JOIN users u ON ip.user_id = u.id
       LEFT JOIN user_profiles up ON u.id = up.user_id
       ${whereSql}`,
      params
    );
    const total = countRow?.total || 0;

    // Items Query
    const rows = await mysqlService.query(
      `SELECT ip.*, u.email, up.first_name, up.last_name, up.avatar_url
       FROM interviewer_profiles ip
       JOIN users u ON ip.user_id = u.id
       LEFT JOIN user_profiles up ON u.id = up.user_id
       ${whereSql}
       ${orderSql}
       LIMIT ? OFFSET ?`,
      [...params, limitNum, offset]
    );

    // Hydrate top 5 skills for each card
    const interviewers = [];
    for (const r of rows) {
      const skills = await mysqlService.query(
        'SELECT skill_name, category, proficiency FROM interviewer_skills WHERE interviewer_id = ? LIMIT 6',
        [r.id]
      );
      interviewers.push(this._formatProfile(r, skills, [], true));
    }

    return {
      interviewers,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    };
  }

  /**
   * Get Interviewer Availability Rules
   */
  async getMyAvailability(userId) {
    const profile = await mysqlService.queryOne(
      'SELECT id, availability_status, min_notice_hours, max_horizon_days FROM interviewer_profiles WHERE user_id = ?',
      [userId]
    );
    if (!profile) {
      throw ApiError.notFound('Interviewer profile not found');
    }

    const rules = await mysqlService.query(
      `SELECT * FROM interviewer_availability
       WHERE interviewer_id = ?
       ORDER BY specific_date ASC, day_of_week ASC, start_time ASC`,
      [profile.id]
    );

    return {
      interviewerId: profile.id,
      availabilityStatus: profile.availability_status,
      minNoticeHours: profile.min_notice_hours || 24,
      maxHorizonDays: profile.max_horizon_days || 14,
      rules: rules.map((r) => ({
        id: r.id,
        dayOfWeek: r.day_of_week,
        specificDate: r.specific_date ? (typeof r.specific_date === 'string' ? r.specific_date.split('T')[0] : r.specific_date.toISOString().split('T')[0]) : null,
        startTime: r.start_time,
        endTime: r.end_time,
        breakStartTime: r.break_start_time,
        breakEndTime: r.break_end_time,
        durationMinutes: r.slot_duration_minutes,
        timezone: r.timezone,
        isBlocked: Boolean(r.is_blocked),
      })),
    };
  }

  /**
   * Configure Availability Rules (Bulk update weekly & date-specific rules)
   */
  async setAvailability(userId, { rules = [], minNoticeHours, maxHorizonDays } = {}) {
    const profile = await mysqlService.queryOne(
      'SELECT id, verification_status FROM interviewer_profiles WHERE user_id = ?',
      [userId]
    );
    if (!profile) {
      throw ApiError.notFound('Interviewer profile not found');
    }

    if (profile.verification_status !== 'verified') {
      throw ApiError.forbidden('Only verified interviewers can configure availability');
    }

    if (!Array.isArray(rules)) {
      throw ApiError.badRequest('Rules must be an array of availability configurations');
    }

    // Update notice period and horizon window if supplied
    const updateFields = [];
    const updateParams = [];
    if (minNoticeHours !== undefined) {
      const parsedNotice = parseInt(minNoticeHours, 10);
      if (isNaN(parsedNotice) || parsedNotice < 1 || parsedNotice > 168) {
        throw ApiError.badRequest('Minimum notice hours must be between 1 and 168 (7 days).');
      }
      updateFields.push('min_notice_hours = ?');
      updateParams.push(parsedNotice);
    }
    if (maxHorizonDays !== undefined) {
      const parsedHorizon = parseInt(maxHorizonDays, 10);
      if (isNaN(parsedHorizon) || parsedHorizon < 1 || parsedHorizon > 90) {
        throw ApiError.badRequest('Maximum horizon days must be between 1 and 90 days.');
      }
      updateFields.push('max_horizon_days = ?');
      updateParams.push(parsedHorizon);
    }
    if (updateFields.length > 0) {
      updateParams.push(profile.id);
      await mysqlService.query(
        `UPDATE interviewer_profiles SET ${updateFields.join(', ')} WHERE id = ?`,
        updateParams
      );
    }

    // Validate and prepare rules
    const timeRegex = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
    const validatedRules = [];

    for (const r of rules) {
      const id = r.id && r.id.length === 36 ? r.id : crypto.randomUUID();
      const dow = r.dayOfWeek !== undefined && r.dayOfWeek !== null ? parseInt(r.dayOfWeek, 10) : null;
      if (dow !== null && (dow < 0 || dow > 6)) {
        throw ApiError.badRequest('dayOfWeek must be between 0 (Sunday) and 6 (Saturday).');
      }
      const specificDate = r.specificDate || r.specific_date || null;
      if (specificDate && !/^\d{4}-\d{2}-\d{2}$/.test(specificDate)) {
        throw ApiError.badRequest(`Invalid specificDate format "${specificDate}". Expected YYYY-MM-DD.`);
      }

      const tz = r.timezone || 'UTC';
      if (!validateIanaTimezone(tz)) {
        throw ApiError.badRequest(`Invalid IANA timezone "${tz}".`);
      }

      const duration = parseInt(r.durationMinutes || r.slot_duration_minutes, 10) || 45;
      if (![30, 45, 60].includes(duration)) {
        throw ApiError.badRequest('slot duration must be 30, 45, or 60 minutes.');
      }

      const isBlocked = Boolean(r.isBlocked || r.is_blocked);
      const startTime = r.startTime || r.start_time || '09:00:00';
      const endTime = r.endTime || r.end_time || '17:00:00';

      if (!timeRegex.test(startTime) || !timeRegex.test(endTime)) {
        throw ApiError.badRequest('Start time and end time must be valid HH:mm or HH:mm:ss format.');
      }

      if (startTime >= endTime) {
        throw ApiError.badRequest('Start time must be before end time.');
      }

      const breakStartTime = r.breakStartTime || r.break_start_time || null;
      const breakEndTime = r.breakEndTime || r.break_end_time || null;

      if (breakStartTime || breakEndTime) {
        if (!breakStartTime || !breakEndTime) {
          throw ApiError.badRequest('Both breakStartTime and breakEndTime must be specified for a break period.');
        }
        if (!timeRegex.test(breakStartTime) || !timeRegex.test(breakEndTime)) {
          throw ApiError.badRequest('Break start and end times must be valid HH:mm or HH:mm:ss format.');
        }
        if (breakStartTime >= breakEndTime) {
          throw ApiError.badRequest('breakStartTime must be before breakEndTime.');
        }
        if (breakStartTime < startTime || breakEndTime > endTime) {
          throw ApiError.badRequest('Break period must be strictly within available hours (startTime <= breakStartTime < breakEndTime <= endTime).');
        }
      }

      validatedRules.push({
        id,
        interviewerId: profile.id,
        dow,
        specificDate,
        startTime,
        endTime,
        breakStartTime,
        breakEndTime,
        duration,
        tz,
        isBlocked,
      });
    }

    // Clear existing rules and insert new ones
    await mysqlService.query('DELETE FROM interviewer_availability WHERE interviewer_id = ?', [profile.id]);

    for (const vr of validatedRules) {
      await mysqlService.query(
        `INSERT INTO interviewer_availability
         (id, interviewer_id, day_of_week, specific_date, start_time, end_time, break_start_time, break_end_time, slot_duration_minutes, timezone, is_blocked)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          vr.id,
          vr.interviewerId,
          vr.dow,
          vr.specificDate,
          vr.startTime,
          vr.endTime,
          vr.breakStartTime,
          vr.breakEndTime,
          vr.duration,
          vr.tz,
          vr.isBlocked,
        ]
      );
    }

    return this.getMyAvailability(userId);
  }

  /**
   * Delete specific availability rule
   */
  async deleteAvailabilityRule(userId, ruleId) {
    const profile = await mysqlService.queryOne(
      'SELECT id, verification_status FROM interviewer_profiles WHERE user_id = ?',
      [userId]
    );
    if (!profile) throw ApiError.notFound('Interviewer profile not found');
    if (profile.verification_status !== 'verified') {
      throw ApiError.forbidden('Only verified interviewers can manage availability');
    }

    const result = await mysqlService.query(
      'DELETE FROM interviewer_availability WHERE id = ? AND interviewer_id = ?',
      [ruleId, profile.id]
    );

    if (result.affectedRows === 0) {
      throw ApiError.notFound('Availability rule not found or unauthorized');
    }

    return { message: 'Availability rule removed successfully' };
  }

  /**
   * Compute Bookable Time Slots for an Interviewer on a Specific Date / Range
   */
  async getAvailableSlots(interviewerId, { date, durationMinutes, clientTimezone } = {}) {
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw ApiError.badRequest('Date is required in YYYY-MM-DD format to compute available slots');
    }

    const profile = await mysqlService.queryOne(
      "SELECT id, user_id, verification_status, availability_status, min_notice_hours, max_horizon_days FROM interviewer_profiles WHERE id = ? AND verification_status = 'verified'",
      [interviewerId]
    );
    if (!profile) {
      throw ApiError.notFound('Verified interviewer profile not found');
    }

    if (profile.availability_status === 'offline') {
      return { date, interviewerId, totalAvailable: 0, slots: [] };
    }

    const minNoticeHours = profile.min_notice_hours !== undefined && profile.min_notice_hours !== null ? profile.min_notice_hours : 24;
    const maxHorizonDays = profile.max_horizon_days !== undefined && profile.max_horizon_days !== null ? profile.max_horizon_days : 14;
    const nowUtc = new Date();

    // Max horizon check (relative to now)
    const targetDateStartUtc = new Date(`${date}T00:00:00Z`);
    const maxHorizonLimit = new Date(nowUtc.getTime() + maxHorizonDays * 24 * 60 * 60 * 1000);
    if (targetDateStartUtc > maxHorizonLimit) {
      return { date, interviewerId, totalAvailable: 0, slots: [] };
    }

    // Determine target day of week based on targetDateStartUtc
    const dow = targetDateStartUtc.getUTCDay(); // 0 (Sun) - 6 (Sat)

    // Check specific date rules first
    let rules = await mysqlService.query(
      `SELECT * FROM interviewer_availability
       WHERE interviewer_id = ? AND specific_date = ?
       ORDER BY start_time ASC`,
      [interviewerId, date]
    );

    // If no specific date rules exist, fallback to recurring day-of-week rules
    if (rules.length === 0) {
      rules = await mysqlService.query(
        `SELECT * FROM interviewer_availability
         WHERE interviewer_id = ? AND specific_date IS NULL AND day_of_week = ?
         ORDER BY start_time ASC`,
        [interviewerId, dow]
      );
    }

    if (rules.length === 0) {
      return { date, interviewerId, totalAvailable: 0, slots: [] };
    }

    // Check if the whole day is blocked
    const isDayBlocked = rules.some((r) => r.is_blocked && (!r.start_time || (r.start_time === '00:00:00' && r.end_time === '23:59:59')));
    if (isDayBlocked) {
      return { date, interviewerId, totalAvailable: 0, slots: [] };
    }

    // Fetch existing active bookings for this interviewer on this date to prevent collisions
    const existingBookings = await mysqlService.query(
      `SELECT start_time, end_time FROM interviewer_bookings
       WHERE interviewer_id = ?
         AND scheduled_date = ?
         AND status IN ('pending', 'accepted', 'in_progress')`,
      [interviewerId, date]
    );

    const bookedIntervals = existingBookings.map((b) => ({
      start: b.start_time.substring(0, 5),
      end: b.end_time.substring(0, 5),
    }));

    const minNoticeThreshold = new Date(nowUtc.getTime() + minNoticeHours * 60 * 60 * 1000);

    const slots = [];
    for (const rule of rules) {
      if (rule.is_blocked) continue;

      const duration = parseInt(durationMinutes, 10) || rule.slot_duration_minutes || 45;
      const tz = rule.timezone || 'UTC';

      const startParts = rule.start_time.split(':').map(Number);
      const endParts = rule.end_time.split(':').map(Number);

      let currentMinute = startParts[0] * 60 + startParts[1];
      const endMinute = endParts[0] * 60 + endParts[1];

      let breakStartMin = -1;
      let breakEndMin = -1;
      if (rule.break_start_time && rule.break_end_time) {
        const bs = rule.break_start_time.split(':').map(Number);
        const be = rule.break_end_time.split(':').map(Number);
        breakStartMin = bs[0] * 60 + bs[1];
        breakEndMin = be[0] * 60 + be[1];
      }

      while (currentMinute + duration <= endMinute) {
        const slotStartMinute = currentMinute;
        const slotEndMinute = currentMinute + duration;

        // Check break interval collision
        let overlapsBreak = false;
        if (breakStartMin >= 0 && breakEndMin >= 0) {
          if (!(slotEndMinute <= breakStartMin || slotStartMinute >= breakEndMin)) {
            overlapsBreak = true;
          }
        }

        const slotStartH = String(Math.floor(slotStartMinute / 60)).padStart(2, '0');
        const slotStartM = String(slotStartMinute % 60).padStart(2, '0');
        const slotStartStr = `${slotStartH}:${slotStartM}`;

        const slotEndH = String(Math.floor(slotEndMinute / 60)).padStart(2, '0');
        const slotEndM = String(slotEndMinute % 60).padStart(2, '0');
        const slotEndStr = `${slotEndH}:${slotEndM}`;

        // Check active booking collision
        const isBooked = bookedIntervals.some(
          (b) => !(slotEndStr <= b.start || slotStartStr >= b.end)
        );

        if (!overlapsBreak && !isBooked) {
          const slotStartUtc = localToUtc(date, slotStartStr, tz);
          const slotEndUtc = localToUtc(date, slotEndStr, tz);

          // Check notice threshold
          if (slotStartUtc >= minNoticeThreshold) {
            const displayTz = (clientTimezone && validateIanaTimezone(clientTimezone)) ? clientTimezone : tz;
            let displayLocal;
            try {
              const dFmt = new Intl.DateTimeFormat('en-US', {
                timeZone: displayTz,
                hour: '2-digit',
                minute: '2-digit',
                hour12: true,
              });
              displayLocal = `${dFmt.format(slotStartUtc)} - ${dFmt.format(slotEndUtc)} (${displayTz})`;
            } catch {
              displayLocal = `${slotStartStr} - ${slotEndStr} (${tz})`;
            }

            slots.push({
              startUtc: slotStartUtc.toISOString(),
              endUtc: slotEndUtc.toISOString(),
              startTime: `${slotStartStr}:00`,
              endTime: `${slotEndStr}:00`,
              durationMinutes: duration,
              timezone: tz,
              displayLocal,
            });
          }
        }

        currentMinute += duration;
      }
    }

    return {
      date,
      interviewerId,
      totalAvailable: slots.length,
      slots,
    };
  }

  /**
   * Free Booking: Candidate Requests a Free Human Interview
   */
  async createBooking(candidateId, bookingData) {
    if (!candidateId) {
      throw ApiError.unauthorized('Candidate authentication required to request an interview');
    }

    const {
      interviewerId,
      interviewType = 'Technical Interview',
      skillsTopic = [],
      scheduledDate,
      startTime,
      endTime,
      durationMinutes = 45,
      preparationNotes = '',
    } = bookingData;

    if (!interviewerId || !scheduledDate || !startTime || !endTime) {
      throw ApiError.badRequest('Interviewer, scheduled date, start time, and end time are required.');
    }

    const formattedStartTime = startTime.length === 5 ? `${startTime}:00` : startTime;
    const formattedEndTime = endTime.length === 5 ? `${endTime}:00` : endTime;

    if (formattedStartTime >= formattedEndTime) {
      throw ApiError.badRequest('End time must be after start time.');
    }

    const duration = parseInt(durationMinutes, 10) || 45;
    if (![30, 45, 60].includes(duration)) {
      throw ApiError.badRequest('Duration must be 30, 45, or 60 minutes.');
    }

    // Validate scheduled date is not in past
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    if (scheduledDate < todayStr) {
      throw ApiError.badRequest('Cannot book an interview in the past.');
    }

    // Execute within transaction with row-level lock
    const { bookingId, roomId, candidate, interviewer } = await mysqlService.transaction(async (conn) => {
      // 1. Lock interviewer profile row
      const [interviewerRows] = await conn.execute(
        `SELECT ip.*, u.email as interviewer_email, up.first_name as interviewer_first_name, up.last_name as interviewer_last_name
         FROM interviewer_profiles ip
         JOIN users u ON ip.user_id = u.id
         LEFT JOIN user_profiles up ON u.id = up.user_id
         WHERE ip.id = ?
         FOR UPDATE`,
        [interviewerId]
      );
      const interviewer = interviewerRows?.[0];

      if (!interviewer) {
        throw ApiError.notFound('Expert interviewer profile not found');
      }

      if (interviewer.verification_status !== 'verified') {
        throw ApiError.forbidden('This interviewer is not yet verified or active for public bookings');
      }

      if (interviewer.availability_status === 'offline') {
        throw ApiError.badRequest('This interviewer is currently offline and not accepting bookings');
      }

      if (interviewer.user_id === candidateId) {
        throw ApiError.badRequest('You cannot book an interview with yourself.');
      }

      // Check minNoticeHours and maxHorizonDays
      const scheduledDateTimeUtc = new Date(`${scheduledDate}T${formattedStartTime}Z`);
      const minNoticeHours = interviewer.min_notice_hours !== undefined && interviewer.min_notice_hours !== null ? interviewer.min_notice_hours : 24;
      const maxHorizonDays = interviewer.max_horizon_days || 14;

      const minNoticeThreshold = new Date(Date.now() + minNoticeHours * 3600 * 1000);
      if (scheduledDateTimeUtc < minNoticeThreshold) {
        throw ApiError.badRequest(`Booking must be scheduled at least ${minNoticeHours} hour(s) in advance.`);
      }

      const maxHorizonLimit = new Date(Date.now() + maxHorizonDays * 24 * 3600 * 1000);
      if (scheduledDateTimeUtc > maxHorizonLimit) {
        throw ApiError.badRequest(`Booking date cannot exceed interviewer maximum booking horizon of ${maxHorizonDays} days.`);
      }

      // 2. Prevent Double-Booking Collision for Interviewer (Row Lock)
      const [existingInterviewerRows] = await conn.execute(
        `SELECT id FROM interviewer_bookings
         WHERE interviewer_id = ?
           AND scheduled_date = ?
           AND status IN ('pending', 'accepted', 'in_progress', 'reschedule_requested')
           AND NOT (end_time <= ? OR start_time >= ?)
         LIMIT 1
         FOR UPDATE`,
        [interviewerId, scheduledDate, formattedStartTime, formattedEndTime]
      );

      if (existingInterviewerRows && existingInterviewerRows.length > 0) {
        throw ApiError.conflict('This interviewer already has an active booking at the requested time slot. Please choose another slot.');
      }

      // 3. Prevent Candidate Overlapping Bookings (Row Lock)
      const [existingCandidateRows] = await conn.execute(
        `SELECT id FROM interviewer_bookings
         WHERE candidate_id = ?
           AND scheduled_date = ?
           AND status IN ('pending', 'accepted', 'in_progress', 'reschedule_requested')
           AND NOT (end_time <= ? OR start_time >= ?)
         LIMIT 1
         FOR UPDATE`,
        [candidateId, scheduledDate, formattedStartTime, formattedEndTime]
      );

      if (existingCandidateRows && existingCandidateRows.length > 0) {
        throw ApiError.conflict('You already have another interview scheduled during this time window.');
      }

      // 4. Candidate details
      const [candidateRows] = await conn.execute(
        `SELECT u.email, up.first_name, up.last_name
         FROM users u
         LEFT JOIN user_profiles up ON u.id = up.user_id
         WHERE u.id = ?`,
        [candidateId]
      );
      const candidate = candidateRows?.[0];

      const bookingId = crypto.randomUUID();
      const roomId = crypto.randomUUID();
      const scheduledAtUtc = `${scheduledDate} ${formattedStartTime}`;
      const skillsJson = JSON.stringify(Array.isArray(skillsTopic) ? skillsTopic : [skillsTopic].filter(Boolean));

      await conn.execute(
        `INSERT INTO interviewer_bookings
         (id, candidate_id, interviewer_id, room_id, interview_type, skills_topic,
          scheduled_date, start_time, end_time, duration_minutes, scheduled_at,
          preparation_notes, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
        [
          bookingId,
          candidateId,
          interviewerId,
          roomId,
          interviewType,
          skillsJson,
          scheduledDate,
          formattedStartTime,
          formattedEndTime,
          duration,
          scheduledAtUtc,
          preparationNotes || null,
        ]
      );

      return { bookingId, roomId, scheduledAtUtc, candidate, interviewer };
    });

    // 5. Notify the Interviewer of New Free Booking Request
    const candidateName = `${candidate?.first_name || ''} ${candidate?.last_name || ''}`.trim() || candidate?.email?.split('@')[0] || 'Candidate';
    await notificationService.createNotification({
      userId: interviewer.user_id,
      type: 'interviewer_booking_request',
      title: 'New Free Interview Booking Request',
      message: `${candidateName} has requested a free ${interviewType} session with you on ${scheduledDate} at ${formattedStartTime.substring(0, 5)}.`,
      link: '/interviewer/dashboard',
      metadata: { bookingId, roomId, candidateId },
    }).catch((err) => logger.warn(`Failed to notify interviewer of booking: ${err.message}`));

    logger.info(`Free booking ${bookingId} created by candidate ${candidateId} for interviewer ${interviewerId}`);
    return this.getBookingById(bookingId, { id: candidateId });
  }

  /**
   * Get Candidate's Bookings
   */
  async getCandidateBookings(candidateId, { status = '', page = 1, limit = 20 } = {}) {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (pageNum - 1) * limitNum;

    const whereClauses = ['b.candidate_id = ?'];
    const params = [candidateId];

    if (status && status.trim()) {
      whereClauses.push('b.status = ?');
      params.push(status.trim().toLowerCase());
    }

    const whereSql = `WHERE ${whereClauses.join(' AND ')}`;

    const countRow = await mysqlService.queryOne(
      `SELECT COUNT(*) as total FROM interviewer_bookings b ${whereSql}`,
      params
    );
    const total = countRow?.total || 0;

    const rows = await mysqlService.query(
      `SELECT b.*,
              ip.headline, ip.company_name, ip.designation, ip.rating,
              u.email AS interviewer_email, up.first_name AS interviewer_first_name, up.last_name AS interviewer_last_name, up.avatar_url AS interviewer_avatar,
              e.id AS evaluation_id, e.overall_score,
              r.id AS review_id, r.rating AS candidate_review_rating
       FROM interviewer_bookings b
       JOIN interviewer_profiles ip ON b.interviewer_id = ip.id
       JOIN users u ON ip.user_id = u.id
       LEFT JOIN user_profiles up ON u.id = up.user_id
       LEFT JOIN interviewer_evaluations e ON b.id = e.booking_id
       LEFT JOIN interviewer_reviews r ON b.id = r.booking_id
       ${whereSql}
       ORDER BY b.scheduled_date DESC, b.start_time DESC
       LIMIT ? OFFSET ?`,
      [...params, limitNum, offset]
    );

    return {
      bookings: rows.map((r) => this._formatBooking(r)),
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    };
  }

  /**
   * Get Interviewer's Bookings
   */
  async getInterviewerBookings(userId, { status = '', page = 1, limit = 20 } = {}) {
    const profile = await mysqlService.queryOne(
      'SELECT id FROM interviewer_profiles WHERE user_id = ?',
      [userId]
    );
    if (!profile) {
      throw ApiError.notFound('Interviewer profile not found for this user');
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (pageNum - 1) * limitNum;

    const whereClauses = ['b.interviewer_id = ?'];
    const params = [profile.id];

    if (status && status.trim()) {
      whereClauses.push('b.status = ?');
      params.push(status.trim().toLowerCase());
    }

    const whereSql = `WHERE ${whereClauses.join(' AND ')}`;

    const countRow = await mysqlService.queryOne(
      `SELECT COUNT(*) as total FROM interviewer_bookings b ${whereSql}`,
      params
    );
    const total = countRow?.total || 0;

    const rows = await mysqlService.query(
      `SELECT b.*,
              ip.headline, ip.company_name, ip.designation,
              cu.email AS candidate_email, cp.first_name AS candidate_first_name, cp.last_name AS candidate_last_name, cp.avatar_url AS candidate_avatar,
              e.id AS evaluation_id, e.overall_score,
              r.id AS review_id, r.rating AS candidate_review_rating
       FROM interviewer_bookings b
       JOIN interviewer_profiles ip ON b.interviewer_id = ip.id
       JOIN users cu ON b.candidate_id = cu.id
       LEFT JOIN user_profiles cp ON cu.id = cp.user_id
       LEFT JOIN interviewer_evaluations e ON b.id = e.booking_id
       LEFT JOIN interviewer_reviews r ON b.id = r.booking_id
       ${whereSql}
       ORDER BY b.scheduled_date DESC, b.start_time DESC
       LIMIT ? OFFSET ?`,
      [...params, limitNum, offset]
    );

    return {
      bookings: rows.map((r) => this._formatBooking(r)),
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    };
  }

  /**
   * Get Booking Details with Authorization Check
   */
  async getBookingById(bookingId, userContext = {}) {
    const booking = await mysqlService.queryOne(
      `SELECT b.*,
              ip.user_id AS interviewer_user_id, ip.headline, ip.company_name, ip.designation, ip.rating AS interviewer_rating,
              iu.email AS interviewer_email, iup.first_name AS interviewer_first_name, iup.last_name AS interviewer_last_name, iup.avatar_url AS interviewer_avatar,
              cu.email AS candidate_email, cup.first_name AS candidate_first_name, cup.last_name AS candidate_last_name, cup.avatar_url AS candidate_avatar,
              e.id AS evaluation_id, e.overall_score,
              r.id AS review_id, r.rating AS candidate_review_rating
       FROM interviewer_bookings b
       JOIN interviewer_profiles ip ON b.interviewer_id = ip.id
       JOIN users iu ON ip.user_id = iu.id
       LEFT JOIN user_profiles iup ON iu.id = iup.user_id
       JOIN users cu ON b.candidate_id = cu.id
       LEFT JOIN user_profiles cup ON cu.id = cup.user_id
       LEFT JOIN interviewer_evaluations e ON b.id = e.booking_id
       LEFT JOIN interviewer_reviews r ON b.id = r.booking_id
       WHERE b.id = ?`,
      [bookingId]
    );

    if (!booking) {
      throw ApiError.notFound('Interview booking not found');
    }

    const currentUserId = userContext?.id;
    const isCandidate = booking.candidate_id === currentUserId;
    const isInterviewer = booking.interviewer_user_id === currentUserId;
    const isAdmin =
      userContext?.role?.toUpperCase() === 'ADMIN' ||
      (userContext?.roles && userContext.roles.map((r) => String(r).toUpperCase()).includes('ADMIN'));

    if (!isCandidate && !isInterviewer && !isAdmin) {
      throw ApiError.forbidden('You do not have permission to access this booking record');
    }

    return this._formatBooking(booking);
  }

  /**
   * Helper: Retrieve booking and verify interviewer ownership
   */
  async _getBookingForInterviewerAction(userId, bookingId) {
    const booking = await mysqlService.queryOne(
      `SELECT b.*, ip.user_id AS interviewer_user_id,
              iu.email AS interviewer_email, iup.first_name AS interviewer_first_name, iup.last_name AS interviewer_last_name,
              cu.email AS candidate_email, cup.first_name AS candidate_first_name, cup.last_name AS candidate_last_name
       FROM interviewer_bookings b
       JOIN interviewer_profiles ip ON b.interviewer_id = ip.id
       JOIN users iu ON ip.user_id = iu.id
       LEFT JOIN user_profiles iup ON iu.id = iup.user_id
       JOIN users cu ON b.candidate_id = cu.id
       LEFT JOIN user_profiles cup ON cu.id = cup.user_id
       WHERE b.id = ?`,
      [bookingId]
    );

    if (!booking) {
      throw ApiError.notFound('Booking not found');
    }

    if (booking.interviewer_user_id !== userId) {
      throw ApiError.forbidden('You are not authorized to manage this interview booking');
    }

    return booking;
  }

  /**
   * Interviewer: Accept Booking Request
   */
  async acceptBooking(userId, bookingId) {
    const booking = await this._getBookingForInterviewerAction(userId, bookingId);

    if (booking.status !== 'pending' && booking.status !== 'reschedule_requested') {
      throw ApiError.badRequest(`Cannot accept booking in current status: ${booking.status}`);
    }

    // Check collision before accepting: ensure interviewer has no conflicting accepted/in_progress booking
    const collision = await mysqlService.queryOne(
      `SELECT id FROM interviewer_bookings
       WHERE interviewer_id = ?
         AND scheduled_date = ?
         AND id != ?
         AND status IN ('accepted', 'in_progress')
         AND NOT (end_time <= ? OR start_time >= ?)
       LIMIT 1`,
      [booking.interviewer_id, booking.scheduled_date, bookingId, booking.start_time, booking.end_time]
    );

    if (collision) {
      throw ApiError.conflict('Cannot accept booking: you already have another confirmed interview at this time slot.');
    }

    await mysqlService.query(
      "UPDATE interviewer_bookings SET status = 'accepted', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
      [bookingId]
    );

    // Notify Candidate
    const interviewerName = `${booking.interviewer_first_name || ''} ${booking.interviewer_last_name || ''}`.trim() || 'Your expert interviewer';
    await notificationService.createNotification({
      userId: booking.candidate_id,
      type: 'booking_accepted',
      title: 'Interview Booking Confirmed!',
      message: `${interviewerName} accepted your interview request for ${booking.scheduled_date} at ${booking.start_time.substring(0, 5)}. Join room when session starts!`,
      link: `/live-interview?room=${booking.room_id}`,
      metadata: { bookingId, roomId: booking.room_id },
    }).catch((err) => logger.warn(`Failed to notify candidate: ${err.message}`));

    logger.info(`Booking ${bookingId} accepted by interviewer ${userId}`);
    return this.getBookingById(bookingId, { id: userId });
  }

  /**
   * Interviewer: Reject Booking Request
   */
  async rejectBooking(userId, bookingId, rejectionReason = '') {
    if (!rejectionReason || !rejectionReason.trim()) {
      throw ApiError.badRequest('A reason must be provided when declining an interview request.');
    }

    const booking = await this._getBookingForInterviewerAction(userId, bookingId);

    if (booking.status !== 'pending' && booking.status !== 'reschedule_requested') {
      throw ApiError.badRequest(`Cannot reject booking in current status: ${booking.status}`);
    }

    await mysqlService.query(
      "UPDATE interviewer_bookings SET status = 'rejected', rejection_reason = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
      [rejectionReason.trim(), bookingId]
    );

    // Notify Candidate
    const interviewerName = `${booking.interviewer_first_name || ''} ${booking.interviewer_last_name || ''}`.trim() || 'The interviewer';
    await notificationService.createNotification({
      userId: booking.candidate_id,
      type: 'booking_rejected',
      title: 'Interview Booking Declined',
      message: `${interviewerName} was unable to accept your request: "${rejectionReason.trim()}". You can explore other slots or interviewers.`,
      link: '/candidate/interviewers',
      metadata: { bookingId },
    }).catch((err) => logger.warn(`Failed to notify candidate: ${err.message}`));

    return this.getBookingById(bookingId, { id: userId });
  }

  /**
   * Reschedule Workflow: Propose New Date & Time
   */
  async requestReschedule(userId, bookingId, { proposedDate, proposedStartTime, proposedEndTime, notes }) {
    if (!proposedDate || !proposedStartTime || !proposedEndTime) {
      throw ApiError.badRequest('Proposed date, start time, and end time are required.');
    }

    const formattedStartTime = proposedStartTime.length === 5 ? `${proposedStartTime}:00` : proposedStartTime;
    const formattedEndTime = proposedEndTime.length === 5 ? `${proposedEndTime}:00` : proposedEndTime;

    if (formattedStartTime >= formattedEndTime) {
      throw ApiError.badRequest('Proposed end time must be after start time.');
    }

    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    if (proposedDate < todayStr) {
      throw ApiError.badRequest('Cannot reschedule to a date in the past.');
    }

    const booking = await mysqlService.queryOne(
      `SELECT b.*, ip.user_id AS interviewer_user_id,
              iu.email AS interviewer_email, iup.first_name AS interviewer_first_name, iup.last_name AS interviewer_last_name,
              cu.email AS candidate_email, cup.first_name AS candidate_first_name, cup.last_name AS candidate_last_name
       FROM interviewer_bookings b
       JOIN interviewer_profiles ip ON b.interviewer_id = ip.id
       JOIN users iu ON ip.user_id = iu.id
       LEFT JOIN user_profiles iup ON iu.id = iup.user_id
       JOIN users cu ON b.candidate_id = cu.id
       LEFT JOIN user_profiles cup ON cu.id = cup.user_id
       WHERE b.id = ?`,
      [bookingId]
    );

    if (!booking) throw ApiError.notFound('Booking not found');

    const isCandidate = booking.candidate_id === userId;
    const isInterviewer = booking.interviewer_user_id === userId;

    if (!isCandidate && !isInterviewer) {
      throw ApiError.forbidden('Unauthorized to reschedule this booking');
    }

    if (!['pending', 'accepted', 'reschedule_requested'].includes(booking.status)) {
      throw ApiError.badRequest(`Cannot reschedule booking with status '${booking.status}'`);
    }

    // Check collision for the proposed slot
    const existingCollision = await mysqlService.queryOne(
      `SELECT id FROM interviewer_bookings
       WHERE interviewer_id = ?
         AND scheduled_date = ?
         AND id != ?
         AND status IN ('pending', 'accepted', 'in_progress', 'reschedule_requested')
         AND NOT (end_time <= ? OR start_time >= ?)
       LIMIT 1`,
      [booking.interviewer_id, proposedDate, bookingId, formattedStartTime, formattedEndTime]
    );

    if (existingCollision) {
      throw ApiError.conflict('The interviewer already has another active booking at that proposed time.');
    }

    await mysqlService.query(
      `UPDATE interviewer_bookings
       SET status = 'reschedule_requested',
           reschedule_proposed_date = ?,
           reschedule_proposed_start_time = ?,
           reschedule_proposed_end_time = ?,
           reschedule_notes = ?,
           reschedule_requested_by = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [proposedDate, formattedStartTime, formattedEndTime, notes || null, userId, bookingId]
    );

    // Notify the other party
    const targetUserId = isCandidate ? booking.interviewer_user_id : booking.candidate_id;
    const senderName = isCandidate
      ? `${booking.candidate_first_name || ''} ${booking.candidate_last_name || ''}`.trim() || 'Candidate'
      : `${booking.interviewer_first_name || ''} ${booking.interviewer_last_name || ''}`.trim() || 'Interviewer';

    await notificationService.createNotification({
      userId: targetUserId,
      type: 'booking_reschedule_requested',
      title: 'Interview Reschedule Proposed',
      message: `${senderName} proposed rescheduling your interview to ${proposedDate} at ${formattedStartTime.substring(0, 5)}.`,
      link: isCandidate ? '/interviewer/dashboard' : '/candidate/interviewers',
      metadata: { bookingId, proposedDate, proposedStartTime: formattedStartTime },
    }).catch((err) => logger.warn(`Failed to notify of reschedule: ${err.message}`));

    return this.getBookingById(bookingId, { id: userId });
  }

  /**
   * Reschedule Workflow: Respond to Proposed Slot (accept | decline)
   */
  async respondReschedule(userId, bookingId, { decision }) {
    if (!['accept', 'decline'].includes(decision)) {
      throw ApiError.badRequest("Decision must be either 'accept' or 'decline'");
    }

    const booking = await mysqlService.queryOne(
      `SELECT b.*, ip.user_id AS interviewer_user_id,
              iu.email AS interviewer_email, iup.first_name AS interviewer_first_name, iup.last_name AS interviewer_last_name,
              cu.email AS candidate_email, cup.first_name AS candidate_first_name, cup.last_name AS candidate_last_name
       FROM interviewer_bookings b
       JOIN interviewer_profiles ip ON b.interviewer_id = ip.id
       JOIN users iu ON ip.user_id = iu.id
       LEFT JOIN user_profiles iup ON iu.id = iup.user_id
       JOIN users cu ON b.candidate_id = cu.id
       LEFT JOIN user_profiles cup ON cu.id = cup.user_id
       WHERE b.id = ?`,
      [bookingId]
    );

    if (!booking) throw ApiError.notFound('Booking not found');
    if (booking.status !== 'reschedule_requested') {
      throw ApiError.badRequest('Booking does not currently have a pending reschedule request');
    }

    const isCandidate = booking.candidate_id === userId;
    const isInterviewer = booking.interviewer_user_id === userId;

    if (!isCandidate && !isInterviewer) {
      throw ApiError.forbidden('Unauthorized to respond to this reschedule request');
    }

    // Guard: Responder cannot be the one who requested it
    if (booking.reschedule_requested_by && booking.reschedule_requested_by === userId) {
      throw ApiError.forbidden('You cannot accept or decline your own reschedule proposal. Awaiting counter-party response.');
    }

    const targetUserId = isCandidate ? booking.interviewer_user_id : booking.candidate_id;
    const responderName = isCandidate
      ? `${booking.candidate_first_name || ''} ${booking.candidate_last_name || ''}`.trim() || 'Candidate'
      : `${booking.interviewer_first_name || ''} ${booking.interviewer_last_name || ''}`.trim() || 'Interviewer';

    if (decision === 'accept') {
      if (!booking.reschedule_proposed_date || !booking.reschedule_proposed_start_time) {
        throw ApiError.badRequest('No proposed reschedule time found on this booking');
      }

      let dateStr = '';
      if (booking.reschedule_proposed_date instanceof Date) {
        const d = booking.reschedule_proposed_date;
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        dateStr = `${year}-${month}-${day}`;
      } else {
        dateStr = String(booking.reschedule_proposed_date).split('T')[0];
      }

      const timeStr = String(booking.reschedule_proposed_start_time).substring(0, 8);
      const newScheduledAt = `${dateStr} ${timeStr}`;

      // Check collision before accepting
      const collision = await mysqlService.queryOne(
        `SELECT id FROM interviewer_bookings
         WHERE interviewer_id = ?
           AND scheduled_date = ?
           AND id != ?
           AND status IN ('pending', 'accepted', 'in_progress', 'reschedule_requested')
           AND NOT (end_time <= ? OR start_time >= ?)
         LIMIT 1`,
        [booking.interviewer_id, dateStr, bookingId, timeStr, booking.reschedule_proposed_end_time]
      );

      if (collision) {
        throw ApiError.conflict('The proposed reschedule slot is no longer available due to a scheduling conflict.');
      }

      await mysqlService.query(
        `UPDATE interviewer_bookings
         SET status = 'accepted',
             scheduled_date = reschedule_proposed_date,
             start_time = reschedule_proposed_start_time,
             end_time = reschedule_proposed_end_time,
             scheduled_at = ?,
             reschedule_proposed_date = NULL,
             reschedule_proposed_start_time = NULL,
             reschedule_proposed_end_time = NULL,
             reschedule_notes = NULL,
             reschedule_requested_by = NULL,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [newScheduledAt, bookingId]
      );

      await notificationService.createNotification({
        userId: targetUserId,
        type: 'booking_reschedule_accepted',
        title: 'Interview Reschedule Accepted',
        message: `${responderName} accepted the proposed reschedule to ${dateStr} at ${timeStr.substring(0, 5)}.`,
        link: isCandidate ? '/interviewer/dashboard' : '/candidate/interviewers',
        metadata: { bookingId, date: dateStr, time: timeStr },
      }).catch((err) => logger.warn(`Failed to notify of reschedule accept: ${err.message}`));
    } else {
      // Revert to accepted status with original schedule
      await mysqlService.query(
        `UPDATE interviewer_bookings
         SET status = 'accepted',
             reschedule_proposed_date = NULL,
             reschedule_proposed_start_time = NULL,
             reschedule_proposed_end_time = NULL,
             reschedule_notes = NULL,
             reschedule_requested_by = NULL,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [bookingId]
      );

      await notificationService.createNotification({
        userId: targetUserId,
        type: 'booking_reschedule_declined',
        title: 'Interview Reschedule Declined',
        message: `${responderName} declined the proposed reschedule. The interview remains at its original scheduled time.`,
        link: isCandidate ? '/interviewer/dashboard' : '/candidate/interviewers',
        metadata: { bookingId },
      }).catch((err) => logger.warn(`Failed to notify of reschedule decline: ${err.message}`));
    }

    return this.getBookingById(bookingId, { id: userId });
  }

  /**
   * Cancel Booking
   */
  async cancelBooking(userId, bookingId, cancellationReason = '') {
    if (!cancellationReason || !cancellationReason.trim()) {
      throw ApiError.badRequest('Cancellation reason is required.');
    }

    const booking = await mysqlService.queryOne(
      `SELECT b.*, ip.user_id AS interviewer_user_id,
              iu.email AS interviewer_email, iup.first_name AS interviewer_first_name, iup.last_name AS interviewer_last_name,
              cu.email AS candidate_email, cup.first_name AS candidate_first_name, cup.last_name AS candidate_last_name
       FROM interviewer_bookings b
       JOIN interviewer_profiles ip ON b.interviewer_id = ip.id
       JOIN users iu ON ip.user_id = iu.id
       LEFT JOIN user_profiles iup ON iu.id = iup.user_id
       JOIN users cu ON b.candidate_id = cu.id
       LEFT JOIN user_profiles cup ON cu.id = cup.user_id
       WHERE b.id = ?`,
      [bookingId]
    );

    if (!booking) throw ApiError.notFound('Booking not found');

    const isCandidate = booking.candidate_id === userId;
    const isInterviewer = booking.interviewer_user_id === userId;
    const isAdmin = false; // verified via middleware

    if (!isCandidate && !isInterviewer && !isAdmin) {
      throw ApiError.forbidden('You are not authorized to cancel this booking');
    }

    if (['completed', 'cancelled', 'no_show'].includes(booking.status)) {
      throw ApiError.badRequest(`Cannot cancel an interview that is already ${booking.status}`);
    }

    await mysqlService.query(
      `UPDATE interviewer_bookings
       SET status = 'cancelled',
           cancelled_by = ?,
           cancellation_reason = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [userId, cancellationReason.trim(), bookingId]
    );

    // Notify the other party
    const targetUserId = isCandidate ? booking.interviewer_user_id : booking.candidate_id;
    const actorName = isCandidate
      ? `${booking.candidate_first_name || ''} ${booking.candidate_last_name || ''}`.trim() || 'Candidate'
      : `${booking.interviewer_first_name || ''} ${booking.interviewer_last_name || ''}`.trim() || 'Interviewer';

    await notificationService.createNotification({
      userId: targetUserId,
      type: 'booking_cancelled',
      title: 'Interview Session Cancelled',
      message: `${actorName} cancelled the interview scheduled for ${booking.scheduled_date} at ${booking.start_time.substring(0, 5)}: "${cancellationReason.trim()}".`,
      link: isCandidate ? '/interviewer/dashboard' : '/candidate/interviewers',
      metadata: { bookingId },
    }).catch((err) => logger.warn(`Failed to notify of cancellation: ${err.message}`));

    return this.getBookingById(bookingId, { id: userId });
  }

  /**
   * Start Interview Session: Transitions accepted booking to in_progress
   */
  async startInterviewSession(userId, bookingId) {
    const booking = await mysqlService.queryOne(
      `SELECT b.*, ip.user_id AS interviewer_user_id
       FROM interviewer_bookings b
       JOIN interviewer_profiles ip ON b.interviewer_id = ip.id
       WHERE b.id = ?`,
      [bookingId]
    );

    if (!booking) throw ApiError.notFound('Booking not found');

    const isCandidate = booking.candidate_id === userId;
    const isInterviewer = booking.interviewer_user_id === userId;

    if (!isCandidate && !isInterviewer) {
      throw ApiError.forbidden('You are not authorized to access this interview session');
    }

    if (booking.status === 'in_progress') {
      return this.getBookingById(bookingId, { id: userId });
    }

    if (booking.status !== 'accepted') {
      throw ApiError.badRequest(`Cannot start interview in status '${booking.status}'`);
    }

    await mysqlService.query(
      `UPDATE interviewer_bookings
       SET status = 'in_progress',
           started_at = COALESCE(started_at, CURRENT_TIMESTAMP),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [bookingId]
    );

    return this.getBookingById(bookingId, { id: userId });
  }

  /**
   * Mark No-Show: Interviewer marks session as no-show
   */
  async markNoShow(userId, bookingId, { noShowParty = 'candidate', reason = '' } = {}) {
    if (!reason || !reason.trim()) {
      throw ApiError.badRequest('A reason must be provided when marking a session as no-show');
    }

    if (!['candidate', 'interviewer', 'both'].includes(noShowParty)) {
      throw ApiError.badRequest("noShowParty must be 'candidate', 'interviewer', or 'both'");
    }

    const booking = await mysqlService.queryOne(
      `SELECT b.*, ip.user_id AS interviewer_user_id,
              iu.email AS interviewer_email, iup.first_name AS interviewer_first_name, iup.last_name AS interviewer_last_name,
              cu.email AS candidate_email, cup.first_name AS candidate_first_name, cup.last_name AS candidate_last_name
       FROM interviewer_bookings b
       JOIN interviewer_profiles ip ON b.interviewer_id = ip.id
       JOIN users iu ON ip.user_id = iu.id
       LEFT JOIN user_profiles iup ON iu.id = iup.user_id
       JOIN users cu ON b.candidate_id = cu.id
       LEFT JOIN user_profiles cup ON cu.id = cup.user_id
       WHERE b.id = ?`,
      [bookingId]
    );

    if (!booking) throw ApiError.notFound('Booking not found');

    const isInterviewer = booking.interviewer_user_id === userId;
    if (!isInterviewer) {
      throw ApiError.forbidden('Only the assigned interviewer can mark a session as no-show');
    }

    if (!['accepted', 'in_progress'].includes(booking.status)) {
      throw ApiError.badRequest(`Cannot mark no-show for a booking with status '${booking.status}'`);
    }

    await mysqlService.query(
      `UPDATE interviewer_bookings
       SET status = 'no_show',
           no_show_party = ?,
           no_show_reason = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [noShowParty, reason.trim(), bookingId]
    );

    // Notify the candidate if candidate was no-show
    if (noShowParty === 'candidate' || noShowParty === 'both') {
      await notificationService.createNotification({
        userId: booking.candidate_id,
        type: 'booking_no_show',
        title: 'Interview Session Marked as No-Show',
        message: `Your interview session scheduled for ${booking.scheduled_date} at ${booking.start_time.substring(0, 5)} was marked as no-show: "${reason.trim()}".`,
        link: '/candidate/interviewers',
        metadata: { bookingId, noShowParty },
      }).catch((err) => logger.warn(`Failed to notify of no-show: ${err.message}`));
    }

    return this.getBookingById(bookingId, { id: userId });
  }

  /**
   * Submit Post-Interview Human Evaluation & Scorecard
   * Phase 6.4: Human Scorecard Submission & Dual-Evaluation Report Synthesis
   */
  async submitEvaluation(userId, evaluationData) {
    const {
      bookingId,
      overallScore,
      technicalScore,
      problemSolvingScore,
      communicationScore,
      confidenceScore,
      criteriaScores = {},
      rubricType = null,
      strengths = [],
      growthAreas = [],
      detailedFeedback,
      recommendedTopics = [],
      recommendation = 'hire',
      interviewId = null,
      linkedInterviewId = null,
    } = evaluationData;

    if (!bookingId || !detailedFeedback) {
      throw ApiError.badRequest('Booking ID and detailed feedback are required.');
    }

    if (overallScore !== undefined && overallScore !== null) {
      const overallNum = parseFloat(overallScore);
      if (isNaN(overallNum) || overallNum < 0 || overallNum > 10) {
        throw ApiError.badRequest('Overall score must be a number between 0.0 and 10.0');
      }
    }

    const booking = await mysqlService.queryOne(
      `SELECT b.*, ip.id AS interviewer_profile_id, ip.user_id AS interviewer_user_id
       FROM interviewer_bookings b
       JOIN interviewer_profiles ip ON b.interviewer_id = ip.id
       WHERE b.id = ?`,
      [bookingId]
    );

    if (!booking) throw ApiError.notFound('Interview booking not found');

    if (booking.interviewer_user_id !== userId) {
      throw ApiError.forbidden('Only the assigned interviewer can submit an evaluation for this booking');
    }

    // Verify booking status is eligible for evaluation (accepted, in_progress, or completed)
    const allowedStatuses = ['accepted', 'in_progress', 'completed'];
    if (!allowedStatuses.includes(booking.status)) {
      throw ApiError.badRequest(`Cannot submit evaluation for a booking that is currently ${booking.status}.`);
    }

    // Check if evaluation already exists (enforcing is_locked immutability)
    const existing = await mysqlService.queryOne(
      'SELECT id, is_locked FROM interviewer_evaluations WHERE booking_id = ?',
      [bookingId]
    );
    if (existing) {
      throw ApiError.conflict('An evaluation has already been submitted for this interview and is locked.');
    }

    // Validate and normalize 5-criteria rubric scores matching Phase 5
    const categoryOrModality = rubricType || booking.interview_type || booking.skills_topic || 'technical';
    const {
      rubricType: resolvedRubricType,
      normalizedCriteria,
      computedOverallScore,
      legacyScores,
    } = dualEvaluationSynthesisService.validateAndNormalizeHumanCriteria(
      criteriaScores,
      rubricType,
      categoryOrModality
    );

    const finalOverallScore = overallScore !== undefined && overallScore !== null
      ? parseFloat(overallScore)
      : computedOverallScore;
    const finalTechScore = technicalScore !== undefined && technicalScore !== null
      ? parseFloat(technicalScore)
      : legacyScores.technicalScore;
    const finalProbScore = problemSolvingScore !== undefined && problemSolvingScore !== null
      ? parseFloat(problemSolvingScore)
      : legacyScores.problemSolvingScore;
    const finalCommScore = communicationScore !== undefined && communicationScore !== null
      ? parseFloat(communicationScore)
      : legacyScores.communicationScore;
    const finalConfScore = confidenceScore !== undefined && confidenceScore !== null
      ? parseFloat(confidenceScore)
      : legacyScores.confidenceScore;

    const evalId = crypto.randomUUID();
    const criteriaJson = JSON.stringify(normalizedCriteria);
    const strengthsJson = JSON.stringify(Array.isArray(strengths) ? strengths : []);
    const growthJson = JSON.stringify(Array.isArray(growthAreas) ? growthAreas : []);
    const topicsJson = JSON.stringify(Array.isArray(recommendedTopics) ? recommendedTopics : []);

    await mysqlService.query(
      `INSERT INTO interviewer_evaluations
       (id, booking_id, interviewer_id, candidate_id, overall_score, technical_score,
        problem_solving_score, communication_score, confidence_score, criteria_scores,
        rubric_type, strengths, growth_areas, detailed_feedback, recommended_topics,
        recommendation, is_locked)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE)`,
      [
        evalId,
        bookingId,
        booking.interviewer_profile_id,
        booking.candidate_id,
        finalOverallScore,
        finalTechScore,
        finalProbScore,
        finalCommScore,
        finalConfScore,
        criteriaJson,
        resolvedRubricType,
        strengthsJson,
        growthJson,
        detailedFeedback,
        topicsJson,
        recommendation,
      ]
    );

    // Mark booking as completed
    await mysqlService.query(
      "UPDATE interviewer_bookings SET status = 'completed', completed_at = CURRENT_TIMESTAMP WHERE id = ?",
      [bookingId]
    );

    // Increment interviewer's total completed interviews
    await mysqlService.query(
      'UPDATE interviewer_profiles SET total_interviews = total_interviews + 1 WHERE id = ?',
      [booking.interviewer_profile_id]
    );

    // Prepare human evaluation object for dual synthesis
    const humanEvaluationRow = {
      id: evalId,
      booking_id: bookingId,
      interviewer_id: booking.interviewer_profile_id,
      candidate_id: booking.candidate_id,
      overall_score: finalOverallScore,
      technical_score: finalTechScore,
      problem_solving_score: finalProbScore,
      communication_score: finalCommScore,
      confidence_score: finalConfScore,
      criteria_scores: criteriaJson,
      rubric_type: resolvedRubricType,
      strengths: strengthsJson,
      growth_areas: growthJson,
      detailed_feedback: detailedFeedback,
      recommended_topics: topicsJson,
      recommendation,
      is_locked: 1,
      created_at: new Date(),
    };

    // Synthesize dual-evaluation if candidate has an AI Report
    const targetInterviewId = interviewId || linkedInterviewId;
    await dualEvaluationSynthesisService.linkAndSynthesize(
      bookingId,
      humanEvaluationRow,
      targetInterviewId,
      booking.candidate_id
    ).catch((err) => logger.warn(`[DualSynthesis] Background synthesis skipped or failed: ${err.message}`));

    // Notify Candidate of Ready Evaluation
    await notificationService.createNotification({
      userId: booking.candidate_id,
      type: 'evaluation_ready',
      title: 'Interview Scorecard & Evaluation Ready!',
      message: `Your expert interviewer has published your detailed scorecard (Score: ${finalOverallScore}/10) and feedback.`,
      link: `/reports/${bookingId}?type=expert`,
      metadata: { bookingId, evalId },
    }).catch((err) => logger.warn(`Failed to notify candidate of evaluation: ${err.message}`));

    logger.info(`Evaluation ${evalId} submitted for booking ${bookingId}`);
    return this.getEvaluationByBookingId(bookingId, { id: userId });
  }

  /**
   * Get Evaluation by Booking ID
   */
  async getEvaluationByBookingId(bookingId, userContext = {}) {
    const evaluation = await mysqlService.queryOne(
      `SELECT e.*,
              b.interview_type, b.scheduled_date, b.duration_minutes, b.room_id,
              ip.headline, ip.company_name, ip.designation, ip.user_id AS interviewer_user_id,
              iu.email AS interviewer_email, iup.first_name AS interviewer_first_name, iup.last_name AS interviewer_last_name, iup.avatar_url AS interviewer_avatar,
              cu.email AS candidate_email, cup.first_name AS candidate_first_name, cup.last_name AS candidate_last_name, cup.avatar_url AS candidate_avatar
       FROM interviewer_evaluations e
       JOIN interviewer_bookings b ON e.booking_id = b.id
       JOIN interviewer_profiles ip ON e.interviewer_id = ip.id
       JOIN users iu ON ip.user_id = iu.id
       LEFT JOIN user_profiles iup ON iu.id = iup.user_id
       JOIN users cu ON e.candidate_id = cu.id
       LEFT JOIN user_profiles cup ON cu.id = cup.user_id
       WHERE e.booking_id = ?`,
      [bookingId]
    );

    if (!evaluation) {
      throw ApiError.notFound('Evaluation report not found for this interview');
    }

    const currentUserId = userContext?.id;
    const isCandidate = evaluation.candidate_id === currentUserId;
    const isInterviewer = evaluation.interviewer_user_id === currentUserId;
    const isAdmin =
      userContext?.role?.toUpperCase() === 'ADMIN' ||
      (userContext?.roles && userContext.roles.map((r) => String(r).toUpperCase()).includes('ADMIN'));

    if (!isCandidate && !isInterviewer && !isAdmin) {
      throw ApiError.forbidden('You do not have permission to view this evaluation');
    }

    return this._formatEvaluation(evaluation);
  }

  /**
   * Get Dual Scorecard for a Booking
   */
  async getDualScorecard(bookingId, userContext = {}) {
    const evaluation = await this.getEvaluationByBookingId(bookingId, userContext);
    let dualScorecard = null;
    let aiPerspective = null;

    if (evaluation.dualReportId) {
      const report = await Report.findById(evaluation.dualReportId).lean();
      if (report) {
        dualScorecard = report.dualScorecard;
        aiPerspective = {
          reportId: report._id,
          interviewId: report.interviewId,
          category: report.category,
          role: report.role,
          overallScore: report.scores?.overall,
          questionCount: report.questionSummaries?.length,
          strengths: report.strengths,
          weaknesses: report.weaknesses,
        };
      }
    }

    return {
      evaluation,
      dualScorecard,
      aiPerspective,
      hasDualScorecard: Boolean(dualScorecard?.hasDualEvaluation),
    };
  }

  /**
   * Get Dual Scorecard by Evaluation ID
   */
  async getDualScorecardById(evaluationId, userContext = {}) {
    const evalRow = await mysqlService.queryOne(
      'SELECT booking_id FROM interviewer_evaluations WHERE id = ?',
      [evaluationId]
    );
    if (!evalRow) throw ApiError.notFound('Evaluation not found');
    return this.getDualScorecard(evalRow.booking_id, userContext);
  }

  /**
   * Update Evaluation with Admin Audit Override (Immutability Protection)
   */
  async updateEvaluation(evaluationId, updateData, userContext = {}) {
    const isAdmin =
      userContext?.role?.toUpperCase() === 'ADMIN' ||
      (userContext?.roles && userContext.roles.map((r) => String(r).toUpperCase()).includes('ADMIN'));
    if (!isAdmin) {
      throw ApiError.forbidden('Evaluation is locked and immutable. Only administrators can perform an audit override.');
    }

    const {
      overallScore,
      technicalScore,
      problemSolvingScore,
      communicationScore,
      confidenceScore,
      criteriaScores,
      detailedFeedback,
      recommendation,
      auditOverrideNotes,
    } = updateData;

    if (!auditOverrideNotes) {
      throw ApiError.badRequest('Audit override notes are mandatory for administrative evaluation updates.');
    }

    const evaluation = await mysqlService.queryOne(
      'SELECT * FROM interviewer_evaluations WHERE id = ?',
      [evaluationId]
    );
    if (!evaluation) throw ApiError.notFound('Evaluation not found');

    const newOverall = overallScore !== undefined ? parseFloat(overallScore) : parseFloat(evaluation.overall_score);
    const newTech = technicalScore !== undefined ? parseFloat(technicalScore) : parseFloat(evaluation.technical_score);
    const newProb = problemSolvingScore !== undefined ? parseFloat(problemSolvingScore) : parseFloat(evaluation.problem_solving_score);
    const newComm = communicationScore !== undefined ? parseFloat(communicationScore) : parseFloat(evaluation.communication_score);
    const newConf = confidenceScore !== undefined ? parseFloat(confidenceScore) : parseFloat(evaluation.confidence_score);
    const newFeedback = detailedFeedback || evaluation.detailed_feedback;
    const newRec = recommendation || evaluation.recommendation;

    let newCriteriaJson = evaluation.criteria_scores;
    if (criteriaScores) {
      const normalized = dualEvaluationSynthesisService.validateAndNormalizeHumanCriteria(
        criteriaScores,
        evaluation.rubric_type,
        'technical'
      );
      newCriteriaJson = JSON.stringify(normalized.normalizedCriteria);
    }

    await mysqlService.query(
      `UPDATE interviewer_evaluations
       SET overall_score = ?, technical_score = ?, problem_solving_score = ?,
           communication_score = ?, confidence_score = ?, criteria_scores = ?,
           detailed_feedback = ?, recommendation = ?,
           audit_override_notes = ?, audit_override_by = ?, audit_override_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        newOverall,
        newTech,
        newProb,
        newComm,
        newConf,
        newCriteriaJson,
        newFeedback,
        newRec,
        auditOverrideNotes,
        userContext.id || 'admin',
        evaluationId,
      ]
    );

    // If linked to an AI report, re-synthesize
    if (evaluation.dual_report_id) {
      const updatedEval = await mysqlService.queryOne(
        'SELECT * FROM interviewer_evaluations WHERE id = ?',
        [evaluationId]
      );
      await dualEvaluationSynthesisService.linkAndSynthesize(
        evaluation.booking_id,
        updatedEval,
        null,
        evaluation.candidate_id
      ).catch((err) => logger.warn(`[DualSynthesis] Re-synthesis failed: ${err.message}`));
    }

    return this.getEvaluationByBookingId(evaluation.booking_id, userContext);
  }

  /**
   * Manually trigger dual synthesis for an evaluation and an AI interview
   */
  async synthesizeEvaluation(evaluationId, interviewId, userContext = {}) {
    const evaluation = await mysqlService.queryOne(
      'SELECT * FROM interviewer_evaluations WHERE id = ?',
      [evaluationId]
    );
    if (!evaluation) throw ApiError.notFound('Evaluation not found');

    const result = await dualEvaluationSynthesisService.linkAndSynthesize(
      evaluation.booking_id,
      evaluation,
      interviewId,
      evaluation.candidate_id
    );

    if (!result.synthesized) {
      throw ApiError.badRequest(result.message || result.error || 'Dual synthesis could not be completed.');
    }

    return this.getDualScorecard(evaluation.booking_id, userContext);
  }

  /**
   * Get Candidate's Completed Evaluations
   */
  async getCandidateEvaluations(candidateId) {
    const evaluations = await mysqlService.query(
      `SELECT e.*,
              b.interview_type, b.scheduled_date, b.duration_minutes, b.room_id,
              ip.headline, ip.company_name, ip.designation,
              iu.email AS interviewer_email, iup.first_name AS interviewer_first_name, iup.last_name AS interviewer_last_name, iup.avatar_url AS interviewer_avatar,
              cu.email AS candidate_email, cup.first_name AS candidate_first_name, cup.last_name AS candidate_last_name, cup.avatar_url AS candidate_avatar
       FROM interviewer_evaluations e
       JOIN interviewer_bookings b ON e.booking_id = b.id
       JOIN interviewer_profiles ip ON e.interviewer_id = ip.id
       JOIN users iu ON ip.user_id = iu.id
       LEFT JOIN user_profiles iup ON iu.id = iup.user_id
       JOIN users cu ON e.candidate_id = cu.id
       LEFT JOIN user_profiles cup ON cu.id = cup.user_id
       WHERE e.candidate_id = ?
       ORDER BY e.created_at DESC`,
      [candidateId]
    );

    return evaluations.map((e) => this._formatEvaluation(e));
  }

  /**
   * Candidate: Submit Rating & Review for Completed Interview
   */
  async submitReview(candidateId, reviewData) {
    const {
      bookingId,
      rating,
      technicalDepthRating = 5,
      punctualityRating = 5,
      helpfulnessRating = 5,
      reviewText = '',
    } = reviewData;

    if (!bookingId || !rating) {
      throw ApiError.badRequest('Booking ID and rating (1-5) are required.');
    }

    const ratingNum = parseInt(rating, 10);
    if (isNaN(ratingNum) || ratingNum < 1 || ratingNum > 5) {
      throw ApiError.badRequest('Rating must be an integer between 1 and 5');
    }

    const booking = await mysqlService.queryOne(
      `SELECT b.*, ip.id AS interviewer_profile_id, ip.user_id AS interviewer_user_id
       FROM interviewer_bookings b
       JOIN interviewer_profiles ip ON b.interviewer_id = ip.id
       WHERE b.id = ?`,
      [bookingId]
    );

    if (!booking) throw ApiError.notFound('Booking not found');

    if (booking.candidate_id !== candidateId) {
      throw ApiError.forbidden('Only the candidate who completed this interview can review the interviewer');
    }

    if (booking.status !== 'completed') {
      throw ApiError.badRequest('You can only review an interviewer after the interview session has completed');
    }

    // Check if review already exists
    const existing = await mysqlService.queryOne(
      'SELECT id FROM interviewer_reviews WHERE booking_id = ?',
      [bookingId]
    );
    if (existing) {
      throw ApiError.conflict('You have already submitted a review for this interview session.');
    }

    const reviewId = crypto.randomUUID();

    await mysqlService.query(
      `INSERT INTO interviewer_reviews
       (id, booking_id, candidate_id, interviewer_id, rating, technical_depth_rating,
        punctuality_rating, helpfulness_rating, review_text)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        reviewId,
        bookingId,
        candidateId,
        booking.interviewer_profile_id,
        ratingNum,
        parseInt(technicalDepthRating, 10) || 5,
        parseInt(punctualityRating, 10) || 5,
        parseInt(helpfulnessRating, 10) || 5,
        reviewText || null,
      ]
    );

    // Recalculate Interviewer Rating Aggregates
    const stats = await mysqlService.queryOne(
      `SELECT COUNT(*) as count, AVG(rating) as avg_rating
       FROM interviewer_reviews
       WHERE interviewer_id = ?`,
      [booking.interviewer_profile_id]
    );

    const newRating = stats?.avg_rating ? Math.round(stats.avg_rating * 100) / 100 : 5.0;
    const totalReviews = stats?.count || 1;

    await mysqlService.query(
      'UPDATE interviewer_profiles SET rating = ?, total_reviews = ? WHERE id = ?',
      [newRating, totalReviews, booking.interviewer_profile_id]
    );

    // Notify Interviewer
    await notificationService.createNotification({
      userId: booking.interviewer_user_id,
      type: 'interviewer_review_received',
      title: 'New Candidate Review Received',
      message: `A candidate submitted a ${ratingNum}-star review for your recent interview.`,
      link: '/interviewer/dashboard',
      metadata: { reviewId, bookingId, rating: ratingNum },
    }).catch((err) => logger.warn(`Failed to notify interviewer of review: ${err.message}`));

    return {
      reviewId,
      bookingId,
      rating: ratingNum,
      interviewerRating: newRating,
      totalReviews,
      message: 'Review submitted successfully. Thank you for your feedback!',
    };
  }

  /**
   * Get Reviews for an Interviewer Profile
   */
  async getInterviewerReviews(interviewerId, { page = 1, limit = 10 } = {}) {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 10));
    const offset = (pageNum - 1) * limitNum;

    const countRow = await mysqlService.queryOne(
      'SELECT COUNT(*) as total FROM interviewer_reviews WHERE interviewer_id = ?',
      [interviewerId]
    );
    const total = countRow?.total || 0;

    const rows = await mysqlService.query(
      `SELECT r.*,
              b.interview_type, b.scheduled_date,
              cp.first_name AS candidate_first_name, cp.last_name AS candidate_last_name, cp.avatar_url AS candidate_avatar
       FROM interviewer_reviews r
       JOIN interviewer_bookings b ON r.booking_id = b.id
       JOIN users cu ON r.candidate_id = cu.id
       LEFT JOIN user_profiles cp ON cu.id = cp.user_id
       WHERE r.interviewer_id = ?
       ORDER BY r.created_at DESC
       LIMIT ? OFFSET ?`,
      [interviewerId, limitNum, offset]
    );

    return {
      reviews: rows.map((r) => ({
        id: r.id,
        rating: r.rating,
        technicalDepthRating: r.technical_depth_rating,
        punctualityRating: r.punctuality_rating,
        helpfulnessRating: r.helpfulness_rating,
        reviewText: r.review_text,
        interviewType: r.interview_type,
        interviewDate: r.scheduled_date ? r.scheduled_date.toISOString().split('T')[0] : null,
        candidateName: r.candidate_first_name ? `${r.candidate_first_name} ${r.candidate_last_name ? r.candidate_last_name[0] + '.' : ''}` : 'Candidate',
        candidateAvatar: r.candidate_avatar || null,
        createdAt: r.created_at,
      })),
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    };
  }

  /**
   * Admin: List Interviewers across all verification statuses
   */
  async adminListInterviewers({ status = '', search = '', page = 1, limit = 20 } = {}) {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (pageNum - 1) * limitNum;

    const whereClauses = [];
    const params = [];

    if (status && ['pending', 'verified', 'rejected', 'suspended'].includes(status.toLowerCase())) {
      whereClauses.push('ip.verification_status = ?');
      params.push(status.toLowerCase());
    }

    if (search && search.trim()) {
      whereClauses.push(
        '(u.email LIKE ? OR up.first_name LIKE ? OR up.last_name LIKE ? OR ip.company_name LIKE ? OR ip.designation LIKE ?)'
      );
      const searchParam = `%${search.trim()}%`;
      params.push(searchParam, searchParam, searchParam, searchParam, searchParam);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const countRow = await mysqlService.queryOne(
      `SELECT COUNT(*) as total
       FROM interviewer_profiles ip
       JOIN users u ON ip.user_id = u.id
       LEFT JOIN user_profiles up ON u.id = up.user_id
       ${whereSql}`,
      params
    );
    const total = countRow?.total || 0;

    const rows = await mysqlService.query(
      `SELECT ip.*, u.email, up.first_name, up.last_name, up.avatar_url
       FROM interviewer_profiles ip
       JOIN users u ON ip.user_id = u.id
       LEFT JOIN user_profiles up ON u.id = up.user_id
       ${whereSql}
       ORDER BY FIELD(ip.verification_status, 'pending', 'rejected', 'verified', 'suspended'), ip.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limitNum, offset]
    );

    const interviewers = [];
    for (const r of rows) {
      const skills = await mysqlService.query(
        'SELECT skill_name, category, proficiency FROM interviewer_skills WHERE interviewer_id = ? LIMIT 5',
        [r.id]
      );
      interviewers.push(this._formatProfile(r, skills, [], false));
    }

    return {
      interviewers,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    };
  }

  /**
   * Admin: Verify, Reject, Suspend, or Reinstate an Interviewer Profile
   */
  async adminVerifyInterviewer(adminId, interviewerId, { action, notes = '', rejectionReason = '' }) {
    if (!['approved', 'rejected', 'suspended', 'reinstated'].includes(action)) {
      throw ApiError.badRequest("Action must be 'approved', 'rejected', 'suspended', or 'reinstated'");
    }

    const profile = await mysqlService.queryOne(
      `SELECT ip.*, u.email, up.first_name, up.last_name
       FROM interviewer_profiles ip
       JOIN users u ON ip.user_id = u.id
       LEFT JOIN user_profiles up ON u.id = up.user_id
       WHERE ip.id = ?`,
      [interviewerId]
    );

    if (!profile) {
      throw ApiError.notFound('Interviewer profile not found');
    }

    // Self-approval violation check
    if (profile.user_id === adminId) {
      throw ApiError.forbidden('Self-approval violation: Administrators cannot verify or approve their own interviewer profile');
    }

    const currentStatus = profile.verification_status;

    // State machine check
    if (currentStatus === 'applicant') {
      throw ApiError.badRequest('Incomplete draft application cannot be verified or decided. The applicant must formally submit the profile first.');
    }

    if (action === 'approved') {
      if (currentStatus !== 'pending') {
        throw ApiError.badRequest(`Cannot approve profile from current state "${currentStatus}". Only pending profiles can be approved.`);
      }
    } else if (action === 'rejected') {
      if (currentStatus !== 'pending') {
        throw ApiError.badRequest(`Cannot reject profile from current state "${currentStatus}". Only pending profiles can be rejected.`);
      }
      const reason = (rejectionReason || notes || '').trim();
      if (!reason) {
        throw ApiError.badRequest('Rejection reason is mandatory when rejecting an interviewer application.');
      }
    } else if (action === 'suspended') {
      if (currentStatus !== 'verified') {
        throw ApiError.badRequest(`Cannot suspend profile from current state "${currentStatus}". Only verified interviewers can be suspended.`);
      }
      const reason = (notes || rejectionReason || '').trim();
      if (!reason) {
        throw ApiError.badRequest('Suspension reason is mandatory when suspending an interviewer.');
      }
    } else if (action === 'reinstated') {
      if (currentStatus !== 'suspended') {
        throw ApiError.badRequest(`Cannot reinstate profile from current state "${currentStatus}". Only suspended interviewers can be reinstated.`);
      }
    }

    let newStatus = 'verified';
    if (action === 'approved' || action === 'reinstated') {
      newStatus = 'verified';
    } else if (action === 'rejected') {
      newStatus = 'rejected';
    } else if (action === 'suspended') {
      newStatus = 'suspended';
    }

    const effectiveReason = (rejectionReason || notes || '').trim();

    await mysqlService.query(
      `UPDATE interviewer_profiles
       SET verification_status = ?,
           verified_at = IF(? = 'verified', CURRENT_TIMESTAMP, verified_at),
           verified_by = IF(? = 'verified', ?, verified_by),
           rejection_reason = IF(? = 'rejected', ?, IF(? = 'verified', NULL, rejection_reason)),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [newStatus, newStatus, newStatus, adminId, newStatus, effectiveReason || null, newStatus, interviewerId]
    );

    // Audit Log in interviewer_verification_logs
    await mysqlService.query(
      `INSERT INTO interviewer_verification_logs
       (interviewer_id, admin_id, action, notes, previous_status, new_status)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [interviewerId, adminId, action, effectiveReason || null, currentStatus, newStatus]
    );

    // Notify the Interviewer
    let notifyTitle = 'Interviewer Verification Approved!';
    let notifyMsg = 'Congratulations! Your expert interviewer profile has been verified. You can now receive interview bookings.';
    if (newStatus === 'rejected') {
      notifyTitle = 'Interviewer Application Update';
      notifyMsg = `Your interviewer application was not approved: "${effectiveReason}". You can update your profile and re-apply.`;
    } else if (newStatus === 'suspended') {
      notifyTitle = 'Interviewer Profile Suspended';
      notifyMsg = `Your expert interviewer profile has been suspended: "${effectiveReason}".`;
    } else if (action === 'reinstated') {
      notifyTitle = 'Interviewer Profile Reinstated';
      notifyMsg = 'Your expert interviewer profile has been reinstated. You can now configure availability and receive bookings.';
    }

    await notificationService.createNotification({
      userId: profile.user_id,
      type: `interviewer_${action}`,
      title: notifyTitle,
      message: notifyMsg,
      link: '/interviewer/dashboard',
      metadata: { interviewerId, action, newStatus },
    }).catch((err) => logger.warn(`Failed to notify interviewer of verification decision: ${err.message}`));

    logger.info(`Interviewer ${interviewerId} ${action} by admin ${adminId} (status: ${currentStatus} -> ${newStatus})`);
    return this.getProfileById(interviewerId, { id: adminId, role: 'ADMIN' });
  }

  /**
   * Interviewer Dashboard Metrics & Overview
   */
  async getInterviewerDashboard(userId) {
    const profile = await this.getProfileByUserId(userId);
    if (!profile) {
      return {
        isRegistered: false,
        profile: null,
        stats: {
          totalRequests: 0,
          pendingRequests: 0,
          upcomingInterviews: 0,
          completedInterviews: 0,
          rating: 5.0,
          totalReviews: 0,
        },
        upcomingAgenda: [],
        recentFeedback: [],
      };
    }

    // Counts
    const counts = await mysqlService.queryOne(
      `SELECT
         COUNT(*) as total_requests,
         SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_requests,
         SUM(CASE WHEN status = 'accepted' AND scheduled_at >= NOW() THEN 1 ELSE 0 END) as upcoming_interviews,
         SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_interviews
       FROM interviewer_bookings
       WHERE interviewer_id = ?`,
      [profile.id]
    );

    // Upcoming Agenda
    const upcoming = await mysqlService.query(
      `SELECT b.*,
              cu.email AS candidate_email, cp.first_name AS candidate_first_name, cp.last_name AS candidate_last_name, cp.avatar_url AS candidate_avatar
       FROM interviewer_bookings b
       JOIN users cu ON b.candidate_id = cu.id
       LEFT JOIN user_profiles cp ON cu.id = cp.user_id
       WHERE b.interviewer_id = ?
         AND b.status IN ('pending', 'accepted', 'reschedule_requested')
       ORDER BY b.scheduled_date ASC, b.start_time ASC
       LIMIT 6`,
      [profile.id]
    );

    // Recent Candidate Feedback
    const feedback = await mysqlService.query(
      `SELECT r.*,
              b.interview_type, b.scheduled_date,
              cp.first_name AS candidate_first_name, cp.last_name AS candidate_last_name, cp.avatar_url AS candidate_avatar
       FROM interviewer_reviews r
       JOIN interviewer_bookings b ON r.booking_id = b.id
       JOIN users cu ON r.candidate_id = cu.id
       LEFT JOIN user_profiles cp ON cu.id = cp.user_id
       WHERE r.interviewer_id = ?
       ORDER BY r.created_at DESC
       LIMIT 5`,
      [profile.id]
    );

    return {
      isRegistered: true,
      profile,
      stats: {
        totalRequests: counts?.total_requests || 0,
        pendingRequests: counts?.pending_requests || 0,
        upcomingInterviews: counts?.upcoming_interviews || 0,
        completedInterviews: counts?.completed_interviews || 0,
        rating: profile.rating,
        totalReviews: profile.totalReviews,
        availabilityStatus: profile.availabilityStatus,
        verificationStatus: profile.verificationStatus,
      },
      upcomingAgenda: upcoming.map((r) => this._formatBooking(r)),
      recentFeedback: feedback.map((r) => ({
        id: r.id,
        rating: r.rating,
        reviewText: r.review_text,
        interviewType: r.interview_type,
        candidateName: r.candidate_first_name ? `${r.candidate_first_name} ${r.candidate_last_name ? r.candidate_last_name[0] + '.' : ''}` : 'Candidate',
        candidateAvatar: r.candidate_avatar || null,
        createdAt: r.created_at,
      })),
    };
  }

  // ─── Private Formatters ────────────────────────────────────────────────

  _formatProfile(p, skills = [], experience = [], maskPrivate = false) {
    const fullName = `${p.first_name || ''} ${p.last_name || ''}`.trim() || p.email?.split('@')[0] || 'Expert Interviewer';
    const avatar = p.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(fullName)}&background=1E3A5F&color=fff&bold=true`;

    let areasOfExpertise = [];
    try {
      areasOfExpertise = typeof p.areas_of_expertise === 'string' ? JSON.parse(p.areas_of_expertise) : (p.areas_of_expertise || []);
    } catch {
      areasOfExpertise = [];
    }

    let interviewCategories = [];
    try {
      interviewCategories = typeof p.interview_categories === 'string' ? JSON.parse(p.interview_categories) : (p.interview_categories || []);
    } catch {
      interviewCategories = [];
    }

    let preferredLanguages = ['English'];
    try {
      preferredLanguages = typeof p.preferred_languages === 'string' ? JSON.parse(p.preferred_languages) : (p.preferred_languages || ['English']);
    } catch {
      preferredLanguages = ['English'];
    }

    let modalities = [];
    try {
      modalities = typeof p.modalities === 'string' ? JSON.parse(p.modalities) : (p.modalities || []);
    } catch {
      modalities = [];
    }

    let jobFamilies = [];
    try {
      jobFamilies = typeof p.job_families === 'string' ? JSON.parse(p.job_families) : (p.job_families || []);
    } catch {
      jobFamilies = [];
    }

    let educationCertifications = [];
    try {
      educationCertifications = typeof p.education_certifications === 'string' ? JSON.parse(p.education_certifications) : (p.education_certifications || []);
    } catch {
      educationCertifications = [];
    }

    let verificationDocuments = [];
    try {
      verificationDocuments = typeof p.verification_documents === 'string' ? JSON.parse(p.verification_documents) : (p.verification_documents || []);
    } catch {
      verificationDocuments = [];
    }

    return {
      id: p.id,
      userId: maskPrivate ? undefined : p.user_id,
      fullName,
      email: maskPrivate ? undefined : p.email,
      avatarUrl: avatar,
      headline: p.headline,
      companyName: p.company_name || 'Independent Tech Leader',
      designation: p.designation,
      experienceYears: p.experience_years,
      careerTrack: p.career_track || 'TECHNICAL',
      jobFamilies,
      modalities,
      educationCertifications,
      verificationDocuments: maskPrivate ? undefined : verificationDocuments,
      minNoticeHours: p.min_notice_hours || 24,
      maxHorizonDays: p.max_horizon_days || 14,
      bio: p.bio,
      areasOfExpertise,
      interviewCategories,
      preferredLanguages,
      linkedinUrl: p.linkedin_url || null,
      githubUrl: p.github_url || null,
      portfolioUrl: p.portfolio_url || null,
      availabilityStatus: p.availability_status,
      verificationStatus: p.verification_status,
      capabilityState: mapDbStatusToCapability(p.verification_status),
      rejectionReason: maskPrivate ? undefined : p.rejection_reason,
      rating: parseFloat(p.rating) || 5.0,
      totalReviews: p.total_reviews || 0,
      totalInterviews: p.total_interviews || 0,
      verifiedAt: p.verified_at,
      createdAt: p.created_at,
      skills: skills.map((s) => ({
        id: s.id,
        skillName: s.skill_name,
        category: s.category,
        proficiency: s.proficiency,
        yearsOfExperience: s.years_of_experience,
      })),
      experience: experience.map((e) => ({
        id: e.id,
        title: e.title,
        company: e.company,
        location: e.location,
        startDate: e.start_date ? (typeof e.start_date === 'string' ? e.start_date.split('T')[0] : e.start_date.toISOString().split('T')[0]) : null,
        endDate: e.end_date ? (typeof e.end_date === 'string' ? e.end_date.split('T')[0] : e.end_date.toISOString().split('T')[0]) : null,
        isCurrent: Boolean(e.is_current),
        description: e.description,
      })),
    };
  }

  _formatBooking(b) {
    let skillsTopic = [];
    try {
      skillsTopic = typeof b.skills_topic === 'string' ? JSON.parse(b.skills_topic) : (b.skills_topic || []);
    } catch {
      skillsTopic = [];
    }

    const candidateName = b.candidate_first_name
      ? `${b.candidate_first_name} ${b.candidate_last_name || ''}`.trim()
      : (b.candidate_email?.split('@')[0] || 'Candidate');

    const interviewerName = b.interviewer_first_name
      ? `${b.interviewer_first_name} ${b.interviewer_last_name || ''}`.trim()
      : (b.interviewer_email?.split('@')[0] || 'Expert Interviewer');

    return {
      id: b.id,
      roomId: b.room_id,
      interviewType: b.interview_type,
      skillsTopic,
      scheduledDate: b.scheduled_date ? (b.scheduled_date instanceof Date ? b.scheduled_date.toISOString().split('T')[0] : String(b.scheduled_date).split('T')[0]) : null,
      startTime: b.start_time ? String(b.start_time).substring(0, 5) : '',
      endTime: b.end_time ? String(b.end_time).substring(0, 5) : '',
      durationMinutes: b.duration_minutes,
      scheduledAt: b.scheduled_at,
      preparationNotes: b.preparation_notes,
      status: b.status,
      rejectionReason: b.rejection_reason,
      reschedule: b.reschedule_proposed_date ? {
        proposedDate: b.reschedule_proposed_date instanceof Date ? b.reschedule_proposed_date.toISOString().split('T')[0] : String(b.reschedule_proposed_date).split('T')[0],
        proposedStartTime: b.reschedule_proposed_start_time ? String(b.reschedule_proposed_start_time).substring(0, 5) : '',
        proposedEndTime: b.reschedule_proposed_end_time ? String(b.reschedule_proposed_end_time).substring(0, 5) : '',
        notes: b.reschedule_notes,
        requestedBy: b.reschedule_requested_by || null,
      } : null,
      cancellationReason: b.cancellation_reason,
      cancelledBy: b.cancelled_by || null,
      noShowParty: b.no_show_party || null,
      noShowReason: b.no_show_reason || null,
      candidate: {
        id: b.candidate_id,
        name: candidateName,
        email: b.candidate_email,
        avatarUrl: b.candidate_avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(candidateName)}&background=2563EB&color=fff&bold=true`,
      },
      interviewer: {
        id: b.interviewer_id,
        name: interviewerName,
        email: b.interviewer_email,
        headline: b.headline,
        company: b.company_name,
        designation: b.designation,
        rating: parseFloat(b.interviewer_rating) || 5.0,
        avatarUrl: b.interviewer_avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(interviewerName)}&background=1E3A5F&color=fff&bold=true`,
      },
      evaluationId: b.evaluation_id || null,
      evaluationScore: b.overall_score ? parseFloat(b.overall_score) : null,
      reviewId: b.review_id || null,
      reviewRating: b.candidate_review_rating || null,
      startedAt: b.started_at,
      completedAt: b.completed_at,
      createdAt: b.created_at,
    };
  }

  _formatEvaluation(e) {
    let strengths = [];
    let growthAreas = [];
    let recommendedTopics = [];
    let criteriaScores = null;
    try {
      strengths = typeof e.strengths === 'string' ? JSON.parse(e.strengths) : (e.strengths || []);
      growthAreas = typeof e.growth_areas === 'string' ? JSON.parse(e.growth_areas) : (e.growth_areas || []);
      recommendedTopics = typeof e.recommended_topics === 'string' ? JSON.parse(e.recommended_topics) : (e.recommended_topics || []);
      criteriaScores = typeof e.criteria_scores === 'string' ? JSON.parse(e.criteria_scores) : (e.criteria_scores || null);
    } catch {
      strengths = [];
      growthAreas = [];
      recommendedTopics = [];
      criteriaScores = null;
    }

    const interviewerName = `${e.interviewer_first_name || ''} ${e.interviewer_last_name || ''}`.trim() || 'Expert Interviewer';
    const candidateName = `${e.candidate_first_name || ''} ${e.candidate_last_name || ''}`.trim() || 'Candidate';

    return {
      id: e.id,
      bookingId: e.booking_id,
      roomId: e.room_id,
      interviewType: e.interview_type,
      scheduledDate: e.scheduled_date ? e.scheduled_date.toISOString().split('T')[0] : null,
      durationMinutes: e.duration_minutes,
      overallScore: parseFloat(e.overall_score),
      technicalScore: parseFloat(e.technical_score),
      problemSolvingScore: parseFloat(e.problem_solving_score),
      communicationScore: parseFloat(e.communication_score),
      confidenceScore: parseFloat(e.confidence_score),
      criteriaScores,
      rubricType: e.rubric_type || null,
      strengths,
      growthAreas,
      detailedFeedback: e.detailed_feedback,
      recommendedTopics,
      recommendation: e.recommendation,
      isLocked: Boolean(e.is_locked),
      dualReportId: e.dual_report_id || null,
      auditOverride: e.audit_override_by ? {
        notes: e.audit_override_notes,
        by: e.audit_override_by,
        at: e.audit_override_at,
      } : null,
      createdAt: e.created_at,
      interviewer: {
        id: e.interviewer_id,
        name: interviewerName,
        company: e.company_name,
        designation: e.designation,
        avatarUrl: e.interviewer_avatar || null,
      },
      candidate: {
        id: e.candidate_id,
        name: candidateName,
        avatarUrl: e.candidate_avatar || null,
      },
    };
  }
}

module.exports = new ExpertInterviewerService();
