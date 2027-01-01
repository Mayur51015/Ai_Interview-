const crypto = require('crypto');
const Profile = require('../models/Profile');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const CandidateSkillProfile = require('../models/CandidateSkillProfile');
const ProjectDefenseSession = require('../models/ProjectDefenseSession');
const StudentOpportunityPreference = require('../models/StudentOpportunityPreference');
const OpportunityMatch = require('../models/OpportunityMatch');
const { canonicalizeSkill, computeTokenJaccard, normalizeLocation } = require('./opportunityAdapters/baseAdapter');

const DEFAULT_WEIGHTS = Object.freeze({
  technicalSkills: 0.3,
  careerRole: 0.2,
  education: 0.15,
  projectRelevance: 0.15,
  experience: 0.1,
  location: 0.05,
  employmentPreference: 0.05,
});

// Adjacent skill families used ONLY for partial-match explanations (never treated as full demonstrated mastery).
const SKILL_FAMILY_MAP = {
  javascript: ['typescript', 'react', 'node.js', 'next.js', 'express.js'],
  typescript: ['javascript', 'react', 'node.js', 'next.js'],
  react: ['javascript', 'typescript', 'next.js', 'html', 'css'],
  'next.js': ['react', 'javascript', 'typescript'],
  'node.js': ['javascript', 'express.js', 'rest apis'],
  'express.js': ['node.js', 'rest apis', 'javascript'],
  'rest apis': ['node.js', 'express.js', 'graphql', 'spring boot'],
  sql: ['postgresql', 'mysql', 'mongodb'],
  postgresql: ['sql', 'mysql'],
  mysql: ['sql', 'postgresql'],
  python: ['pandas', 'numpy', 'scikit-learn', 'pytorch', 'tensorflow'],
  docker: ['kubernetes', 'aws', 'gcp'],
  kubernetes: ['docker', 'aws', 'gcp'],
  aws: ['gcp', 'docker'],
};

const DEGREE_FAMILIES = [
  { key: 'bachelors_cs', patterns: ['b.tech', 'btech', 'b.e', 'be ', 'computer science', 'bca', 'bsc', 'b.sc', 'bachelor'] },
  { key: 'masters_cs', patterns: ['m.tech', 'mtech', 'm.e', 'mca', 'msc', 'm.sc', 'master', 'ms '] },
  { key: 'mba', patterns: ['mba', 'pgdm', 'business administration'] },
  { key: 'phd', patterns: ['phd', 'doctorate'] },
];

const EXPERIENCE_ORDER = {
  fresher: 0,
  entry: 1,
  junior: 2,
  mid: 3,
  senior: 4,
};

function detectDegreeFamilies(values = []) {
  const found = new Set();
  for (const val of values) {
    const lower = String(val || '').toLowerCase();
    for (const fam of DEGREE_FAMILIES) {
      if (fam.patterns.some((p) => lower.includes(p))) {
        found.add(fam.key);
      }
    }
  }
  return found;
}

class OpportunityMatchingService {
  async buildCandidateEvidence(mongoUserId) {
    const [profile, resumeAnalysis, skillProfile, defenseSessions, preferences] = await Promise.all([
      Profile.findOne({ userId: mongoUserId }).lean(),
      ResumeAnalysis.findOne({ userId: mongoUserId, isLatestSuccessful: true }).sort({ createdAt: -1 }).lean(),
      CandidateSkillProfile.findOne({ userId: mongoUserId }).sort({ isLatest: -1, updatedAt: -1 }).lean(),
      ProjectDefenseSession.find({ userId: mongoUserId }).sort({ createdAt: -1 }).limit(15).lean(),
      StudentOpportunityPreference.findOne({ userId: String(mongoUserId) }).lean(),
    ]);

    // Map canonical lowercase skill -> best provenance entry
    const skillEvidence = new Map();
    const recordSkill = (rawSkill, proofLevel, sourceLabel, compMeta = null) => {
      const canonical = canonicalizeSkill(rawSkill);
      if (!canonical) return;
      const key = canonical.toLowerCase();
      const rank = { demonstrated: 3, self_reported: 2, ai_extracted: 1 };
      const existing = skillEvidence.get(key);
      if (!existing || rank[proofLevel] > rank[existing.proofLevel]) {
        skillEvidence.set(key, {
          skill: canonical,
          proofLevel,
          sourceLabel,
          classification: compMeta?.classification || null,
          compositeScore: compMeta?.compositeScore ?? null,
        });
      }
    };

    // 1. Demonstrated / Assessed Skills from CandidateSkillProfile
    const requiresAssessmentSet = new Set();
    for (const comp of skillProfile?.competencies || []) {
      const name = comp.canonicalName || comp.competencyName || comp.normalizedName;
      if (!name) continue;
      if (comp.classification === 'DEMONSTRATED') {
        recordSkill(name, 'demonstrated', 'MaVi Skill Profile (Demonstrated)', comp);
      } else if (comp.classification === 'DEVELOPING' || comp.classification === 'NEEDS_ASSESSMENT') {
        requiresAssessmentSet.add(canonicalizeSkill(name).toLowerCase());
        recordSkill(name, 'self_reported', `MaVi Assessment (${comp.classification})`, comp);
      }
    }

    // 2. Project defense technologies (AI viva discussed)
    const projects = [];
    for (const p of profile?.projects || []) {
      const techs = [
        ...(Array.isArray(p.technologies) ? p.technologies : []),
        ...(Array.isArray(p.techStack) ? p.techStack : []),
        ...(Array.isArray(p.toolsUsed) ? p.toolsUsed : []),
      ];
      const projProofLevel = p.source === 'resume_extracted' ? 'ai_extracted' : 'self_reported';
      projects.push({
        title: p.title || p.name || '',
        description: p.description || '',
        technologies: techs,
        source: p.source === 'resume_extracted' ? 'Resume Sync' : 'Profile',
      });
      for (const tech of techs) {
        recordSkill(
          tech,
          projProofLevel,
          projProofLevel === 'ai_extracted' ? 'Resume-Extracted Project' : 'Candidate Profile Project'
        );
      }
    }
    for (const ds of defenseSessions || []) {
      projects.push({
        title: ds.projectTitle || '',
        description: ds.description || '',
        technologies: Array.isArray(ds.technologies) ? ds.technologies : [],
        source: 'Project Defense',
      });
      for (const tech of ds.technologies || []) {
        recordSkill(tech, 'self_reported', 'Project Defense Session');
      }
    }

    // 3. Manual Profile & Preference Desired Skills
    const fieldSources = profile?.fieldSources || {};
    const skillsSourceLevel = fieldSources.skills === 'resume_extracted' ? 'ai_extracted' : 'self_reported';
    for (const s of profile?.skills || []) {
      recordSkill(s, skillsSourceLevel, skillsSourceLevel === 'ai_extracted' ? 'Resume Extraction' : 'Candidate Profile');
    }
    for (const ps of profile?.professionalSkills || []) {
      const psName = typeof ps === 'string' ? ps : ps?.name;
      const psLvl = ps?.source === 'resume_extracted' ? 'ai_extracted' : 'self_reported';
      recordSkill(psName, psLvl, psLvl === 'ai_extracted' ? 'Resume Extraction' : 'Candidate Profile');
    }
    for (const catKey of ['technical', 'programmingLanguages', 'frameworks', 'tools']) {
      for (const s of profile?.skillCategories?.[catKey] || []) {
        recordSkill(s, 'self_reported', 'Candidate Profile Category');
      }
    }
    for (const dsSkill of preferences?.desiredSkills || []) {
      recordSkill(dsSkill, 'self_reported', 'Opportunity Preferences');
    }

    // 4. Resume Analysis (strictly tagged ai_extracted unless confirmed elsewhere)
    if (resumeAnalysis?.skills) {
      const raSkills = resumeAnalysis.skills;
      const buckets = [
        ...(Array.isArray(raSkills.technical) ? raSkills.technical : []),
        ...(Array.isArray(raSkills.technicalSkills) ? raSkills.technicalSkills : []),
        ...(Array.isArray(raSkills.languages) ? raSkills.languages : []),
        ...(Array.isArray(raSkills.programmingLanguages) ? raSkills.programmingLanguages : []),
        ...(Array.isArray(raSkills.frameworks) ? raSkills.frameworks : []),
        ...(Array.isArray(raSkills.databases) ? raSkills.databases : []),
        ...(Array.isArray(raSkills.cloudAndDevops) ? raSkills.cloudAndDevops : []),
        ...(Array.isArray(raSkills.tools) ? raSkills.tools : []),
        ...(Array.isArray(raSkills) ? raSkills : []),
      ];
      for (const s of buckets) {
        recordSkill(s, 'ai_extracted', 'Resume Analysis (AI-Extracted)');
      }
    }
    for (const rp of resumeAnalysis?.projects || []) {
      projects.push({
        title: rp.title || rp.name || '',
        description: rp.description || '',
        technologies: Array.isArray(rp.technologies) ? rp.technologies : [],
        source: 'Resume',
      });
    }

    // Education & Graduation Years
    const educationEntries = [];
    if (typeof profile?.education === 'string' && profile.education.trim()) {
      educationEntries.push(profile.education);
    } else if (profile?.education && typeof profile.education === 'object') {
      if (profile.education.degree) educationEntries.push(profile.education.degree);
      if (profile.education.institution) educationEntries.push(profile.education.institution);
    }
    for (const ed of profile?.educationHistory || []) {
      if (ed.degree) educationEntries.push(ed.degree);
      if (ed.fieldOfStudy) educationEntries.push(ed.fieldOfStudy);
    }
    for (const ed of resumeAnalysis?.education || []) {
      if (ed.degree) educationEntries.push(ed.degree);
    }
    if (preferences?.highestEducation) {
      educationEntries.push(preferences.highestEducation);
    }

    const gradYears = new Set();
    if (preferences?.graduationYear) gradYears.add(Number(preferences.graduationYear));
    if (profile?.education?.graduationYear) gradYears.add(Number(profile.education.graduationYear));
    for (const ed of profile?.educationHistory || []) {
      if (ed.graduationYear) gradYears.add(Number(ed.graduationYear));
    }

    // Target roles / tracks
    const preferredRoles = [
      ...(preferences?.preferredRoles || []),
      ...(profile?.targetRole ? [profile.targetRole] : []),
    ].filter(Boolean);
    const preferredTracks = [
      ...(preferences?.preferredTracks || []),
      ...(profile?.careerTrack ? [profile.careerTrack] : []),
    ].filter(Boolean);

    const yearsOfExperience =
      typeof profile?.yearsOfExperience === 'number' && !Number.isNaN(profile.yearsOfExperience)
        ? profile.yearsOfExperience
        : null;

    const evidenceSummary = {
      mongoUserId: String(mongoUserId),
      skillEvidence,
      requiresAssessmentSet,
      projects,
      educationEntries,
      degreeFamilies: detectDegreeFamilies(educationEntries),
      graduationYears: Array.from(gradYears),
      preferredRoles,
      preferredTracks,
      preferredLocations: (preferences?.preferredLocations || []).filter(Boolean),
      preferredWorkModes: (preferences?.workModes || []).filter(Boolean),
      preferredOpportunityTypes:
        preferences?.preferredOpportunityTypes?.length > 0
          ? preferences.preferredOpportunityTypes
          : ['job', 'internship'],
      preferredExperienceLevel: preferences?.preferredExperienceLevel || 'any',
      yearsOfExperience,
      profileExperienceLevel: profile?.experienceLevel || '',
      hasResume: Boolean(resumeAnalysis),
      hasSkillProfile: Boolean(skillProfile),
      notInterestedEntries: preferences?.notInterestedEntries || [],
    };

    const hashInput = JSON.stringify({
      skills: Array.from(skillEvidence.keys()).sort(),
      reqAssess: Array.from(requiresAssessmentSet).sort(),
      roles: preferredRoles.sort(),
      locs: evidenceSummary.preferredLocations.sort(),
      modes: evidenceSummary.preferredWorkModes.sort(),
      types: evidenceSummary.preferredOpportunityTypes.sort(),
      edu: educationEntries.sort(),
      grad: evidenceSummary.graduationYears.sort(),
      exp: yearsOfExperience,
      projCount: projects.length,
    });
    evidenceSummary.snapshotHash = crypto.createHash('sha1').update(hashInput).digest('hex');

    return evidenceSummary;
  }

  evaluateOpportunity(opportunity, evidence, weights = DEFAULT_WEIGHTS) {
    const oppSkills = Array.from(new Set([...(opportunity.requiredSkills || [])].map(canonicalizeSkill).filter(Boolean)));
    const oppPreferredSkills = Array.from(
      new Set([...(opportunity.preferredSkills || [])].map(canonicalizeSkill).filter(Boolean))
    );

    const matchedSkills = [];
    const missingRequiredSkills = [];
    const partiallyMatchingSkills = [];
    const skillsRequiringImprovement = [];
    const projectAlignedSkills = [];

    const candidateProjectTechs = new Set(
      evidence.projects.flatMap((p) => (p.technologies || []).map((t) => canonicalizeSkill(t).toLowerCase()))
    );

    const candidateSkillKeys = Array.from(evidence.skillEvidence.keys());

    for (const reqSkill of oppSkills) {
      const key = reqSkill.toLowerCase();
      const ev = evidence.skillEvidence.get(key);
      if (ev) {
        if (evidence.requiresAssessmentSet.has(key) || (typeof ev.compositeScore === 'number' && ev.compositeScore < 6)) {
          skillsRequiringImprovement.push({
            skill: ev.skill,
            statusLabel: 'Requires Assessment / Improvement',
            sourceLabel: ev.sourceLabel,
          });
        }
        matchedSkills.push({
          skill: ev.skill,
          proofLevel: ev.proofLevel,
          sourceLabel: ev.sourceLabel,
        });
        if (candidateProjectTechs.has(key)) {
          projectAlignedSkills.push(ev.skill);
        }
      } else {
        // Check adjacent / partial family relationship
        const related = SKILL_FAMILY_MAP[key] || [];
        const partialHit = related.find((r) => candidateSkillKeys.includes(r));
        if (partialHit) {
          const hitEv = evidence.skillEvidence.get(partialHit);
          partiallyMatchingSkills.push({
            requiredSkill: reqSkill,
            relatedCandidateSkill: hitEv?.skill || partialHit,
            reason: `Related background in ${hitEv?.skill || partialHit}; ${reqSkill} itself is not yet demonstrated.`,
          });
        }
        missingRequiredSkills.push(reqSkill);
      }
    }

    const missingPreferredSkills = oppPreferredSkills.filter((ps) => !evidence.skillEvidence.has(ps.toLowerCase()));

    // 1. Technical Skills Factor (30%)
    const factorScores = {
      technicalSkills: { weight: weights.technicalSkills, score: null, available: false, explanation: '', evidenceSource: '' },
      careerRole: { weight: weights.careerRole, score: null, available: false, explanation: '', evidenceSource: '' },
      education: { weight: weights.education, score: null, available: false, explanation: '', evidenceSource: '' },
      projectRelevance: { weight: weights.projectRelevance, score: null, available: false, explanation: '', evidenceSource: '' },
      experience: { weight: weights.experience, score: null, available: false, explanation: '', evidenceSource: '' },
      location: { weight: weights.location, score: null, available: false, explanation: '', evidenceSource: '' },
      employmentPreference: { weight: weights.employmentPreference, score: null, available: false, explanation: '', evidenceSource: '' },
    };

    if (oppSkills.length > 0 && evidence.skillEvidence.size > 0) {
      let earned = 0;
      for (const reqSkill of oppSkills) {
        const key = reqSkill.toLowerCase();
        if (evidence.skillEvidence.has(key)) {
          const ev = evidence.skillEvidence.get(key);
          earned += ev.proofLevel === 'demonstrated' ? 1.0 : ev.proofLevel === 'self_reported' ? 0.9 : 0.85;
        } else if (partiallyMatchingSkills.some((p) => p.requiredSkill.toLowerCase() === key)) {
          earned += 0.4;
        }
      }
      const prefHits = oppPreferredSkills.filter((ps) => evidence.skillEvidence.has(ps.toLowerCase())).length;
      const basePct = (earned / oppSkills.length) * 90 + (oppPreferredSkills.length > 0 ? (prefHits / oppPreferredSkills.length) * 10 : 10);
      factorScores.technicalSkills = {
        weight: weights.technicalSkills,
        score: Math.min(100, Math.round(basePct)),
        available: true,
        explanation: `${matchedSkills.length}/${oppSkills.length} required skills align with your profile/resume (${partiallyMatchingSkills.length} adjacent).`,
        evidenceSource: matchedSkills.map((m) => m.sourceLabel).slice(0, 2).join(', ') || 'Profile & Resume',
      };
    } else if (evidence.skillEvidence.size === 0) {
      factorScores.technicalSkills.explanation = 'Add skills or upload your resume to calculate technical skill alignment.';
    } else {
      factorScores.technicalSkills.explanation = 'Opportunity did not specify structured skill tags.';
    }

    // 2. Career Role Alignment (20%)
    if (evidence.preferredRoles.length > 0) {
      let bestRoleSim = 0;
      const oppTitleLower = String(opportunity.title || '').toLowerCase();
      for (const r of evidence.preferredRoles) {
        const rLower = r.toLowerCase();
        if (oppTitleLower.includes(rLower) || rLower.includes(oppTitleLower)) {
          bestRoleSim = 1;
          break;
        }
        bestRoleSim = Math.max(bestRoleSim, computeTokenJaccard(opportunity.title, r));
      }
      // Also check career track match
      const trackMatch =
        opportunity.canonicalTrack &&
        evidence.preferredTracks.some((t) => {
          const tl = String(t).toLowerCase();
          return (opportunity.canonicalTrack === 'tech' && tl.includes('tech') && !tl.includes('non')) ||
            (opportunity.canonicalTrack === 'non_tech' && tl.includes('non'));
        });
      const roleScore = Math.min(100, Math.round(bestRoleSim * 85 + (trackMatch ? 25 : 0)));
      factorScores.careerRole = {
        weight: weights.careerRole,
        score: roleScore,
        available: true,
        explanation: roleScore >= 60 ? `Matches target role direction (${evidence.preferredRoles[0]}).` : `Partial alignment with ${evidence.preferredRoles[0]}.`,
        evidenceSource: 'Profile Target Role & Preferences',
      };
    } else {
      factorScores.careerRole.explanation = 'Set your preferred roles or target role to enable role alignment scoring.';
    }

    // 3. Education Alignment (15%)
    const oppDegrees = opportunity.eligibleDegrees || opportunity.requiredQualifications || [];
    if (oppDegrees.length > 0 && evidence.educationEntries.length > 0) {
      const oppDegFam = detectDegreeFamilies(oppDegrees);
      let eduScore = 50;
      if (oppDegFam.size > 0 && evidence.degreeFamilies.size > 0) {
        const overlap = Array.from(oppDegFam).some((f) => evidence.degreeFamilies.has(f));
        eduScore = overlap ? 100 : 35;
      } else {
        const sim = computeTokenJaccard(oppDegrees.join(' '), evidence.educationEntries.join(' '));
        eduScore = Math.round(Math.min(100, 40 + sim * 60));
      }
      factorScores.education = {
        weight: weights.education,
        score: eduScore,
        available: true,
        explanation: eduScore >= 70 ? 'Academic qualification aligns with listing requirements.' : 'Qualification differs from preferred degree criteria.',
        evidenceSource: 'Academic Profile / Preferences',
      };
    } else {
      factorScores.education.explanation =
        oppDegrees.length === 0
          ? 'No formal degree preference listed.'
          : 'Complete your education details to evaluate academic alignment.';
    }

    // 4. Project Relevance (15%)
    if (evidence.projects.length > 0) {
      const oppCorpus = `${opportunity.title} ${opportunity.description || ''} ${oppSkills.join(' ')}`;
      let bestProjScore = 0;
      let bestProjTitle = '';
      for (const proj of evidence.projects) {
        const projText = `${proj.title} ${proj.description} ${(proj.technologies || []).join(' ')}`;
        const techOverlap =
          oppSkills.length > 0
            ? (proj.technologies || []).filter((t) => oppSkills.some((os) => os.toLowerCase() === canonicalizeSkill(t).toLowerCase())).length /
              oppSkills.length
            : 0;
        const sim = computeTokenJaccard(oppCorpus, projText);
        const combined = Math.min(100, Math.round(sim * 70 + techOverlap * 60));
        if (combined > bestProjScore) {
          bestProjScore = combined;
          bestProjTitle = proj.title;
        }
      }
      factorScores.projectRelevance = {
        weight: weights.projectRelevance,
        score: bestProjScore,
        available: true,
        explanation:
          bestProjScore >= 50
            ? `Your project "${bestProjTitle || 'portfolio project'}" uses relevant stack/domain concepts.`
            : 'Projects show limited direct overlap with this role description.',
        evidenceSource: 'Profile & Project Defense Records',
      };
    } else {
      factorScores.projectRelevance.explanation = 'Add projects to evaluate hands-on project relevance.';
    }

    // 5. Experience Alignment (10%)
    const oppExpLevel = opportunity.experienceLevel;
    const candPrefExp = evidence.preferredExperienceLevel;
    if (evidence.yearsOfExperience !== null || (oppExpLevel && oppExpLevel !== 'unspecified')) {
      let expScore = null;
      let expMsg = '';
      if (evidence.yearsOfExperience !== null && (opportunity.minExperienceYears !== null || opportunity.maxExperienceYears !== null)) {
        const minY = opportunity.minExperienceYears ?? 0;
        const maxY = opportunity.maxExperienceYears ?? 99;
        if (evidence.yearsOfExperience >= minY && evidence.yearsOfExperience <= maxY) {
          expScore = 100;
          expMsg = `${evidence.yearsOfExperience} yrs experience falls within required ${minY}-${maxY === 99 ? '+' : maxY} yrs.`;
        } else if (evidence.yearsOfExperience < minY) {
          expScore = Math.max(20, 100 - (minY - evidence.yearsOfExperience) * 30);
          expMsg = `Requires ${minY}+ yrs; profile shows ${evidence.yearsOfExperience} yrs.`;
        } else {
          expScore = 70;
          expMsg = `You meet minimum experience requirements (${evidence.yearsOfExperience} yrs).`;
        }
      } else if (oppExpLevel && oppExpLevel !== 'unspecified' && candPrefExp && candPrefExp !== 'any') {
        const diff = Math.abs((EXPERIENCE_ORDER[oppExpLevel] ?? 1) - (EXPERIENCE_ORDER[candPrefExp] ?? 1));
        expScore = diff === 0 ? 100 : diff === 1 ? 75 : 40;
        expMsg = `Listing targets ${oppExpLevel} level (your preference: ${candPrefExp}).`;
      }
      if (expScore !== null) {
        factorScores.experience = {
          weight: weights.experience,
          score: expScore,
          available: true,
          explanation: expMsg,
          evidenceSource: 'Profile Experience',
        };
      }
    }

    // 6. Location & Work Mode Preference (5%)
    if (evidence.preferredLocations.length > 0 || evidence.preferredWorkModes.length > 0) {
      let locScore = 50;
      const oppLoc = normalizeLocation(opportunity.location);
      const locMatched =
        opportunity.workMode === 'remote' ||
        evidence.preferredLocations.some((pl) => oppLoc.includes(normalizeLocation(pl)) || normalizeLocation(pl).includes(oppLoc));
      const modeMatched =
        evidence.preferredWorkModes.length === 0 ||
        opportunity.workMode === 'unspecified' ||
        evidence.preferredWorkModes.includes(opportunity.workMode);

      if (locMatched && modeMatched) locScore = 100;
      else if (locMatched || modeMatched) locScore = 75;
      else locScore = 30;

      factorScores.location = {
        weight: weights.location,
        score: locScore,
        available: true,
        explanation: locMatched ? `Matches location/work-mode (${opportunity.location} · ${opportunity.workMode}).` : `Listed at ${opportunity.location} (${opportunity.workMode}).`,
        evidenceSource: 'Opportunity Preferences',
      };
    }

    // 7. Employment Type Preference (5%)
    if (evidence.preferredOpportunityTypes.length > 0) {
      const typeMatched = evidence.preferredOpportunityTypes.includes(opportunity.opportunityType);
      factorScores.employmentPreference = {
        weight: weights.employmentPreference,
        score: typeMatched ? 100 : 25,
        available: true,
        explanation: typeMatched
          ? `Matches preferred ${opportunity.opportunityType} track.`
          : `Opportunity is a ${opportunity.opportunityType}, outside your selected preference.`,
        evidenceSource: 'Opportunity Preferences',
      };
    }

    // Normalize overall weighted score over available factors ONLY
    let availableWeightSum = 0;
    let rawWeightedSum = 0;
    for (const f of Object.values(factorScores)) {
      if (f.available && typeof f.score === 'number') {
        availableWeightSum += f.weight;
        rawWeightedSum += f.score * f.weight;
      }
    }
    const overallScore = availableWeightSum > 0 ? Math.min(100, Math.max(0, Math.round(rawWeightedSum / availableWeightSum))) : 0;

    // Separate Mandatory Eligibility Checks (NEVER hidden behind a high score)
    const eligibilityChecks = [];

    // Check 1: Required Degree
    const mandatoryDegrees =
      opportunity.eligibilityRules?.requiredDegrees?.length > 0
        ? opportunity.eligibilityRules.requiredDegrees
        : opportunity.eligibleDegrees || [];
    if (mandatoryDegrees.length > 0) {
      if (evidence.educationEntries.length === 0) {
        eligibilityChecks.push({
          criterion: 'Academic Qualification',
          status: 'missing_info',
          message: `Requires ${mandatoryDegrees.join(' / ')} — add your degree in Profile/Preferences to confirm.`,
        });
      } else {
        const reqFams = detectDegreeFamilies(mandatoryDegrees);
        const met =
          (reqFams.size > 0 && Array.from(reqFams).some((f) => evidence.degreeFamilies.has(f))) ||
          mandatoryDegrees.some((md) =>
            evidence.educationEntries.some((ee) => ee.toLowerCase().includes(md.toLowerCase()) || md.toLowerCase().includes(ee.toLowerCase()))
          );
        eligibilityChecks.push({
          criterion: 'Academic Qualification',
          status: met ? 'met' : 'not_met',
          message: met
            ? `Satisfies degree requirement (${mandatoryDegrees.join(', ')}).`
            : `Requires ${mandatoryDegrees.join(' / ')}; recorded education (${evidence.educationEntries[0]}) may not qualify.`,
        });
      }
    }

    // Check 2: Graduation Year
    const allowedYears =
      opportunity.eligibilityRules?.allowedGraduationYears?.length > 0
        ? opportunity.eligibilityRules.allowedGraduationYears
        : opportunity.eligibleGraduationYears || [];
    if (allowedYears.length > 0) {
      if (evidence.graduationYears.length === 0) {
        eligibilityChecks.push({
          criterion: 'Graduation Year',
          status: 'missing_info',
          message: `Restricted to cohort(s) ${allowedYears.join(', ')} — specify graduation year to verify.`,
        });
      } else {
        const yearMet = evidence.graduationYears.some((y) => allowedYears.includes(y));
        eligibilityChecks.push({
          criterion: 'Graduation Year',
          status: yearMet ? 'met' : 'not_met',
          message: yearMet
            ? `Graduation year (${evidence.graduationYears.join(', ')}) is eligible.`
            : `Requires graduation year ${allowedYears.join(' or ')}; recorded year is ${evidence.graduationYears.join(', ')}.`,
        });
      }
    }

    // Check 3: Minimum / Maximum Experience
    const minReqExp = opportunity.eligibilityRules?.minExperienceYears ?? opportunity.minExperienceYears;
    const maxReqExp = opportunity.eligibilityRules?.maxExperienceYears ?? opportunity.maxExperienceYears;
    if ((typeof minReqExp === 'number' && minReqExp > 0) || (typeof maxReqExp === 'number' && maxReqExp >= 0)) {
      if (evidence.yearsOfExperience === null) {
        eligibilityChecks.push({
          criterion: 'Experience Requirement',
          status: 'missing_info',
          message: `Requires ${minReqExp ?? 0}${maxReqExp !== null ? `-${maxReqExp}` : '+'} yrs experience — add years of experience in Profile.`,
        });
      } else {
        const belowMin = typeof minReqExp === 'number' && evidence.yearsOfExperience < minReqExp;
        const aboveMax = typeof maxReqExp === 'number' && evidence.yearsOfExperience > maxReqExp;
        eligibilityChecks.push({
          criterion: 'Experience Requirement',
          status: belowMin || aboveMax ? 'not_met' : 'met',
          message: belowMin
            ? `Requires at least ${minReqExp} yrs experience; profile records ${evidence.yearsOfExperience} yrs.`
            : aboveMax
            ? `Targeted up to ${maxReqExp} yrs experience; profile records ${evidence.yearsOfExperience} yrs.`
            : `Experience (${evidence.yearsOfExperience} yrs) meets requirement.`,
        });
      }
    }

    // Check 4: Mandatory Specific Skills
    const mandatorySkills = opportunity.eligibilityRules?.requiredMandatorySkills || [];
    if (mandatorySkills.length > 0) {
      if (evidence.skillEvidence.size === 0) {
        eligibilityChecks.push({
          criterion: 'Mandatory Core Skills',
          status: 'missing_info',
          message: `Requires ${mandatorySkills.join(', ')} — update your skills or resume to check eligibility.`,
        });
      } else {
        const unmet = mandatorySkills.filter((ms) => !evidence.skillEvidence.has(canonicalizeSkill(ms).toLowerCase()));
        eligibilityChecks.push({
          criterion: 'Mandatory Core Skills',
          status: unmet.length === 0 ? 'met' : 'missing_info',
          message:
            unmet.length === 0
              ? 'All mandatory core skills appear in your profile/resume.'
              : `Unconfirmed mandatory skills: ${unmet.join(', ')} (not yet documented in profile).`,
        });
      }
    }

    let eligibilityStatus = 'eligible';
    if (eligibilityChecks.some((c) => c.status === 'not_met')) {
      eligibilityStatus = 'not_eligible';
    } else if (eligibilityChecks.some((c) => c.status === 'missing_info')) {
      eligibilityStatus = 'potentially_eligible_missing_info';
    } else if (eligibilityChecks.length === 0) {
      eligibilityChecks.push({
        criterion: 'Baseline Eligibility',
        status: 'met',
        message: 'No restrictive degree, cohort, or experience gates specified by listing.',
      });
    }

    // Construct human-readable explanation reasons
    const reasons = [];
    if (matchedSkills.length > 0) {
      const top = matchedSkills.slice(0, 3).map((m) => m.skill).join(', ');
      reasons.push(`Strong skill alignment with ${top}`);
    }
    if (factorScores.projectRelevance.available && factorScores.projectRelevance.score >= 50) {
      reasons.push(factorScores.projectRelevance.explanation);
    }
    if (factorScores.location.available && factorScores.location.score >= 75) {
      reasons.push(factorScores.location.explanation);
    }
    if (eligibilityStatus === 'eligible') {
      reasons.push('Mandatory eligibility checks appear satisfied');
    } else if (eligibilityStatus === 'potentially_eligible_missing_info') {
      reasons.push('Potentially eligible — complete missing profile/education fields to verify eligibility');
    } else {
      reasons.push('Does not meet one or more mandatory eligibility criteria listed by employer');
    }
    if (missingRequiredSkills.length > 0) {
      reasons.push(`Skills not yet demonstrated for this role: ${missingRequiredSkills.slice(0, 3).join(', ')}`);
    }

    // Build Skill Gap Report (Phase 9) without inventing unverified courses
    const learningRecommendations = missingRequiredSkills.slice(0, 5).map((gapSkill, idx) => ({
      skill: gapSkill,
      priority: idx < 2 ? 'High Priority' : 'Recommended',
      learningObjective: `Demonstrate applied competency in ${gapSkill} relevant to ${opportunity.title}.`,
      practicalExercise: `Build a small, testable module using ${gapSkill} or run a targeted ${opportunity.title} mock interview focusing on ${gapSkill}.`,
      maviModules: [
        { label: 'Practice in Microlearning Planner', route: `/learning?skill=${encodeURIComponent(gapSkill)}` },
        { label: 'Generate Role Interview Blueprint', route: `/blueprints?opportunityId=${opportunity._id}` },
      ],
    }));

    return {
      overallScore,
      availableWeightSum: Number(availableWeightSum.toFixed(2)),
      factorScores,
      eligibility: {
        status: eligibilityStatus,
        checks: eligibilityChecks,
      },
      skillComparison: {
        matchedSkills,
        missingRequiredSkills,
        missingPreferredSkills,
        partiallyMatchingSkills,
        skillsRequiringImprovement,
        projectAlignedSkills,
        learningRecommendations,
      },
      reasons,
    };
  }

  async scoreOpportunitiesForUser(mongoUserId, opportunities = []) {
    const evidence = await this.buildCandidateEvidence(mongoUserId);
    const oppIds = opportunities.map((o) => o._id);
    const cachedDocs = await OpportunityMatch.find({
      userId: String(mongoUserId),
      opportunityId: { $in: oppIds },
      profileSnapshotHash: evidence.snapshotHash,
    }).lean();

    const cacheMap = new Map(cachedDocs.map((d) => [String(d.opportunityId), d]));
    const results = new Map();
    const bulkOps = [];

    for (const opp of opportunities) {
      const idStr = String(opp._id);
      const cached = cacheMap.get(idStr);
      if (cached && new Date(cached.computedAt).getTime() >= new Date(opp.updatedAt || opp.postedAt || 0).getTime()) {
        // Compute volatile fields (partiallyMatchingSkills, skillsRequiringImprovement, learningRecommendations) cheaply
        const liveEval = this.evaluateOpportunity(opp, evidence);
        results.set(idStr, liveEval);
        continue;
      }

      const evaluation = this.evaluateOpportunity(opp, evidence);
      results.set(idStr, evaluation);

      bulkOps.push({
        updateOne: {
          filter: { userId: String(mongoUserId), opportunityId: opp._id },
          update: {
            $set: {
              overallScore: evaluation.overallScore,
              availableWeightSum: evaluation.availableWeightSum,
              factorScores: evaluation.factorScores,
              eligibility: evaluation.eligibility,
              skillComparison: {
                matchedSkills: evaluation.skillComparison.matchedSkills,
                missingRequiredSkills: evaluation.skillComparison.missingRequiredSkills,
                missingPreferredSkills: evaluation.skillComparison.missingPreferredSkills,
                projectAlignedSkills: evaluation.skillComparison.projectAlignedSkills,
              },
              reasons: evaluation.reasons,
              profileSnapshotHash: evidence.snapshotHash,
              computedAt: new Date(),
            },
          },
          upsert: true,
        },
      });
    }

    if (bulkOps.length > 0) {
      await OpportunityMatch.bulkWrite(bulkOps, { ordered: false }).catch(() => {});
    }

    return { evidence, matchesMap: results };
  }
}

module.exports = new OpportunityMatchingService();
module.exports.OpportunityMatchingService = OpportunityMatchingService;
module.exports.DEFAULT_WEIGHTS = DEFAULT_WEIGHTS;
