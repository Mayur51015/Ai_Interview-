/**
 * taxonomy.js — Frontend Professional Taxonomy & Presentation Helpers
 *
 * NOTE: The backend (/api/v1/taxonomy) is the single authoritative source of truth
 * for tracks, experience tiers, job families, and canonical roles.
 * This client module provides cached dynamic fetching, presentation helpers,
 * and resilient fallbacks for offline / disconnected states.
 */

import { taxonomyAPI } from '../api';

export const TRACKS = Object.freeze({
  TECHNICAL: 'TECHNICAL',
  NON_TECHNICAL: 'NON_TECHNICAL',
  UNSPECIFIED: 'UNSPECIFIED',
});

// Presentation-only metadata (badges, icons, fallback labels)
export const PRESENTATION_TIERS = Object.freeze({
  FRESHER: { badge: '0-1 yr', label: 'Fresher / College Graduate' },
  ENTRY_LEVEL: { badge: '1-3 yrs', label: 'Entry-Level Professional' },
  EXPERIENCED: { badge: '3-5 yrs', label: 'Mid-Level Professional' },
  SENIOR: { badge: '5-8 yrs', label: 'Senior Professional' },
  LEADERSHIP: { badge: '8+ yrs', label: 'Lead / Principal / Executive' },
  UNSPECIFIED: { badge: 'General', label: 'Unspecified' },
});

let cachedTaxonomy = null;
let inFlightRequest = null;

/**
 * Dynamically fetches canonical taxonomy from the backend API with in-memory caching.
 * Handles loading, API failures, and empty responses gracefully.
 *
 * @param {boolean} forceRefresh
 * @returns {Promise<{ tracks: Array, experienceLevels: Array, jobFamilies: Array, roles: Array }>}
 */
export async function fetchCanonicalTaxonomy(forceRefresh = false) {
  if (cachedTaxonomy && !forceRefresh) {
    return cachedTaxonomy;
  }
  if (inFlightRequest && !forceRefresh) {
    return inFlightRequest;
  }

  inFlightRequest = (async () => {
    try {
      const response = await taxonomyAPI.getTaxonomy();
      const data = response?.data?.data;
      if (data && Array.isArray(data.roles)) {
        cachedTaxonomy = {
          tracks: Array.isArray(data.tracks) ? data.tracks : [],
          experienceLevels: Array.isArray(data.experienceLevels) ? data.experienceLevels : [],
          jobFamilies: Array.isArray(data.jobFamilies) ? data.jobFamilies : [],
          roles: Array.isArray(data.roles) ? data.roles : [],
        };
        return cachedTaxonomy;
      }
    } catch (err) {
      console.warn('Unable to load authoritative taxonomy from backend, using graceful presentation defaults:', err?.message || err);
    } finally {
      inFlightRequest = null;
    }

    // Return current cache if available, or resilient taxonomy structure
    return (
      cachedTaxonomy || {
        tracks: [
          { id: TRACKS.TECHNICAL, name: 'Technical', description: 'Engineering, software, data, security, and cloud technologies' },
          { id: TRACKS.NON_TECHNICAL, name: 'Non-Technical', description: 'Sales, marketing, HR, finance, business analysis, and operations' },
        ],
        experienceLevels: [
          { id: 'FRESHER', label: 'Fresher / College Graduate', minYears: 0, maxExclusiveYears: 1 },
          { id: 'ENTRY_LEVEL', label: 'Entry-Level Professional', minYears: 1, maxExclusiveYears: 3 },
          { id: 'EXPERIENCED', label: 'Mid-Level Professional', minYears: 3, maxExclusiveYears: 5 },
          { id: 'SENIOR', label: 'Senior Professional', minYears: 5, maxExclusiveYears: 8 },
          { id: 'LEADERSHIP', label: 'Lead / Principal / Executive', minYears: 8, maxExclusiveYears: null },
        ],
        jobFamilies: [],
        roles: [],
      }
    );
  })();

  return inFlightRequest;
}

/**
 * Filter roles by track dynamically from an array of backend-supplied roles
 */
export function filterRolesByTrack(roles = [], track = TRACKS.TECHNICAL) {
  if (!Array.isArray(roles)) return [];
  if (!track || track === TRACKS.UNSPECIFIED) return roles;
  return roles.filter((r) => r.track === track);
}

/**
 * Filter job families by track dynamically
 */
export function filterFamiliesByTrack(jobFamilies = [], track = TRACKS.TECHNICAL) {
  if (!Array.isArray(jobFamilies)) return [];
  if (!track || track === TRACKS.UNSPECIFIED) return jobFamilies;
  return jobFamilies.filter((f) => f.track === track);
}

/**
 * Find a role by ID or Title within a list of roles
 */
export function findRoleByIdOrTitle(roles = [], identifier) {
  if (!Array.isArray(roles) || !identifier) return null;
  const trimmed = identifier.trim().toLowerCase();
  return (
    roles.find(
      (r) => (r.role_id && r.role_id.toLowerCase() === trimmed) || (r.title && r.title.toLowerCase() === trimmed)
    ) || null
  );
}

/**
 * Presentation helper to format experience badge
 */
export function getExperienceBadge(levelId) {
  return PRESENTATION_TIERS[levelId]?.badge || 'General';
}
