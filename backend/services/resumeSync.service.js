const crypto = require('crypto');
const mongoose = require('mongoose');
const Profile = require('../models/Profile');
const User = require('../models/User');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const profileService = require('./profile.service');
const mysqlService = require('./mysql.service');
const {
  stripExcludedPiiFields,
  normalizeSkillName,
  canonicalSkillKey,
  deduplicateSkills,
  sanitizeString,
  sanitizeHttpUrl,
  assertSafeSyncPayload,
  validateAndNormalizeExtraction,
} = require('../utils/resumeExtractionValidator');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');

/**
 * ResumeSyncService — Safe, idempotent, conflict-aware synchronization
 * between parsed ResumeAnalysis versions and candidate Profiles (MongoDB + MySQL).
 *
 * Strictly enforces:
 * - Zero extraction, modification, or overwriting of Full name, Email, Phone number, Location.
 * - Zero automatic change to candidate careerTrack, experienceLevel, targetRole, or user roles.
 * - Preservation of manually entered data via explicit provenance tracking ('manual' vs 'resume_confirmed').
 * - Duplicate and date/value conflict detection across skills, experience, projects, education, certifications.
 * - Cross-database MongoDB + MySQL auditability & retryable relational consistency.
 */
class ResumeSyncService {
  /**
   * Resolve BOTH canonical MongoDB User._id and MySQL/Supabase UUID safely.
   */
  async _resolveCandidateContext(userContextOrId) {
    let supabaseUuid = null;
    let mongoUserId = null;
    let userDoc = null;

    if (userContextOrId && typeof userContextOrId === 'object') {
      supabaseUuid = userContextOrId.id || userContextOrId.uuid || userContextOrId.supabaseUuid || null;
      mongoUserId = userContextOrId.mongoId || userContextOrId._id || userContextOrId.mongoUserId || null;
    } else if (typeof userContextOrId === 'string') {
      if (mongoose.Types.ObjectId.isValid(userContextOrId)) {
        mongoUserId = userContextOrId;
      } else {
        supabaseUuid = userContextOrId;
      }
    }

    if (mongoUserId) {
      userDoc = await User.findById(mongoUserId).lean().catch(() => null);
      if (userDoc && !supabaseUuid && userDoc.supabaseId) {
        supabaseUuid = userDoc.supabaseId;
      }
    }
    if (!userDoc && supabaseUuid) {
      userDoc = await User.findOne({ supabaseId: String(supabaseUuid) }).lean().catch(() => null);
      if (userDoc) {
        mongoUserId = userDoc._id;
      }
    }

    // Bridge via MySQL users table if Mongo User wasn't matched directly
    if (supabaseUuid && !mongoUserId) {
      const row = await mysqlService
        .queryOne('SELECT id, mongo_user_id FROM users WHERE id = ?', [String(supabaseUuid)])
        .catch(() => null);
      if (row?.mongo_user_id && mongoose.Types.ObjectId.isValid(row.mongo_user_id)) {
        mongoUserId = new mongoose.Types.ObjectId(row.mongo_user_id);
      }
    } else if (mongoUserId && !supabaseUuid) {
      const row = await mysqlService
        .queryOne('SELECT id, mongo_user_id FROM users WHERE mongo_user_id = ?', [String(mongoUserId)])
        .catch(() => null);
      if (row?.id) {
        supabaseUuid = row.id;
      }
    }

    if (!supabaseUuid && !mongoUserId) {
      throw ApiError.unauthorized('Unable to resolve candidate identity context.');
    }

    return {
      supabaseUuid: supabaseUuid ? String(supabaseUuid) : null,
      mongoUserId: mongoUserId ? (mongoose.Types.ObjectId.isValid(mongoUserId) ? new mongoose.Types.ObjectId(mongoUserId) : mongoUserId) : null,
      ownerIdentifiers: Array.from(
        new Set([supabaseUuid ? String(supabaseUuid) : null, mongoUserId ? String(mongoUserId) : null].filter(Boolean))
      ),
    };
  }

  /**
   * Fetch and verify strict ownership of target ResumeAnalysis document.
   */
  async _resolveOwnedResumeVersion(identity, versionIdentifier = 'latest') {
    const idConditions = [];
    if (!versionIdentifier || versionIdentifier === 'latest') {
      const matchOwner = { userId: { $in: identity.ownerIdentifiers } };
      let doc = await ResumeAnalysis.findOne({ ...matchOwner, isLatestSuccessful: true });
      if (!doc) {
        doc = await ResumeAnalysis.findOne({ ...matchOwner, status: 'COMPLETED' }).sort({ versionNumber: -1, createdAt: -1 });
      }
      if (!doc) {
        doc = await ResumeAnalysis.findOne(matchOwner).sort({ versionNumber: -1, createdAt: -1 });
      }
      if (!doc) {
        throw ApiError.notFound('No analyzed resume found for your account.');
      }
      return doc;
    }

    if (mongoose.Types.ObjectId.isValid(versionIdentifier)) {
      idConditions.push({ _id: versionIdentifier });
    }
    if (typeof versionIdentifier === 'string') {
      idConditions.push({ versionId: versionIdentifier });
      if (/^\d+$/.test(versionIdentifier.trim())) {
        idConditions.push({ versionNumber: parseInt(versionIdentifier.trim(), 10) });
      }
    } else if (typeof versionIdentifier === 'number') {
      idConditions.push({ versionNumber: versionIdentifier });
    }

    if (idConditions.length === 0) {
      throw ApiError.badRequest('Invalid resume version identifier.');
    }

    const ownedDoc = await ResumeAnalysis.findOne({
      $and: [{ userId: { $in: identity.ownerIdentifiers } }, { $or: idConditions }],
    });

    if (!ownedDoc) {
      const otherDoc = await ResumeAnalysis.findOne({ $or: idConditions }).select('_id userId').lean();
      if (otherDoc) {
        throw ApiError.forbidden('Access denied. You do not own this resume version.');
      }
      throw ApiError.notFound('Resume version not found.');
    }

    return ownedDoc;
  }

  /**
   * Load or safely create the candidate's MongoDB Profile document.
   */
  async _getOrCreateProfile(identity) {
    if (!identity.mongoUserId) {
      throw ApiError.notFound('Candidate profile record requires a valid MongoDB user context.');
    }

    let profile = await Profile.findOne({ userId: identity.mongoUserId });
    if (!profile) {
      profile = await Profile.create({
        userId: identity.mongoUserId,
        onboardingStatus: 'pending',
      });
    }
    return profile;
  }

  /**
   * Helper key generators for deterministic deduplication & conflict matching.
   */
  _expKey(exp = {}) {
    const title = sanitizeString(exp.title || exp.role || '', 120).toLowerCase().replace(/[^a-z0-9]/g, '');
    const company = sanitizeString(exp.company || '', 120).toLowerCase().replace(/[^a-z0-9]/g, '');
    return `${company}::${title}`;
  }

  _projKey(proj = {}) {
    return sanitizeString(proj.title || proj.name || '', 140).toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  _eduKey(edu = {}) {
    const deg = sanitizeString(edu.degree || '', 140).toLowerCase().replace(/[^a-z0-9]/g, '');
    const inst = sanitizeString(edu.institution || '', 140).toLowerCase().replace(/[^a-z0-9]/g, '');
    return `${inst}::${deg}`;
  }

  _certKey(cert = {}) {
    return sanitizeString(cert.name || '', 160).toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  _normalizeEducationList(profile) {
    const history = Array.isArray(profile.educationHistory) ? profile.educationHistory.map((e) => (e.toObject ? e.toObject() : { ...e })) : [];
    const legacy = profile.education && (profile.education.degree || profile.education.institution || profile.education.graduationYear)
      ? {
          degree: profile.education.degree || '',
          institution: profile.education.institution || '',
          graduationYear: profile.education.graduationYear || null,
          year: profile.education.graduationYear ? String(profile.education.graduationYear) : '',
          source: profile.fieldSources?.education?.source || 'manual',
        }
      : null;

    if (legacy && legacy.degree && !history.some((h) => this._eduKey(h) === this._eduKey(legacy))) {
      history.unshift(legacy);
    }
    return history;
  }

  /**
   * Returns sanitized extracted resume data strictly excluding the 4 protected fields
   * (Full name, Email, Phone number, Location) + explicit extraction metadata.
   */
  async getExtractedInformation(userContext, versionId = 'latest') {
    const identity = await this._resolveCandidateContext(userContext);
    const resumeDoc = await this._resolveOwnedResumeVersion(identity, versionId);

    const { cleaned } = stripExcludedPiiFields(resumeDoc.toObject ? resumeDoc.toObject() : resumeDoc);
    const normalized = validateAndNormalizeExtraction(cleaned, { rawText: resumeDoc.rawText || '' });

    return {
      resumeAnalysisId: String(resumeDoc._id),
      versionId: resumeDoc.versionId,
      versionNumber: resumeDoc.versionNumber,
      fileName: resumeDoc.fileName,
      status: resumeDoc.status,
      isPartial: Boolean(resumeDoc.isPartial),
      extractionQuality: resumeDoc.extractionQuality,
      excludedFieldsEnforced: ['fullName', 'email', 'phone', 'location'],
      protectedTaxonomyFields: ['careerTrack', 'experienceLevel', 'targetRole'],
      extracted: {
        summary: normalized.summary,
        skills: normalized.skills,
        workExperience: normalized.workExperience,
        education: normalized.education,
        projects: normalized.projects,
        certifications: normalized.certifications,
        achievements: normalized.achievements,
        spokenLanguages: normalized.spokenLanguages,
        relevantDomains: normalized.relevantDomains,
        profileLinks: normalized.candidateInfo,
      },
      uncertainFields: normalized.extractionMetadata?.uncertainFields || [],
      profileSync: resumeDoc.profileSync || { status: 'PENDING_REVIEW' },
    };
  }

  /**
   * Computes a comprehensive safe diff between extracted resume fields and current Profile
   * without mutating Profile or MySQL user_profiles.
   */
  async previewProfileSync(userContext, versionId = 'latest') {
    const identity = await this._resolveCandidateContext(userContext);
    const [resumeDoc, profile] = await Promise.all([
      this._resolveOwnedResumeVersion(identity, versionId),
      this._getOrCreateProfile(identity),
    ]);

    if (resumeDoc.status === 'FAILED') {
      throw ApiError.badRequest(
        `Resume version v${resumeDoc.versionNumber} failed parsing and cannot be synchronized to your profile.`
      );
    }

    const extractionInfo = await this.getExtractedInformation(identity, resumeDoc.versionId);
    const ext = extractionInfo.extracted;
    const profileObj = profile.toObject ? profile.toObject() : profile;

    // 1. Summary Diff
    const existingSummary = sanitizeString(profileObj.professionalSummary || profileObj.bio || '', 1500);
    const existingSummarySource = profileObj.fieldSources?.summary?.source || (existingSummary ? 'manual' : 'none');
    const summaryEqual =
      Boolean(existingSummary && ext.summary) &&
      existingSummary.toLowerCase().trim() === ext.summary.toLowerCase().trim();

    let summaryAction = 'NONE';
    let summaryConflict = false;
    if (ext.summary) {
      if (!existingSummary) {
        summaryAction = 'ADD';
      } else if (summaryEqual) {
        summaryAction = 'DUPLICATE';
      } else if (existingSummarySource === 'manual') {
        summaryAction = 'CONFLICT';
        summaryConflict = true;
      } else {
        summaryAction = 'UPDATE';
      }
    }

    // 2. Skills Deduplication & Categorization Diff
    const existingSkillsRaw = Array.from(
      new Set([
        ...(Array.isArray(profileObj.skills) ? profileObj.skills : []),
        ...(Array.isArray(profileObj.professionalSkills) ? profileObj.professionalSkills : []),
        ...(Array.isArray(profileObj.skillCategories?.technical) ? profileObj.skillCategories.technical : []),
        ...(Array.isArray(profileObj.skillCategories?.soft) ? profileObj.skillCategories.soft : []),
        ...(Array.isArray(profileObj.skillCategories?.programmingLanguages) ? profileObj.skillCategories.programmingLanguages : []),
        ...(Array.isArray(profileObj.skillCategories?.frameworks) ? profileObj.skillCategories.frameworks : []),
        ...(Array.isArray(profileObj.skillCategories?.tools) ? profileObj.skillCategories.tools : []),
      ])
    );
    const existingSkillKeys = new Map();
    for (const sk of existingSkillsRaw) {
      const k = canonicalSkillKey(sk);
      if (k && !existingSkillKeys.has(k)) {
        existingSkillKeys.set(k, normalizeSkillName(sk));
      }
    }

    const categorizeExtractedSkill = (list = [], categoryLabel) => {
      const newItems = [];
      const duplicateItems = [];
      const seenLocal = new Set();
      for (const raw of list) {
        const normalized = normalizeSkillName(raw);
        const k = canonicalSkillKey(normalized);
        if (!k || seenLocal.has(k)) continue;
        seenLocal.add(k);
        if (existingSkillKeys.has(k)) {
          duplicateItems.push({
            name: normalized,
            existingName: existingSkillKeys.get(k),
            category: categoryLabel,
            status: 'DUPLICATE',
          });
        } else {
          newItems.push({
            name: normalized,
            category: categoryLabel,
            status: 'NEW',
            defaultApprove: true,
          });
        }
      }
      return { newItems, duplicateItems };
    };

    const skillsByCategory = {
      technical: categorizeExtractedSkill(ext.skills.technical, 'technical'),
      programmingLanguages: categorizeExtractedSkill(ext.skills.languages, 'programmingLanguages'),
      frameworks: categorizeExtractedSkill(ext.skills.frameworks, 'frameworks'),
      tools: categorizeExtractedSkill(
        [...(ext.skills.tools || []), ...(ext.skills.databases || []), ...(ext.skills.cloudAndDevops || [])],
        'tools'
      ),
      soft: categorizeExtractedSkill(ext.skills.soft, 'soft'),
    };

    // Consolidated unique newly detected skills
    const allNewSkillsMap = new Map();
    const allDupSkillsMap = new Map();
    for (const [cat, bucket] of Object.entries(skillsByCategory)) {
      for (const item of bucket.newItems) {
        const k = canonicalSkillKey(item.name);
        if (!allNewSkillsMap.has(k)) allNewSkillsMap.set(k, { ...item, category: cat });
      }
      for (const item of bucket.duplicateItems) {
        const k = canonicalSkillKey(item.name);
        if (!allDupSkillsMap.has(k)) allDupSkillsMap.set(k, { ...item, category: cat });
      }
    }

    // 3. Work Experience Diff & Date Conflict Detection
    const existingExp = Array.isArray(profileObj.workExperience) ? profileObj.workExperience : [];
    const existingExpMap = new Map();
    existingExp.forEach((exp, idx) => {
      const obj = exp.toObject ? exp.toObject() : exp;
      existingExpMap.set(this._expKey(obj), { ...obj, index: idx });
    });

    const workExperiencePreview = (ext.workExperience || []).map((extExp, idx) => {
      const key = this._expKey(extExp);
      const match = existingExpMap.get(key);
      const hasUncertainDates = !extExp.duration && !extExp.startDate && !extExp.endDate;

      if (!match) {
        return {
          tempId: `exp_${idx}`,
          status: hasUncertainDates ? 'UNCERTAIN' : 'NEW',
          conflictType: null,
          uncertain: hasUncertainDates,
          uncertainReason: hasUncertainDates ? 'Employment dates missing in resume.' : null,
          extracted: extExp,
          existing: null,
          existingSource: null,
          defaultDecision: 'approve',
        };
      }

      const existingDur = sanitizeString(match.duration || `${match.startDate || ''} - ${match.endDate || ''}`, 80).toLowerCase();
      const extDur = sanitizeString(extExp.duration || `${extExp.startDate || ''} - ${extExp.endDate || ''}`, 80).toLowerCase();
      const datesConflict = Boolean(existingDur && extDur && existingDur !== extDur);
      const isManual = (match.source || 'manual') === 'manual';

      if (datesConflict || isManual) {
        const sameEverything =
          !datesConflict &&
          JSON.stringify(match.responsibilities || match.achievements || []) ===
            JSON.stringify(extExp.responsibilities || extExp.highlights || []);
        if (sameEverything) {
          return {
            tempId: `exp_${idx}`,
            status: 'DUPLICATE',
            conflictType: null,
            uncertain: false,
            extracted: extExp,
            existing: match,
            existingSource: match.source || 'manual',
            defaultDecision: 'reject',
          };
        }

        return {
          tempId: `exp_${idx}`,
          status: datesConflict ? 'CONFLICT' : 'EXISTING_MANUAL',
          conflictType: datesConflict ? 'DATE_MISMATCH' : 'MANUAL_PRESERVED',
          uncertain: datesConflict,
          uncertainReason: datesConflict
            ? `Existing profile dates ("${match.duration || match.startDate}") differ from resume ("${extExp.duration}").`
            : 'Manually maintained profile entry preserved by default.',
          extracted: extExp,
          existing: match,
          existingSource: match.source || 'manual',
          defaultDecision: isManual ? 'keep_existing' : 'approve',
        };
      }

      return {
        tempId: `exp_${idx}`,
        status: 'DUPLICATE',
        conflictType: null,
        uncertain: false,
        extracted: extExp,
        existing: match,
        existingSource: match.source || 'resume_confirmed',
        defaultDecision: 'reject',
      };
    });

    // 4. Projects Diff
    const existingProjects = Array.isArray(profileObj.projects) ? profileObj.projects : [];
    const existingProjMap = new Map();
    existingProjects.forEach((p, idx) => {
      const obj = p.toObject ? p.toObject() : p;
      existingProjMap.set(this._projKey(obj), { ...obj, index: idx });
    });

    const projectsPreview = (ext.projects || []).map((extProj, idx) => {
      const match = existingProjMap.get(this._projKey(extProj));
      const uncertain = !extProj.description || extProj.description.length < 15;
      if (!match) {
        return {
          tempId: `proj_${idx}`,
          status: uncertain ? 'UNCERTAIN' : 'NEW',
          conflictType: null,
          uncertain,
          uncertainReason: uncertain ? 'Project description is brief or absent.' : null,
          extracted: extProj,
          existing: null,
          existingSource: null,
          defaultDecision: 'approve',
        };
      }

      const isManual = (match.source || 'manual') === 'manual';
      const descChanged =
        Boolean(match.description && extProj.description) &&
        match.description.trim().toLowerCase() !== extProj.description.trim().toLowerCase();

      return {
        tempId: `proj_${idx}`,
        status: descChanged && isManual ? 'CONFLICT' : 'DUPLICATE',
        conflictType: descChanged && isManual ? 'DESCRIPTION_MISMATCH' : null,
        uncertain: descChanged,
        uncertainReason: descChanged && isManual ? 'Manually entered project description differs from resume.' : null,
        extracted: extProj,
        existing: match,
        existingSource: match.source || 'manual',
        defaultDecision: isManual ? 'keep_existing' : 'reject',
      };
    });

    // 5. Education Diff & Year Conflict Detection
    const existingEduList = this._normalizeEducationList(profileObj);
    const existingEduMap = new Map();
    existingEduList.forEach((e, idx) => existingEduMap.set(this._eduKey(e), { ...e, index: idx }));

    const educationPreview = (ext.education || []).map((extEdu, idx) => {
      const match = existingEduMap.get(this._eduKey(extEdu));
      const missingYear = !extEdu.year && !extEdu.graduationYear;

      if (!match) {
        // Also check if another existing manual education entry exists with different degree/year for same level
        return {
          tempId: `edu_${idx}`,
          status: missingYear ? 'UNCERTAIN' : 'NEW',
          conflictType: null,
          uncertain: missingYear,
          uncertainReason: missingYear ? 'Graduation year not explicitly extracted.' : null,
          extracted: extEdu,
          existing: null,
          existingSource: null,
          defaultDecision: 'approve',
        };
      }

      const yearMismatch =
        Boolean(match.graduationYear && extEdu.graduationYear) &&
        Number(match.graduationYear) !== Number(extEdu.graduationYear);
      const isManual = (match.source || 'manual') === 'manual';

      return {
        tempId: `edu_${idx}`,
        status: yearMismatch ? 'CONFLICT' : 'DUPLICATE',
        conflictType: yearMismatch ? 'DATE_MISMATCH' : null,
        uncertain: yearMismatch || missingYear,
        uncertainReason: yearMismatch
          ? `Graduation year differs (Existing: ${match.graduationYear} vs Resume: ${extEdu.graduationYear}).`
          : null,
        extracted: extEdu,
        existing: match,
        existingSource: match.source || 'manual',
        defaultDecision: yearMismatch && isManual ? 'keep_existing' : (yearMismatch ? 'approve' : 'reject'),
      };
    });

    // 6. Certifications Diff
    const existingCerts = Array.isArray(profileObj.certifications) ? profileObj.certifications : [];
    const existingCertMap = new Map();
    existingCerts.forEach((c, idx) => {
      const obj = c.toObject ? c.toObject() : c;
      existingCertMap.set(this._certKey(obj), { ...obj, index: idx });
    });

    const certificationsPreview = (ext.certifications || []).map((extCert, idx) => {
      const match = existingCertMap.get(this._certKey(extCert));
      const uncertain = !extCert.issuer || extCert.issuer === 'Unspecified Issuer';
      if (!match) {
        return {
          tempId: `cert_${idx}`,
          status: uncertain ? 'UNCERTAIN' : 'NEW',
          conflictType: null,
          uncertain,
          uncertainReason: uncertain ? 'Certification issuer missing; verify before saving.' : null,
          extracted: extCert,
          existing: null,
          defaultDecision: 'approve',
        };
      }

      const yearMismatch = Boolean(match.year && extCert.year && String(match.year) !== String(extCert.year));
      return {
        tempId: `cert_${idx}`,
        status: yearMismatch ? 'CONFLICT' : 'DUPLICATE',
        conflictType: yearMismatch ? 'DATE_MISMATCH' : null,
        uncertain: yearMismatch,
        uncertainReason: yearMismatch ? `Certification year differs (${match.year} vs ${extCert.year}).` : null,
        extracted: extCert,
        existing: match,
        existingSource: match.source || 'manual',
        defaultDecision: yearMismatch && (match.source || 'manual') === 'manual' ? 'keep_existing' : 'reject',
      };
    });

    // 7. Achievements, Spoken Languages, Relevant Domains & Profile Links
    const diffStringList = (existingArr = [], extractedArr = []) => {
      const existingSet = new Set(existingArr.map((s) => String(s).trim().toLowerCase()));
      const newItems = [];
      const duplicateItems = [];
      const seen = new Set();
      for (const raw of extractedArr) {
        const clean = sanitizeString(raw, 300);
        const key = clean.toLowerCase();
        if (!clean || seen.has(key)) continue;
        seen.add(key);
        if (existingSet.has(key)) duplicateItems.push(clean);
        else newItems.push(clean);
      }
      return { newItems, duplicateItems };
    };

    const achievementsDiff = diffStringList(profileObj.achievements || [], ext.achievements || []);
    const languagesDiff = diffStringList(profileObj.languages || [], ext.spokenLanguages || []);
    const domainsDiff = diffStringList(profileObj.relevantDomains || [], ext.relevantDomains || []);

    const socialLinksPreview = {};
    for (const key of ['linkedin', 'github', 'portfolio']) {
      const extVal = ext.profileLinks?.[key] || '';
      const existingVal = profileObj.socialLinks?.[key] || '';
      if (!extVal) continue;
      if (!existingVal) {
        socialLinksPreview[key] = { status: 'NEW', existing: '', extracted: extVal, defaultDecision: 'approve' };
      } else if (existingVal.toLowerCase().replace(/\/+$/, '') === extVal.toLowerCase().replace(/\/+$/, '')) {
        socialLinksPreview[key] = { status: 'DUPLICATE', existing: existingVal, extracted: extVal, defaultDecision: 'reject' };
      } else {
        socialLinksPreview[key] = { status: 'CONFLICT', existing: existingVal, extracted: extVal, defaultDecision: 'keep_existing' };
      }
    }

    await ResumeAnalysis.updateOne(
      { _id: resumeDoc._id },
      { $set: { 'profileSync.lastPreviewedAt': new Date() } }
    ).catch(() => {});

    const conflictCount =
      (summaryConflict ? 1 : 0) +
      workExperiencePreview.filter((i) => i.status === 'CONFLICT').length +
      projectsPreview.filter((i) => i.status === 'CONFLICT').length +
      educationPreview.filter((i) => i.status === 'CONFLICT').length +
      certificationsPreview.filter((i) => i.status === 'CONFLICT').length +
      Object.values(socialLinksPreview).filter((v) => v.status === 'CONFLICT').length;

    const newCount =
      (summaryAction === 'ADD' ? 1 : 0) +
      allNewSkillsMap.size +
      workExperiencePreview.filter((i) => i.status === 'NEW' || i.status === 'UNCERTAIN').length +
      projectsPreview.filter((i) => i.status === 'NEW' || i.status === 'UNCERTAIN').length +
      educationPreview.filter((i) => i.status === 'NEW' || i.status === 'UNCERTAIN').length +
      certificationsPreview.filter((i) => i.status === 'NEW' || i.status === 'UNCERTAIN').length +
      achievementsDiff.newItems.length +
      languagesDiff.newItems.length +
      domainsDiff.newItems.length;

    const duplicateCount =
      (summaryAction === 'DUPLICATE' ? 1 : 0) +
      allDupSkillsMap.size +
      workExperiencePreview.filter((i) => i.status === 'DUPLICATE').length +
      projectsPreview.filter((i) => i.status === 'DUPLICATE').length +
      educationPreview.filter((i) => i.status === 'DUPLICATE').length +
      certificationsPreview.filter((i) => i.status === 'DUPLICATE').length +
      achievementsDiff.duplicateItems.length +
      languagesDiff.duplicateItems.length +
      domainsDiff.duplicateItems.length;

    return {
      resumeAnalysisId: String(resumeDoc._id),
      versionId: resumeDoc.versionId,
      versionNumber: resumeDoc.versionNumber,
      fileName: resumeDoc.fileName,
      isPartial: Boolean(resumeDoc.isPartial),
      syncStatus: resumeDoc.profileSync?.status || 'PENDING_REVIEW',
      counts: {
        newItems: newCount,
        duplicatesDetected: duplicateCount,
        conflictsDetected: conflictCount,
        uncertainItems: (extractionInfo.uncertainFields || []).length,
      },
      protectedFields: {
        excludedPiiFields: ['fullName', 'email', 'phone', 'location'],
        preservedTaxonomyFields: {
          careerTrack: profileObj.careerTrack || 'UNSPECIFIED',
          experienceLevel: profileObj.experienceLevel || 'UNSPECIFIED',
          targetRole: profileObj.targetRole || '',
        },
        note: 'Full name, email, phone number, location, career track, experience tier, and target role are never overwritten by resume synchronization.',
      },
      existingProfile: {
        summary: existingSummary,
        summarySource: existingSummarySource,
        skillsCount: existingSkillKeys.size,
        workExperienceCount: existingExp.length,
        projectsCount: existingProjects.length,
        educationCount: existingEduList.length,
        certificationsCount: existingCerts.length,
      },
      diff: {
        summary: {
          action: summaryAction,
          hasConflict: summaryConflict,
          existing: existingSummary,
          existingSource: existingSummarySource,
          extracted: ext.summary,
          defaultDecision: summaryAction === 'ADD' || summaryAction === 'UPDATE' ? 'apply_extracted' : 'keep_existing',
        },
        skills: {
          newSkills: Array.from(allNewSkillsMap.values()),
          duplicateSkills: Array.from(allDupSkillsMap.values()),
          byCategory: skillsByCategory,
        },
        workExperience: workExperiencePreview,
        projects: projectsPreview,
        education: educationPreview,
        certifications: certificationsPreview,
        achievements: achievementsDiff,
        spokenLanguages: languagesDiff,
        relevantDomains: domainsDiff,
        socialLinks: socialLinksPreview,
      },
      uncertainFields: extractionInfo.uncertainFields || [],
    };
  }

  /**
   * Applies user-confirmed/edited resume fields onto candidate Profile safely & idempotently.
   * Synchronizes MongoDB Profile, MySQL user_profiles, ResumeAnalysis sync metadata, and audit logs.
   */
  async confirmProfileSync(userContext, versionId = 'latest', payload = {}, reqMeta = {}) {
    // 1. Strict Backend Validation: reject excluded PII and privilege/taxonomy tampering
    assertSafeSyncPayload(payload);

    const identity = await this._resolveCandidateContext(userContext);
    const [resumeDoc, profile] = await Promise.all([
      this._resolveOwnedResumeVersion(identity, versionId),
      this._getOrCreateProfile(identity),
    ]);

    if (resumeDoc.status === 'FAILED') {
      throw ApiError.badRequest('Cannot synchronize a failed resume version to profile.');
    }

    // 2. Compute deterministic idempotency key from candidate request or normalized selection hash
    const rawKey = typeof payload.idempotencyKey === 'string' && payload.idempotencyKey.trim()
      ? payload.idempotencyKey.trim()
      : null;

    const normalizedPayloadHash = crypto
      .createHash('sha256')
      .update(
        JSON.stringify({
          versionId: resumeDoc.versionId,
          decisions: {
            summary: payload.summary,
            skills: payload.skills,
            workExperience: payload.workExperience,
            projects: payload.projects,
            education: payload.education,
            certifications: payload.certifications,
            achievements: payload.achievements,
            spokenLanguages: payload.spokenLanguages,
            relevantDomains: payload.relevantDomains,
            socialLinks: payload.socialLinks,
          },
        })
      )
      .digest('hex')
      .slice(0, 24);

    const effectiveSyncId = rawKey ? `${resumeDoc.versionId}:${rawKey}` : `${resumeDoc.versionId}:${normalizedPayloadHash}`;
    const existingSyncIds = Array.isArray(profile.resumeSyncState?.appliedSyncIds)
      ? profile.resumeSyncState.appliedSyncIds
      : [];

    if (existingSyncIds.includes(effectiveSyncId)) {
      const obj = profile.toObject ? profile.toObject() : profile;
      return {
        isDuplicate: true,
        syncId: effectiveSyncId,
        versionId: resumeDoc.versionId,
        versionNumber: resumeDoc.versionNumber,
        profile: obj,
        appliedSummary: resumeDoc.profileSync?.lastAppliedSummary || null,
        syncStatus: obj.syncStatus || { mysqlSynced: true },
        auditRecorded: true,
      };
    }

    const preview = await this.previewProfileSync(identity, resumeDoc.versionId);
    const now = new Date();
    const versionRef = resumeDoc.versionId;

    // 3. Preserve immutable careerTrack, experienceLevel, targetRole, yearsOfExperience, and excluded PII fields
    const appliedSummary = {
      summaryUpdated: false,
      skillsAdded: 0,
      workExperienceAdded: 0,
      workExperienceUpdated: 0,
      projectsAdded: 0,
      projectsUpdated: 0,
      educationAdded: 0,
      educationUpdated: 0,
      certificationsAdded: 0,
      achievementsAdded: 0,
      languagesAdded: 0,
      domainsAdded: 0,
      linksUpdated: 0,
      skippedDuplicates: preview.counts.duplicatesDetected,
      conflictsResolved: 0,
    };

    const nextFieldSources = { ...(profile.fieldSources || {}) };

    // A. Summary Merge
    let nextBio = profile.bio || '';
    let nextProfessionalSummary = profile.professionalSummary || '';
    const sumDecision = payload.summary?.decision || preview.diff.summary.defaultDecision;
    if (sumDecision === 'apply_extracted' || sumDecision === 'custom') {
      const candidateText = sanitizeString(
        sumDecision === 'custom' ? payload.summary?.text : preview.diff.summary.extracted,
        1500
      );
      if (candidateText) {
        nextProfessionalSummary = candidateText;
        nextBio = candidateText.length > 500 ? `${candidateText.slice(0, 497)}...` : candidateText;
        nextFieldSources.summary = {
          source: sumDecision === 'custom' ? 'manual' : 'resume_confirmed',
          sourceResumeVersionId: versionRef,
          confirmedAt: now,
        };
        appliedSummary.summaryUpdated = true;
        if (preview.diff.summary.hasConflict) appliedSummary.conflictsResolved += 1;
      }
    }

    // B. Skills Safe Merge & Canonical Normalization
    const approvedSkillsInput = Array.isArray(payload.skills?.approved)
      ? payload.skills.approved
      : (payload.skills === undefined
          ? preview.diff.skills.newSkills.map((s) => s.name)
          : []);

    const rejectedSkillKeys = new Set(
      (Array.isArray(payload.skills?.rejected) ? payload.skills.rejected : []).map((s) => canonicalSkillKey(s))
    );

    const mergedSkills = deduplicateSkills(
      [
        ...(Array.isArray(profile.skills) ? profile.skills : []),
        ...(Array.isArray(profile.professionalSkills) ? profile.professionalSkills : []),
        ...approvedSkillsInput.filter((s) => !rejectedSkillKeys.has(canonicalSkillKey(s))),
      ],
      100
    );

    const previousSkillKeySet = new Set(
      [...(profile.skills || []), ...(profile.professionalSkills || [])].map((k) => canonicalSkillKey(k))
    );
    for (const sk of mergedSkills) {
      if (!previousSkillKeySet.has(canonicalSkillKey(sk))) {
        appliedSummary.skillsAdded += 1;
      }
    }

    const approvedKeySet = new Set(mergedSkills.map((s) => canonicalSkillKey(s)));
    const mergeCategoryList = (existingList = [], extractedList = []) =>
      deduplicateSkills(
        [
          ...existingList,
          ...(extractedList || []).filter((s) => approvedKeySet.has(canonicalSkillKey(s)) && !rejectedSkillKeys.has(canonicalSkillKey(s))),
        ],
        60
      );

    const extSkillBuckets = (await this.getExtractedInformation(identity, resumeDoc.versionId)).extracted.skills;
    const nextSkillCategories = {
      technical: mergeCategoryList(profile.skillCategories?.technical || [], extSkillBuckets.technical),
      soft: mergeCategoryList(profile.skillCategories?.soft || [], extSkillBuckets.soft),
      programmingLanguages: mergeCategoryList(profile.skillCategories?.programmingLanguages || [], extSkillBuckets.languages),
      frameworks: mergeCategoryList(profile.skillCategories?.frameworks || [], extSkillBuckets.frameworks),
      tools: mergeCategoryList(profile.skillCategories?.tools || [], extSkillBuckets.tools),
    };
    if (appliedSummary.skillsAdded > 0) {
      nextFieldSources.skills = {
        source: 'resume_confirmed',
        sourceResumeVersionId: versionRef,
        confirmedAt: now,
      };
    }

    // C. Work Experience Safe Merge
    const nextWorkExp = (Array.isArray(profile.workExperience) ? profile.workExperience : []).map((e) =>
      e.toObject ? e.toObject() : { ...e }
    );
    const userExpSelections = Array.isArray(payload.workExperience)
      ? payload.workExperience
      : preview.diff.workExperience.map((item) => ({
          tempId: item.tempId,
          decision: item.defaultDecision,
        }));

    for (const itemPreview of preview.diff.workExperience) {
      const sel = userExpSelections.find((s) => s.tempId === itemPreview.tempId);
      const decision = sel?.decision || itemPreview.defaultDecision;
      if (decision === 'reject' || decision === 'keep_existing') continue;

      const candidateData = stripExcludedPiiFields(sel?.edited || itemPreview.edited || itemPreview.extracted).cleaned;
      const cleanTitle = sanitizeString(candidateData.title || candidateData.role || itemPreview.extracted.title, 120);
      const cleanCompany = sanitizeString(candidateData.company || itemPreview.extracted.company, 120);
      if (!cleanTitle || !cleanCompany) continue;

      const cleanEntry = {
        title: cleanTitle,
        company: cleanCompany,
        startDate: sanitizeString(candidateData.startDate || '', 40),
        endDate: sanitizeString(candidateData.endDate || '', 40),
        duration: sanitizeString(candidateData.duration || '', 80),
        isCurrent: Boolean(candidateData.isCurrent),
        responsibilities: Array.isArray(candidateData.responsibilities)
          ? candidateData.responsibilities.map((r) => sanitizeString(r, 400)).filter(Boolean).slice(0, 12)
          : (itemPreview.extracted.responsibilities || []),
        achievements: Array.isArray(candidateData.highlights || candidateData.achievements)
          ? (candidateData.highlights || candidateData.achievements).map((h) => sanitizeString(h, 400)).filter(Boolean).slice(0, 12)
          : (itemPreview.extracted.highlights || []),
        source: sel?.edited ? 'manual' : 'resume_confirmed',
        sourceResumeVersionId: versionRef,
        confirmedAt: now,
      };

      const targetKey = this._expKey(cleanEntry);
      const existingIdx = nextWorkExp.findIndex((e) => this._expKey(e) === targetKey);
      if (existingIdx !== -1) {
        const existingSource = nextWorkExp[existingIdx].source || 'manual';
        // Preserve manual record unless user explicitly chose apply_extracted/replace
        if (existingSource === 'manual' && decision !== 'apply_extracted' && decision !== 'replace') {
          continue;
        }
        nextWorkExp[existingIdx] = {
          ...nextWorkExp[existingIdx],
          ...cleanEntry,
          location: nextWorkExp[existingIdx].location || '', // Never overwrite location from resume
        };
        appliedSummary.workExperienceUpdated += 1;
        if (itemPreview.status === 'CONFLICT') appliedSummary.conflictsResolved += 1;
      } else {
        nextWorkExp.push(cleanEntry);
        appliedSummary.workExperienceAdded += 1;
      }
    }

    // D. Projects Safe Merge
    const nextProjects = (Array.isArray(profile.projects) ? profile.projects : []).map((p) =>
      p.toObject ? p.toObject() : { ...p }
    );
    const userProjSelections = Array.isArray(payload.projects)
      ? payload.projects
      : preview.diff.projects.map((item) => ({
          tempId: item.tempId,
          decision: item.defaultDecision,
        }));

    for (const itemPreview of preview.diff.projects) {
      const sel = userProjSelections.find((s) => s.tempId === itemPreview.tempId);
      const decision = sel?.decision || itemPreview.defaultDecision;
      if (decision === 'reject' || decision === 'keep_existing') continue;

      const candidateData = stripExcludedPiiFields(sel?.edited || itemPreview.extracted, 0, 'certifications').cleaned;
      const cleanTitle = sanitizeString(candidateData.title || itemPreview.extracted.title, 140);
      if (!cleanTitle) continue;

      const cleanTech = deduplicateSkills(
        candidateData.technologies || candidateData.techStack || itemPreview.extracted.technologies || [],
        25
      );

      const cleanProject = {
        title: cleanTitle,
        description: sanitizeString(candidateData.description || itemPreview.extracted.description || '', 800),
        techStack: cleanTech,
        toolsUsed: cleanTech,
        deliverables: Array.isArray(candidateData.highlights || candidateData.deliverables)
          ? (candidateData.highlights || candidateData.deliverables).map((d) => sanitizeString(d, 300)).filter(Boolean).slice(0, 8)
          : (itemPreview.extracted.highlights || []),
        link: sanitizeHttpUrl(candidateData.link || itemPreview.extracted.link || ''),
        source: sel?.edited ? 'manual' : 'resume_confirmed',
        sourceResumeVersionId: versionRef,
        confirmedAt: now,
      };

      const pKey = this._projKey(cleanProject);
      const existingIdx = nextProjects.findIndex((p) => this._projKey(p) === pKey);
      if (existingIdx !== -1) {
        const existingSource = nextProjects[existingIdx].source || 'manual';
        if (existingSource === 'manual' && decision !== 'apply_extracted' && decision !== 'replace') {
          continue;
        }
        nextProjects[existingIdx] = {
          ...nextProjects[existingIdx],
          ...cleanProject,
        };
        appliedSummary.projectsUpdated += 1;
        if (itemPreview.status === 'CONFLICT') appliedSummary.conflictsResolved += 1;
      } else {
        nextProjects.push(cleanProject);
        appliedSummary.projectsAdded += 1;
      }
    }

    // E. Education Safe Merge (both educationHistory array & legacy profile.education object)
    const nextEduHistory = this._normalizeEducationList(profile.toObject ? profile.toObject() : profile);
    let nextPrimaryEducation = profile.education && profile.education.toObject
      ? { ...profile.education.toObject() }
      : { ...(profile.education || {}) };

    const userEduSelections = Array.isArray(payload.education)
      ? payload.education
      : preview.diff.education.map((item) => ({
          tempId: item.tempId,
          decision: item.defaultDecision,
        }));

    for (const itemPreview of preview.diff.education) {
      const sel = userEduSelections.find((s) => s.tempId === itemPreview.tempId);
      const decision = sel?.decision || itemPreview.defaultDecision;
      if (decision === 'reject' || decision === 'keep_existing') continue;

      const candidateData = stripExcludedPiiFields(sel?.edited || itemPreview.extracted, 0, 'certifications').cleaned;
      const cleanDegree = sanitizeString(candidateData.degree || itemPreview.extracted.degree, 150);
      const cleanInst = sanitizeString(candidateData.institution || itemPreview.extracted.institution, 150);
      if (!cleanDegree || !cleanInst) continue;

      const yearStr = sanitizeString(String(candidateData.year || itemPreview.extracted.year || ''), 30);
      const parsedYear = candidateData.graduationYear
        ? Number(candidateData.graduationYear)
        : (yearStr.match(/\b(19\d{2}|20\d{2})\b/) ? Number(yearStr.match(/\b(19\d{2}|20\d{2})\b/)[1]) : null);

      const cleanEdu = {
        degree: cleanDegree,
        institution: cleanInst,
        graduationYear: Number.isFinite(parsedYear) ? parsedYear : null,
        year: yearStr || (Number.isFinite(parsedYear) ? String(parsedYear) : ''),
        gpaOrScore: sanitizeString(candidateData.gpaOrScore || itemPreview.extracted.gpaOrScore || '', 30),
        source: sel?.edited ? 'manual' : 'resume_confirmed',
        sourceResumeVersionId: versionRef,
        confirmedAt: now,
      };

      const eKey = this._eduKey(cleanEdu);
      const existingIdx = nextEduHistory.findIndex((e) => this._eduKey(e) === eKey);
      if (existingIdx !== -1) {
        const existingSource = nextEduHistory[existingIdx].source || 'manual';
        if (existingSource === 'manual' && decision !== 'apply_extracted' && decision !== 'replace') {
          continue;
        }
        nextEduHistory[existingIdx] = { ...nextEduHistory[existingIdx], ...cleanEdu };
        appliedSummary.educationUpdated += 1;
        if (itemPreview.status === 'CONFLICT') appliedSummary.conflictsResolved += 1;
      } else {
        nextEduHistory.push(cleanEdu);
        appliedSummary.educationAdded += 1;
      }

      // Only populate/update legacy profile.education if it was empty OR user explicitly approved replacing matching entry
      const primaryIsManualAndPopulated =
        Boolean(nextPrimaryEducation.degree || nextPrimaryEducation.institution) &&
        (profile.fieldSources?.education?.source || 'manual') === 'manual';

      if (!primaryIsManualAndPopulated || decision === 'apply_extracted' || decision === 'replace') {
        nextPrimaryEducation = {
          degree: cleanEdu.degree,
          institution: cleanEdu.institution,
          ...(cleanEdu.graduationYear ? { graduationYear: cleanEdu.graduationYear } : {}),
        };
        nextFieldSources.education = {
          source: 'resume_confirmed',
          sourceResumeVersionId: versionRef,
          confirmedAt: now,
        };
      }
    }

    // F. Certifications Safe Merge
    const nextCerts = (Array.isArray(profile.certifications) ? profile.certifications : []).map((c) =>
      c.toObject ? c.toObject() : { ...c }
    );
    const userCertSelections = Array.isArray(payload.certifications)
      ? payload.certifications
      : preview.diff.certifications.map((item) => ({
          tempId: item.tempId,
          decision: item.defaultDecision,
        }));

    for (const itemPreview of preview.diff.certifications) {
      const sel = userCertSelections.find((s) => s.tempId === itemPreview.tempId);
      const decision = sel?.decision || itemPreview.defaultDecision;
      if (decision === 'reject' || decision === 'keep_existing') continue;

      const candidateData = stripExcludedPiiFields(sel?.edited || itemPreview.extracted, 0, 'certifications').cleaned;
      const cleanName = sanitizeString(candidateData.name || itemPreview.extracted.name, 160);
      const cleanIssuer = sanitizeString(candidateData.issuer || itemPreview.extracted.issuer || 'Unspecified Issuer', 120);
      if (!cleanName) continue;

      const cleanCert = {
        name: cleanName,
        issuer: cleanIssuer,
        year: sanitizeString(String(candidateData.year || itemPreview.extracted.year || ''), 30),
        credentialUrl: sanitizeHttpUrl(candidateData.credentialUrl || itemPreview.extracted.credentialUrl || ''),
        source: sel?.edited ? 'manual' : 'resume_confirmed',
        sourceResumeVersionId: versionRef,
        confirmedAt: now,
      };

      const cKey = this._certKey(cleanCert);
      const existingIdx = nextCerts.findIndex((c) => this._certKey(c) === cKey);
      if (existingIdx !== -1) {
        if ((nextCerts[existingIdx].source || 'manual') === 'manual' && decision !== 'apply_extracted' && decision !== 'replace') {
          continue;
        }
        nextCerts[existingIdx] = { ...nextCerts[existingIdx], ...cleanCert };
        if (itemPreview.status === 'CONFLICT') appliedSummary.conflictsResolved += 1;
      } else {
        nextCerts.push(cleanCert);
        appliedSummary.certificationsAdded += 1;
      }
    }

    // G. Achievements, Spoken Languages, Relevant Domains, and Social Links
    const mergeApprovedStrings = (existing = [], payloadSlice, defaultNew = []) => {
      const base = Array.isArray(existing) ? existing.filter(Boolean) : [];
      const approved = Array.isArray(payloadSlice?.approved)
        ? payloadSlice.approved
        : (payloadSlice === undefined ? defaultNew : []);
      const existingLower = new Set(base.map((s) => s.toLowerCase()));
      let added = 0;
      const merged = [...base];
      for (const raw of approved) {
        const clean = sanitizeString(raw, 300);
        if (clean && !existingLower.has(clean.toLowerCase())) {
          existingLower.add(clean.toLowerCase());
          merged.push(clean);
          added += 1;
        }
      }
      return { merged, added };
    };

    const achMerge = mergeApprovedStrings(profile.achievements, payload.achievements, preview.diff.achievements.newItems);
    const langMerge = mergeApprovedStrings(profile.languages, payload.spokenLanguages, preview.diff.spokenLanguages.newItems);
    const domainMerge = mergeApprovedStrings(profile.relevantDomains, payload.relevantDomains, preview.diff.relevantDomains.newItems);
    appliedSummary.achievementsAdded = achMerge.added;
    appliedSummary.languagesAdded = langMerge.added;
    appliedSummary.domainsAdded = domainMerge.added;

    const nextSocialLinks = profile.socialLinks && profile.socialLinks.toObject
      ? { ...profile.socialLinks.toObject() }
      : { ...(profile.socialLinks || {}) };
    for (const linkKey of ['linkedin', 'github', 'portfolio']) {
      const linkPreview = preview.diff.socialLinks[linkKey];
      if (!linkPreview) continue;
      const linkDecision = payload.socialLinks?.[linkKey]?.decision || linkPreview.defaultDecision;
      if (linkDecision === 'apply_extracted' || linkDecision === 'approve') {
        const cleanUrl = sanitizeHttpUrl(payload.socialLinks?.[linkKey]?.url || linkPreview.extracted);
        if (cleanUrl && cleanUrl !== nextSocialLinks[linkKey]) {
          nextSocialLinks[linkKey] = cleanUrl;
          appliedSummary.linksUpdated += 1;
          if (linkPreview.status === 'CONFLICT') appliedSummary.conflictsResolved += 1;
        }
      }
    }

    // 4. Construct Atomic Profile Update (Strictly NEVER modifying location, name, email, phone, track, targetRole, experienceLevel)
    const nextAppliedIds = [...existingSyncIds, effectiveSyncId].slice(-25);
    const auditRecord = {
      syncId: effectiveSyncId,
      resumeAnalysisId: String(resumeDoc._id),
      versionId: resumeDoc.versionId,
      versionNumber: resumeDoc.versionNumber,
      syncedAt: now,
      actorUserId: identity.supabaseUuid || String(identity.mongoUserId),
      appliedSummary,
      excludedFieldsProtected: ['fullName', 'email', 'phone', 'location'],
    };
    const nextAuditHistory = [
      ...(Array.isArray(profile.resumeSyncState?.auditHistory) ? profile.resumeSyncState.auditHistory : []),
      auditRecord,
    ].slice(-25);

    const mongoUpdate = {
      bio: nextBio,
      professionalSummary: nextProfessionalSummary,
      skills: mergedSkills,
      professionalSkills: mergedSkills,
      skillCategories: nextSkillCategories,
      workExperience: nextWorkExp,
      projects: nextProjects,
      education: nextPrimaryEducation,
      educationHistory: nextEduHistory,
      certifications: nextCerts,
      achievements: achMerge.merged,
      languages: langMerge.merged,
      relevantDomains: domainMerge.merged,
      socialLinks: nextSocialLinks,
      fieldSources: nextFieldSources,
      resumeSyncState: {
        lastSyncedResumeId: String(resumeDoc._id),
        lastSyncedVersionNumber: resumeDoc.versionNumber,
        lastSyncedAt: now,
        pendingReviewVersionId: null,
        appliedSyncIds: nextAppliedIds,
        auditHistory: nextAuditHistory,
      },
    };

    const updatedProfile = await Profile.findOneAndUpdate(
      { userId: identity.mongoUserId },
      { $set: mongoUpdate },
      { new: true, runValidators: true }
    );

    if (!updatedProfile) {
      throw ApiError.internal('Failed to persist synchronized profile update.');
    }

    // 5. Sync non-PII relational fields (bio) to MySQL user_profiles via existing retry mechanism
    let mysqlSyncResult = { success: true, retryCount: 0 };
    if (appliedSummary.summaryUpdated && nextBio) {
      mysqlSyncResult = await profileService._syncToMySqlWithRetry(
        identity.supabaseUuid || identity.mongoUserId,
        { bio: nextBio }
      );
    }

    const syncStatusUpdate = {
      mysqlSynced: mysqlSyncResult.success,
      lastSyncedAt: mysqlSyncResult.success ? now : (updatedProfile.syncStatus?.lastSyncedAt || null),
      syncError: mysqlSyncResult.success ? null : mysqlSyncResult.error,
      retryCount: mysqlSyncResult.retryCount || 0,
    };

    await Profile.updateOne({ _id: updatedProfile._id }, { $set: { syncStatus: syncStatusUpdate } });
    updatedProfile.syncStatus = syncStatusUpdate;

    // 6. Update ResumeAnalysis sync tracking
    const totalAppliedCount =
      (appliedSummary.summaryUpdated ? 1 : 0) +
      appliedSummary.skillsAdded +
      appliedSummary.workExperienceAdded +
      appliedSummary.workExperienceUpdated +
      appliedSummary.projectsAdded +
      appliedSummary.projectsUpdated +
      appliedSummary.educationAdded +
      appliedSummary.educationUpdated +
      appliedSummary.certificationsAdded +
      appliedSummary.achievementsAdded +
      appliedSummary.languagesAdded +
      appliedSummary.domainsAdded +
      appliedSummary.linksUpdated;

    await ResumeAnalysis.updateOne(
      { _id: resumeDoc._id },
      {
        $set: {
          'profileSync.status': totalAppliedCount > 0 ? 'SYNCED' : 'PARTIALLY_SYNCED',
          'profileSync.lastSyncedAt': now,
          'profileSync.lastSyncId': effectiveSyncId,
          'profileSync.lastAppliedSummary': appliedSummary,
          'profileSync.lastError': mysqlSyncResult.success ? null : mysqlSyncResult.error,
        },
        $inc: { 'profileSync.syncCount': 1 },
      }
    );

    // 7. Record MySQL audit_logs entry (best-effort resilient so SQL outage doesn't lose MongoDB state)
    let auditRecordedInMysql = false;
    try {
      await mysqlService.query(
        `INSERT INTO audit_logs (user_id, action, resource_type, resource_id, ip_address, details)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          identity.supabaseUuid || null,
          'RESUME_PROFILE_SYNC',
          'user_profile',
          String(updatedProfile._id),
          reqMeta.ipAddress || null,
          JSON.stringify({
            ...auditRecord,
            mysqlSynced: mysqlSyncResult.success,
          }),
        ]
      );
      auditRecordedInMysql = true;
    } catch (auditErr) {
      logger.warn(`Failed to insert RESUME_PROFILE_SYNC MySQL audit log: ${auditErr.message}`);
    }

    const finalProfileObj = updatedProfile.toObject ? updatedProfile.toObject() : updatedProfile;
    return {
      isDuplicate: false,
      syncId: effectiveSyncId,
      versionId: resumeDoc.versionId,
      versionNumber: resumeDoc.versionNumber,
      profile: finalProfileObj,
      appliedSummary,
      syncStatus: syncStatusUpdate,
      auditRecorded: true,
      auditRecordedInMysql,
    };
  }

  /**
   * Retrieve synchronized status between latest/selected ResumeAnalysis and Candidate Profile.
   */
  async getSyncStatus(userContext, versionId = null) {
    const identity = await this._resolveCandidateContext(userContext);
    const profile = await this._getOrCreateProfile(identity);
    let resumeDoc = null;
    try {
      resumeDoc = await this._resolveOwnedResumeVersion(identity, versionId || 'latest');
    } catch (err) {
      if (err.statusCode === 403) throw err;
    }

    const recentAuditLogs = Array.isArray(profile.resumeSyncState?.auditHistory)
      ? profile.resumeSyncState.auditHistory.slice(-5).reverse()
      : [];

    return {
      hasAnalyzedResume: Boolean(resumeDoc),
      latestResume: resumeDoc
        ? {
            resumeAnalysisId: String(resumeDoc._id),
            versionId: resumeDoc.versionId,
            versionNumber: resumeDoc.versionNumber,
            fileName: resumeDoc.fileName,
            status: resumeDoc.status,
            profileSync: resumeDoc.profileSync || { status: 'PENDING_REVIEW' },
          }
        : null,
      profileSyncState: profile.resumeSyncState || {
        lastSyncedResumeId: null,
        lastSyncedVersionNumber: null,
        lastSyncedAt: null,
      },
      databaseSyncStatus: profile.syncStatus || { mysqlSynced: true },
      recentAuditLogs,
    };
  }
}

module.exports = new ResumeSyncService();
