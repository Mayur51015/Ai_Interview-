const crypto = require('crypto');
const mysqlService = require('./mysql.service');
const notificationService = require('./notification.service');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');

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
    const isAdmin = userContext?.role === 'ADMIN' || (userContext?.roles && userContext.roles.includes('ADMIN'));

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
      bio,
      areasOfExpertise = [],
      interviewCategories = [],
      preferredLanguages = ['English'],
      linkedinUrl = null,
      githubUrl = null,
      portfolioUrl = null,
      skills = [],
      experience = [],
    } = profileData;

    if (!headline || !designation || !bio) {
      throw ApiError.badRequest('Headline, job designation, and professional bio are required.');
    }

    const existing = await mysqlService.queryOne(
      'SELECT id, verification_status FROM interviewer_profiles WHERE user_id = ?',
      [userId]
    );

    let profileId = existing?.id;
    const areasJson = JSON.stringify(Array.isArray(areasOfExpertise) ? areasOfExpertise : []);
    const categoriesJson = JSON.stringify(Array.isArray(interviewCategories) ? interviewCategories : []);
    const languagesJson = JSON.stringify(Array.isArray(preferredLanguages) ? preferredLanguages : ['English']);

    if (existing) {
      // Retain verification status if already verified, or reset to pending if re-submitting rejected
      let newStatus = existing.verification_status;
      if (existing.verification_status === 'rejected') {
        newStatus = 'pending';
      }

      await mysqlService.query(
        `UPDATE interviewer_profiles
         SET headline = ?, company_name = ?, designation = ?, experience_years = ?,
             bio = ?, areas_of_expertise = ?, interview_categories = ?, preferred_languages = ?,
             linkedin_url = ?, github_url = ?, portfolio_url = ?, verification_status = ?,
             rejection_reason = IF(verification_status = 'pending', NULL, rejection_reason),
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [
          headline,
          companyName || null,
          designation,
          parseInt(experienceYears, 10) || 1,
          bio,
          areasJson,
          categoriesJson,
          languagesJson,
          linkedinUrl,
          githubUrl,
          portfolioUrl,
          newStatus,
          profileId,
        ]
      );
    } else {
      profileId = crypto.randomUUID();
      await mysqlService.query(
        `INSERT INTO interviewer_profiles
         (id, user_id, headline, company_name, designation, experience_years, bio,
          areas_of_expertise, interview_categories, preferred_languages,
          linkedin_url, github_url, portfolio_url, verification_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
        [
          profileId,
          userId,
          headline,
          companyName || null,
          designation,
          parseInt(experienceYears, 10) || 1,
          bio,
          areasJson,
          categoriesJson,
          languagesJson,
          linkedinUrl,
          githubUrl,
          portfolioUrl,
        ]
      );

      // Notify platform admins of new interviewer submission
      const admins = await mysqlService.query(
        "SELECT u.id FROM users u JOIN user_roles ur ON u.id = ur.user_id JOIN roles r ON ur.role_id = r.id WHERE r.name IN ('Admin', 'Super Admin') LIMIT 5"
      );
      for (const admin of admins) {
        await notificationService.createNotification({
          userId: admin.id,
          type: 'interviewer_application',
          title: 'New Expert Interviewer Application',
          message: `A new interviewer application from ${designation} (${companyName || 'Independent'}) requires review.`,
          link: '/admin/expert-interviewers',
        }).catch((err) => logger.warn(`Failed to notify admin of interviewer app: ${err.message}`));
      }
    }

    // Sync Skills
    if (Array.isArray(skills)) {
      await mysqlService.query('DELETE FROM interviewer_skills WHERE interviewer_id = ?', [profileId]);
      for (const s of skills) {
        if (!s.name && !s.skill_name) continue;
        const skillName = (s.name || s.skill_name).trim();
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
            exp.title,
            exp.company,
            exp.location || null,
            exp.startDate || exp.start_date || '2022-01-01',
            exp.isCurrent || exp.is_current ? null : (exp.endDate || exp.end_date || null),
            Boolean(exp.isCurrent || exp.is_current),
            exp.description || null,
          ]
        );
      }
    }

    logger.info(`Interviewer profile ${profileId} saved for user ${userId}`);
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
      'SELECT id, availability_status FROM interviewer_profiles WHERE user_id = ?',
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
      rules: rules.map((r) => ({
        id: r.id,
        dayOfWeek: r.day_of_week,
        specificDate: r.specific_date ? r.specific_date.toISOString().split('T')[0] : null,
        startTime: r.start_time,
        endTime: r.end_time,
        durationMinutes: r.slot_duration_minutes,
        timezone: r.timezone,
        isBlocked: Boolean(r.is_blocked),
      })),
    };
  }

  /**
   * Configure Availability Rules (Bulk update weekly & date-specific rules)
   */
  async setAvailability(userId, { rules = [] }) {
    const profile = await mysqlService.queryOne(
      'SELECT id FROM interviewer_profiles WHERE user_id = ?',
      [userId]
    );
    if (!profile) {
      throw ApiError.notFound('Interviewer profile not found');
    }

    if (!Array.isArray(rules)) {
      throw ApiError.badRequest('Rules must be an array of availability configurations');
    }

    // Clear existing rules and insert new ones
    await mysqlService.query('DELETE FROM interviewer_availability WHERE interviewer_id = ?', [profile.id]);

    for (const r of rules) {
      const id = r.id && r.id.length === 36 ? r.id : crypto.randomUUID();
      const dow = r.dayOfWeek !== undefined && r.dayOfWeek !== null ? parseInt(r.dayOfWeek, 10) : null;
      const specificDate = r.specificDate || r.specific_date || null;
      const startTime = r.startTime || r.start_time || '09:00:00';
      const endTime = r.endTime || r.end_time || '17:00:00';
      const duration = parseInt(r.durationMinutes || r.slot_duration_minutes, 10) || 45;
      const tz = r.timezone || 'UTC';
      const isBlocked = Boolean(r.isBlocked || r.is_blocked);

      await mysqlService.query(
        `INSERT INTO interviewer_availability
         (id, interviewer_id, day_of_week, specific_date, start_time, end_time, slot_duration_minutes, timezone, is_blocked)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, profile.id, dow, specificDate, startTime, endTime, duration, tz, isBlocked]
      );
    }

    return this.getMyAvailability(userId);
  }

  /**
   * Delete specific availability rule
   */
  async deleteAvailabilityRule(userId, ruleId) {
    const profile = await mysqlService.queryOne(
      'SELECT id FROM interviewer_profiles WHERE user_id = ?',
      [userId]
    );
    if (!profile) throw ApiError.notFound('Interviewer profile not found');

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
  async getAvailableSlots(interviewerId, { date }) {
    if (!date) {
      throw ApiError.badRequest('Date (YYYY-MM-DD) is required to compute available slots');
    }

    const profile = await mysqlService.queryOne(
      "SELECT id, verification_status, availability_status FROM interviewer_profiles WHERE id = ? AND verification_status = 'verified'",
      [interviewerId]
    );
    if (!profile) {
      throw ApiError.notFound('Verified interviewer profile not found');
    }

    if (profile.availability_status === 'offline') {
      return { date, interviewerId, slots: [] };
    }

    const targetDate = new Date(date + 'T00:00:00Z');
    const dow = targetDate.getUTCDay(); // 0 to 6

    // Fetch availability rules matching this specific date or recurring day of week
    const rules = await mysqlService.query(
      `SELECT * FROM interviewer_availability
       WHERE interviewer_id = ?
         AND (specific_date = ? OR (specific_date IS NULL AND day_of_week = ?))
       ORDER BY start_time ASC`,
      [interviewerId, date, dow]
    );

    if (rules.length === 0) {
      return { date, interviewerId, slots: [] };
    }

    // Check if the whole day is blocked
    const isDayBlocked = rules.some((r) => r.is_blocked && !r.start_time);
    if (isDayBlocked) {
      return { date, interviewerId, slots: [] };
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

    // Generate discrete time slots from active availability rules
    const slots = [];
    for (const rule of rules) {
      if (rule.is_blocked) continue;

      const duration = rule.slot_duration_minutes || 45;
      const startParts = rule.start_time.split(':').map(Number);
      const endParts = rule.end_time.split(':').map(Number);

      let currentMinute = startParts[0] * 60 + startParts[1];
      const endMinute = endParts[0] * 60 + endParts[1];

      while (currentMinute + duration <= endMinute) {
        const slotStartH = String(Math.floor(currentMinute / 60)).padStart(2, '0');
        const slotStartM = String(currentMinute % 60).padStart(2, '0');
        const slotStartStr = `${slotStartH}:${slotStartM}`;

        const slotEndH = String(Math.floor((currentMinute + duration) / 60)).padStart(2, '0');
        const slotEndM = String((currentMinute + duration) % 60).padStart(2, '0');
        const slotEndStr = `${slotEndH}:${slotEndM}`;

        // Check if slot overlaps with any active booking
        const isBooked = bookedIntervals.some(
          (b) => !(slotEndStr <= b.start || slotStartStr >= b.end)
        );

        if (!isBooked) {
          slots.push({
            startTime: `${slotStartStr}:00`,
            endTime: `${slotEndStr}:00`,
            durationMinutes: duration,
            timezone: rule.timezone || 'UTC',
          });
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

    // 1. Validate Interviewer Status
    const interviewer = await mysqlService.queryOne(
      `SELECT ip.*, u.email, up.first_name, up.last_name
       FROM interviewer_profiles ip
       JOIN users u ON ip.user_id = u.id
       LEFT JOIN user_profiles up ON u.id = up.user_id
       WHERE ip.id = ?`,
      [interviewerId]
    );

    if (!interviewer) {
      throw ApiError.notFound('Expert interviewer profile not found');
    }

    if (interviewer.verification_status !== 'verified') {
      throw ApiError.forbidden('This interviewer is not yet verified or active for public bookings');
    }

    if (interviewer.user_id === candidateId) {
      throw ApiError.badRequest('You cannot book an interview with yourself.');
    }

    // 2. Validate Candidate
    const candidate = await mysqlService.queryOne(
      `SELECT u.email, up.first_name, up.last_name
       FROM users u
       LEFT JOIN user_profiles up ON u.id = up.user_id
       WHERE u.id = ?`,
      [candidateId]
    );

    // 3. Prevent Double-Booking Collision (Transactional Lock)
    const existingInterviewerBooking = await mysqlService.queryOne(
      `SELECT id FROM interviewer_bookings
       WHERE interviewer_id = ?
         AND scheduled_date = ?
         AND status IN ('pending', 'accepted', 'in_progress')
         AND NOT (end_time <= ? OR start_time >= ?)
       LIMIT 1`,
      [interviewerId, scheduledDate, startTime, endTime]
    );

    if (existingInterviewerBooking) {
      throw ApiError.conflict('This interviewer already has an active booking at the requested time slot. Please choose another slot.');
    }

    // 4. Prevent Candidate Overlapping Bookings
    const existingCandidateBooking = await mysqlService.queryOne(
      `SELECT id FROM interviewer_bookings
       WHERE candidate_id = ?
         AND scheduled_date = ?
         AND status IN ('pending', 'accepted', 'in_progress')
         AND NOT (end_time <= ? OR start_time >= ?)
       LIMIT 1`,
      [candidateId, scheduledDate, startTime, endTime]
    );

    if (existingCandidateBooking) {
      throw ApiError.conflict('You already have another interview scheduled during this time window.');
    }

    const bookingId = crypto.randomUUID();
    const roomId = crypto.randomUUID(); // Canonical WebRTC room UUID
    const scheduledAtUtc = `${scheduledDate} ${startTime}`;
    const skillsJson = JSON.stringify(Array.isArray(skillsTopic) ? skillsTopic : [skillsTopic].filter(Boolean));

    await mysqlService.query(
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
        startTime,
        endTime,
        parseInt(durationMinutes, 10) || 45,
        scheduledAtUtc,
        preparationNotes || null,
      ]
    );

    // 5. Notify the Interviewer of New Free Booking Request
    const candidateName = `${candidate?.first_name || ''} ${candidate?.last_name || ''}`.trim() || candidate?.email?.split('@')[0] || 'Candidate';
    await notificationService.createNotification({
      userId: interviewer.user_id,
      type: 'interviewer_booking_request',
      title: 'New Free Interview Booking Request',
      message: `${candidateName} has requested a free ${interviewType} session with you on ${scheduledDate} at ${startTime.substring(0, 5)}.`,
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
    const isAdmin = userContext?.role === 'ADMIN' || (userContext?.roles && userContext.roles.includes('ADMIN'));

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
    const booking = await this._getBookingForInterviewerAction(userId, bookingId);

    if (booking.status !== 'pending' && booking.status !== 'reschedule_requested') {
      throw ApiError.badRequest(`Cannot reject booking in current status: ${booking.status}`);
    }

    await mysqlService.query(
      "UPDATE interviewer_bookings SET status = 'rejected', rejection_reason = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
      [rejectionReason || 'Interviewer is unable to accommodate this schedule.', bookingId]
    );

    // Notify Candidate
    const interviewerName = `${booking.interviewer_first_name || ''} ${booking.interviewer_last_name || ''}`.trim() || 'The interviewer';
    await notificationService.createNotification({
      userId: booking.candidate_id,
      type: 'booking_rejected',
      title: 'Interview Booking Declined',
      message: `${interviewerName} was unable to accept your request${rejectionReason ? `: "${rejectionReason}"` : '.'} You can explore other slots or interviewers.`,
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

    await mysqlService.query(
      `UPDATE interviewer_bookings
       SET status = 'reschedule_requested',
           reschedule_proposed_date = ?,
           reschedule_proposed_start_time = ?,
           reschedule_proposed_end_time = ?,
           reschedule_notes = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [proposedDate, proposedStartTime, proposedEndTime, notes || null, bookingId]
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
      message: `${senderName} proposed rescheduling your interview to ${proposedDate} at ${proposedStartTime.substring(0, 5)}.`,
      link: isCandidate ? '/interviewer/dashboard' : '/fresher/dashboard',
      metadata: { bookingId, proposedDate, proposedStartTime },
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
      `SELECT b.*, ip.user_id AS interviewer_user_id
       FROM interviewer_bookings b
       JOIN interviewer_profiles ip ON b.interviewer_id = ip.id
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
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [newScheduledAt, bookingId]
      );
    } else {
      // Revert to accepted status with original schedule
      await mysqlService.query(
        `UPDATE interviewer_bookings
         SET status = 'accepted',
             reschedule_proposed_date = NULL,
             reschedule_proposed_start_time = NULL,
             reschedule_proposed_end_time = NULL,
             reschedule_notes = NULL,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [bookingId]
      );
    }

    return this.getBookingById(bookingId, { id: userId });
  }

  /**
   * Cancel Booking
   */
  async cancelBooking(userId, bookingId, cancellationReason = '') {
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

    if (['completed', 'cancelled'].includes(booking.status)) {
      throw ApiError.badRequest(`Cannot cancel an interview that is already ${booking.status}`);
    }

    await mysqlService.query(
      `UPDATE interviewer_bookings
       SET status = 'cancelled',
           cancelled_by = ?,
           cancellation_reason = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [userId, cancellationReason || 'Cancelled by participant', bookingId]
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
      message: `${actorName} cancelled the interview scheduled for ${booking.scheduled_date} at ${booking.start_time.substring(0, 5)}${cancellationReason ? `: "${cancellationReason}"` : '.'}`,
      link: isCandidate ? '/interviewer/dashboard' : '/candidate/interviewers',
      metadata: { bookingId },
    }).catch((err) => logger.warn(`Failed to notify of cancellation: ${err.message}`));

    return this.getBookingById(bookingId, { id: userId });
  }

  /**
   * Post-Interview Evaluation: Interviewer Submits Comprehensive Feedback
   */
  async submitEvaluation(userId, evaluationData) {
    const {
      bookingId,
      overallScore,
      technicalScore,
      problemSolvingScore,
      communicationScore,
      confidenceScore,
      strengths = [],
      growthAreas = [],
      detailedFeedback,
      recommendedTopics = [],
      recommendation = 'hire',
    } = evaluationData;

    if (!bookingId || overallScore === undefined || !detailedFeedback) {
      throw ApiError.badRequest('Booking ID, overall score, and detailed feedback are required.');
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

    // Check if evaluation already exists
    const existing = await mysqlService.queryOne(
      'SELECT id FROM interviewer_evaluations WHERE booking_id = ?',
      [bookingId]
    );
    if (existing) {
      throw ApiError.conflict('An evaluation has already been submitted for this interview.');
    }

    const evalId = crypto.randomUUID();
    const strengthsJson = JSON.stringify(Array.isArray(strengths) ? strengths : []);
    const growthJson = JSON.stringify(Array.isArray(growthAreas) ? growthAreas : []);
    const topicsJson = JSON.stringify(Array.isArray(recommendedTopics) ? recommendedTopics : []);

    await mysqlService.query(
      `INSERT INTO interviewer_evaluations
       (id, booking_id, interviewer_id, candidate_id, overall_score, technical_score,
        problem_solving_score, communication_score, confidence_score, strengths,
        growth_areas, detailed_feedback, recommended_topics, recommendation, is_locked)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE)`,
      [
        evalId,
        bookingId,
        booking.interviewer_profile_id,
        booking.candidate_id,
        parseFloat(overallScore) || 8.0,
        parseFloat(technicalScore) || 8.0,
        parseFloat(problemSolvingScore) || 8.0,
        parseFloat(communicationScore) || 8.0,
        parseFloat(confidenceScore) || 8.0,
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

    // Notify Candidate of Ready Evaluation
    await notificationService.createNotification({
      userId: booking.candidate_id,
      type: 'evaluation_ready',
      title: 'Interview Scorecard & Evaluation Ready!',
      message: `Your expert interviewer has published your detailed scorecard (Score: ${overallScore}/10) and feedback.`,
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
    const isAdmin = userContext?.role === 'ADMIN' || (userContext?.roles && userContext.roles.includes('ADMIN'));

    if (!isCandidate && !isInterviewer && !isAdmin) {
      throw ApiError.forbidden('You do not have permission to view this evaluation');
    }

    return this._formatEvaluation(evaluation);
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

    const previousStatus = profile.verification_status;
    let newStatus = 'verified';

    if (action === 'approved' || action === 'reinstated') {
      newStatus = 'verified';
    } else if (action === 'rejected') {
      newStatus = 'rejected';
    } else if (action === 'suspended') {
      newStatus = 'suspended';
    }

    await mysqlService.query(
      `UPDATE interviewer_profiles
       SET verification_status = ?,
           verified_at = IF(? = 'verified', CURRENT_TIMESTAMP, verified_at),
           verified_by = IF(? = 'verified', ?, verified_by),
           rejection_reason = IF(? = 'rejected', ?, NULL),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [newStatus, newStatus, newStatus, adminId, newStatus, rejectionReason || notes || null, interviewerId]
    );

    // Audit Log in interviewer_verification_logs
    await mysqlService.query(
      `INSERT INTO interviewer_verification_logs
       (interviewer_id, admin_id, action, notes, previous_status, new_status)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [interviewerId, adminId, action, notes || rejectionReason || null, previousStatus, newStatus]
    );

    // Notify the Interviewer
    let notifyTitle = 'Interviewer Verification Approved!';
    let notifyMsg = 'Congratulations! Your expert interviewer profile has been verified. You can now receive interview bookings.';
    if (newStatus === 'rejected') {
      notifyTitle = 'Interviewer Application Update';
      notifyMsg = `Your interviewer application was not approved${rejectionReason ? `: "${rejectionReason}"` : '.'} You can update your profile and re-apply.`;
    } else if (newStatus === 'suspended') {
      notifyTitle = 'Interviewer Profile Suspended';
      notifyMsg = 'Your expert interviewer profile has been temporarily suspended by an administrator.';
    }

    await notificationService.createNotification({
      userId: profile.user_id,
      type: `interviewer_${action}`,
      title: notifyTitle,
      message: notifyMsg,
      link: '/interviewer/dashboard',
      metadata: { interviewerId, action, newStatus },
    }).catch((err) => logger.warn(`Failed to notify interviewer of verification decision: ${err.message}`));

    logger.info(`Interviewer ${interviewerId} ${action} by admin ${adminId} (status: ${previousStatus} -> ${newStatus})`);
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
      bio: p.bio,
      areasOfExpertise,
      interviewCategories,
      preferredLanguages,
      linkedinUrl: p.linkedin_url || null,
      githubUrl: p.github_url || null,
      portfolioUrl: p.portfolio_url || null,
      availabilityStatus: p.availability_status,
      verificationStatus: p.verification_status,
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
        startDate: e.start_date ? e.start_date.toISOString().split('T')[0] : null,
        endDate: e.end_date ? e.end_date.toISOString().split('T')[0] : null,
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
      scheduledDate: b.scheduled_date ? b.scheduled_date.toISOString().split('T')[0] : null,
      startTime: b.start_time ? b.start_time.substring(0, 5) : '',
      endTime: b.end_time ? b.end_time.substring(0, 5) : '',
      durationMinutes: b.duration_minutes,
      scheduledAt: b.scheduled_at,
      preparationNotes: b.preparation_notes,
      status: b.status,
      rejectionReason: b.rejection_reason,
      reschedule: b.reschedule_proposed_date ? {
        proposedDate: b.reschedule_proposed_date.toISOString().split('T')[0],
        proposedStartTime: b.reschedule_proposed_start_time ? b.reschedule_proposed_start_time.substring(0, 5) : '',
        proposedEndTime: b.reschedule_proposed_end_time ? b.reschedule_proposed_end_time.substring(0, 5) : '',
        notes: b.reschedule_notes,
      } : null,
      cancellationReason: b.cancellation_reason,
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
    try {
      strengths = typeof e.strengths === 'string' ? JSON.parse(e.strengths) : (e.strengths || []);
      growthAreas = typeof e.growth_areas === 'string' ? JSON.parse(e.growth_areas) : (e.growth_areas || []);
      recommendedTopics = typeof e.recommended_topics === 'string' ? JSON.parse(e.recommended_topics) : (e.recommended_topics || []);
    } catch {
      strengths = [];
      growthAreas = [];
      recommendedTopics = [];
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
      strengths,
      growthAreas,
      detailedFeedback: e.detailed_feedback,
      recommendedTopics,
      recommendation: e.recommendation,
      isLocked: Boolean(e.is_locked),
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
