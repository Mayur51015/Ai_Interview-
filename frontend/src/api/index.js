import api from './axios';

export const authAPI = {
  register: (data) => api.post('/auth/register', data),
  login: (data) => api.post('/auth/login', data),
  logout: () => api.post('/auth/logout'),
  getMe: (token) => api.get('/auth/me', token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
  refresh: (refreshToken) => api.post('/auth/refresh', { refreshToken }),
};

export const interviewAPI = {
  start: (data) => api.post('/interviews/start', data, { timeout: 60000 }),
  getActive: () => api.get('/interviews/active'),
  submitAnswer: (id, data) => {
    if (!id || id === 'undefined' || id === 'null') return Promise.reject(new Error('Valid interview ID is required'));
    return api.post(`/interviews/${encodeURIComponent(id)}/answer`, data, { timeout: 60000 });
  },
  complete: (id) => {
    if (!id || id === 'undefined' || id === 'null') return Promise.reject(new Error('Valid interview ID is required'));
    return api.post(`/interviews/${encodeURIComponent(id)}/complete`, {}, { timeout: 60000 });
  },
  cancel: (id) => {
    if (!id || id === 'undefined' || id === 'null') return Promise.reject(new Error('Valid interview ID is required'));
    return api.post(`/interviews/${encodeURIComponent(id)}/cancel`);
  },
  list: (params) => api.get('/interviews', { params }),
  get: (id) => {
    if (!id || id === 'undefined' || id === 'null') return Promise.reject(new Error('Valid interview ID is required'));
    return api.get(`/interviews/${encodeURIComponent(id)}`);
  },
  getReport: (id) => {
    if (!id || id === 'undefined' || id === 'null') return Promise.reject(new Error('Valid interview ID is required'));
    return api.get(`/interviews/${encodeURIComponent(id)}/report`);
  },
  getResponses: (id) => {
    if (!id || id === 'undefined' || id === 'null') return Promise.reject(new Error('Valid interview ID is required'));
    return api.get(`/interviews/${encodeURIComponent(id)}/responses`);
  },
};

export const interviewConfigAPI = {
  list: (params) => api.get('/interview-configurations', { params }),
  getRecommended: () => api.get('/interview-configurations/recommended'),
  getById: (id) => api.get(`/interview-configurations/${encodeURIComponent(id)}`),
  validate: (data) => api.post('/interview-configurations/validate', data),
};

export const progressAPI = {
  getDashboard: () => api.get('/progress/dashboard'),
  getTrends: (limit) => api.get('/progress/trends', { params: { limit } }),
  getCategories: () => api.get('/progress/categories'),
  getStreak: () => api.get('/progress/streak'),
};

export const communityAPI = {
  listPosts: (params) => api.get('/community/posts', { params }),
  getPost: (id) => api.get(`/community/posts/${id}`),
  createPost: (data) => api.post('/community/posts', data),
  updatePost: (id, data) => api.put(`/community/posts/${id}`, data),
  deletePost: (id) => api.delete(`/community/posts/${id}`),
  toggleLike: (id) => api.post(`/community/posts/${id}/like`),
  getComments: (id, params) => api.get(`/community/posts/${id}/comments`, { params }),
  addComment: (id, data) => api.post(`/community/posts/${id}/comments`, data),
  deleteComment: (postId, commentId) => api.delete(`/community/posts/${postId}/comments/${commentId}`),
  getUserPosts: (userId, params) => api.get(`/community/users/${userId}/posts`, { params }),
};

export const profileAPI = {
  getMyProfile: () => api.get('/profiles/me'),
  getPublicProfile: (userId) => api.get(`/profiles/${userId}`),
  updateProfile: (data) => api.put('/profiles/me', data),
  completeOnboarding: (data) => api.post('/profiles/onboarding', data),
  reconcileSync: () => api.post('/profiles/me/reconcile-sync'),
};

export const taxonomyAPI = {
  getTaxonomy: () => api.get('/taxonomy'),
  getRecommendations: (params) => api.get('/taxonomy/recommendations', { params }),
  getTracks: () => api.get('/taxonomy/tracks'),
  getExperienceLevels: () => api.get('/taxonomy/experience-levels'),
  getJobFamilies: (params) => api.get('/taxonomy/job-families', { params }),
  getRoles: (params) => api.get('/taxonomy/roles', { params }),
  getRoleById: (roleId) => api.get(`/taxonomy/roles/${roleId}`),
};

export const settingsAPI = {
  getSettings: () => api.get('/users/settings'),
  updateSettings: (data) => api.patch('/users/settings', data),
  updateAccount: (data) => api.put('/users/account', data),
  changePassword: (data) => api.post('/users/change-password', data),
  exportData: () => api.post('/users/export-data'),
  deleteAccount: (data) => api.delete('/users/account', { data }),
};

export const resumeAPI = {
  upload: (formData) => api.post('/resume/upload', formData),
  getLatest: () => api.get('/resume/latest'),
  getVersions: () => api.get('/resume/versions'),
  getVersion: (versionId) => api.get(`/resume/versions/${encodeURIComponent(versionId)}`),
  retryVersion: (versionId) => api.post(`/resume/versions/${encodeURIComponent(versionId)}/retry`),
  compareVersions: (data) => api.post('/resume/compare', data),
  matchJD: (data) => api.post('/resume/match-jd', data),
  getTailoredQuestions: (data) => api.post('/resume/tailored-questions', data),
  generateQuestions: (payload) => api.post('/resume/questions', payload),
  getSkillGap: (skills) => api.post('/resume/gap-analysis', { skills }),
  getExtracted: (versionId = 'latest') => api.get(`/resume/versions/${encodeURIComponent(versionId)}/extracted`),
  previewProfileSync: (versionId = 'latest') =>
    api.get(
      versionId && versionId !== 'latest'
        ? `/resume/versions/${encodeURIComponent(versionId)}/profile-sync-preview`
        : '/resume/latest/profile-sync-preview'
    ),
  confirmProfileSync: (versionId = 'latest', data = {}) =>
    api.post(
      versionId && versionId !== 'latest'
        ? `/resume/versions/${encodeURIComponent(versionId)}/profile-sync`
        : '/resume/latest/profile-sync',
      data
    ),
  getSyncStatus: (versionId = null) =>
    api.get('/resume/profile-sync/status', versionId ? { params: { versionId } } : undefined),
};

export const filesAPI = {
  upload: (bucket, formData) => api.post(`/files/upload/${bucket}`, formData),
  getAccessUrl: (fileId) => api.get(`/files/${fileId}/access`),
  deleteFile: (fileId) => api.delete(`/files/${fileId}`),
  listMine: (bucket) => api.get('/files/mine', { params: { bucket } }),
};

export const hrAPI = {
  createSession: (data) => api.post('/hr/session', data),
  startSession: (sessionId) => {
    if (!sessionId || sessionId === 'undefined' || sessionId === 'null') {
      return Promise.reject(new Error('Valid session ID is required'));
    }
    return api.post(`/hr/session/${encodeURIComponent(sessionId)}/start`);
  },
  submitAnswer: (sessionId, data) => {
    if (!sessionId || sessionId === 'undefined' || sessionId === 'null') {
      return Promise.reject(new Error('Valid session ID is required'));
    }
    return api.post(`/hr/session/${encodeURIComponent(sessionId)}/answer`, data);
  },
  completeSession: (sessionId) => {
    if (!sessionId || sessionId === 'undefined' || sessionId === 'null') {
      return Promise.reject(new Error('Valid session ID is required'));
    }
    return api.post(`/hr/session/${encodeURIComponent(sessionId)}/complete`);
  },
  getSession: (sessionId) => {
    if (!sessionId || sessionId === 'undefined' || sessionId === 'null') {
      return Promise.reject(new Error('Valid session ID is required'));
    }
    return api.get(`/hr/session/${encodeURIComponent(sessionId)}`);
  },
  getHistory: (params) => api.get('/hr/history', { params }),
};

export const recruiterAPI = {
  apply: (data) => api.post('/recruiter/apply', data),
  getProfile: () => api.get('/recruiter/profile'),
  updateProfile: (data) => api.put('/recruiter/profile', data),
  setAvailability: (status) => api.post('/recruiter/availability', { status }),
  heartbeat: () => api.post('/recruiter/heartbeat'),
  getPipeline: (params) => api.get('/recruiter/pipeline', { params }),
  listVerified: () => api.get('/recruiter/verified'),
  getStats: () => api.get('/recruiter/stats'),
  getScheduledInterviews: () => api.get('/recruiter/interviews/scheduled'),
  getRecentActivity: () => api.get('/recruiter/activity'),
  updateCandidateStage: (candidateId, stage) => api.post(`/recruiter/candidates/${candidateId}/stage`, { stage }),
  scheduleInterview: (candidateId, data) => api.post(`/recruiter/candidates/${candidateId}/schedule`, data),
};

export const liveConnectAPI = {
  createRequest: (data) => api.post('/live-connect/request', data),
  getRequestStatus: (requestId) => api.get(`/live-connect/request/${requestId}`),
  cancelRequest: (requestId) => api.post(`/live-connect/request/${requestId}/cancel`),
  getMyRequests: () => api.get('/live-connect/my-requests'),
  getActiveOffer: () => api.get('/live-connect/offers/active'),
  respondToOffer: (assignmentId, data) => api.post(`/live-connect/offers/${assignmentId}/respond`, data),
};

export const adminAPI = {
  listRecruiters: (params) => api.get('/admin/recruiters', { params }),
  verifyRecruiter: (userId, data) => api.patch(`/admin/recruiters/${userId}/verify`, data),
  listUsers: (params) => api.get('/admin/users', { params }),
  setUserStatus: (userId, status) => api.patch(`/admin/users/${userId}/status`, { status }),
  getStats: () => api.get('/admin/stats'),
  listInterviews: (params) => api.get('/admin/interviews', { params }),
  getAnalytics: () => api.get('/admin/analytics'),
  getSystemHealth: () => api.get('/admin/health'),
  getSettings: () => api.get('/admin/settings'),
  getAuditLogs: (params) => api.get('/admin/audit-logs', { params }),

  // Permanent User Deletion
  getUserRecordsSummary: (userId) => api.get(`/admin/users/${userId}/records-summary`),
  deleteUserPermanently: (userId, data) => api.delete(`/admin/users/${userId}`, { data }),

  // Complete Platform Reset (Isolated high-risk workflow)
  getPlatformResetPreview: () => api.get('/admin/platform-reset/preview'),
  executePlatformReset: (data) => api.post('/admin/platform-reset', data),

  // Security Audit Logs
  getSecurityAuditLogs: (params) => api.get('/admin/security-audit-logs', { params }),

  // Evaluation Review Queue & Dispute Resolution (Phase 6.5)
  getReviewQueue: (params) => api.get('/admin/review-queue', { params }),
  getReviewQueueStats: () => api.get('/admin/review-queue/stats'),
  getReviewQueueItem: (interviewId) => api.get(`/admin/review-queue/${interviewId}`),
  resolveReviewQueueItem: (interviewId, data) => api.post(`/admin/review-queue/${interviewId}/resolve`, data),
  getReviewQueueAuditLogs: (interviewId) => api.get(`/admin/review-queue/${interviewId}/audit-logs`),
};

export const reviewQueueAPI = {
  getQueue: (params) => api.get('/admin/review-queue', { params }),
  getStats: () => api.get('/admin/review-queue/stats'),
  getItem: (interviewId) => api.get(`/admin/review-queue/${interviewId}`),
  resolve: (interviewId, data) => api.post(`/admin/review-queue/${interviewId}/resolve`, data),
  getAuditLogs: (interviewId) => api.get(`/admin/review-queue/${interviewId}/audit-logs`),
};

export const evaluationAPI = {
  submitEvaluation: (requestId, data) => api.post(`/evaluations/requests/${requestId}/evaluate`, data),
  submitReview: (requestId, data) => api.post(`/evaluations/requests/${requestId}/review`, data),
  getReport: (requestId) => api.get(`/evaluations/requests/${requestId}/report`),
  getMyEvaluations: (params) => api.get('/evaluations/my-evaluations', { params }),
};

export const notificationAPI = {
  getNotifications: (params) => api.get('/notifications', { params }),
  markAsRead: (id) => api.patch(`/notifications/${id}/read`),
  markAllAsRead: () => api.patch('/notifications/read-all'),
  deleteNotification: (id) => api.delete(`/notifications/${id}`),
};

export const expertInterviewerAPI = {
  // Discovery
  listInterviewers: (params) => api.get('/expert-interviewers', { params }),
  getPublicProfile: (id) => api.get(`/expert-interviewers/profile/${id}`),
  getAvailableSlots: (interviewerId, params) => api.get(`/expert-interviewers/availability/${interviewerId}/slots`, { params }),
  getReviews: (id, params) => api.get(`/expert-interviewers/reviews/${id}`, { params }),

  // Interviewer Profile & Availability
  getMyProfile: () => api.get('/expert-interviewers/profile/me'),
  registerOrUpdateProfile: (data) => api.post('/expert-interviewers/profile', data),
  setAvailabilityStatus: (status) => api.patch('/expert-interviewers/profile/availability-status', { status }),
  getMyAvailability: () => api.get('/expert-interviewers/availability/my'),
  setAvailability: (data) => api.post('/expert-interviewers/availability/my', data),
  deleteAvailabilityRule: (id) => api.delete(`/expert-interviewers/availability/my/${id}`),

  // Free Bookings
  createBooking: (data) => api.post('/expert-interviewers/bookings', data),
  getCandidateBookings: (params) => api.get('/expert-interviewers/bookings/candidate', { params }),
  getInterviewerBookings: (params) => api.get('/expert-interviewers/bookings/interviewer', { params }),
  getBooking: (id) => api.get(`/expert-interviewers/bookings/${id}`),
  acceptBooking: (id) => api.patch(`/expert-interviewers/bookings/${id}/accept`),
  rejectBooking: (id, rejectionReason) => api.patch(`/expert-interviewers/bookings/${id}/reject`, { rejectionReason }),
  requestReschedule: (id, data) => api.patch(`/expert-interviewers/bookings/${id}/reschedule`, data),
  respondReschedule: (id, decision) => api.patch(`/expert-interviewers/bookings/${id}/respond-reschedule`, { decision }),
  cancelBooking: (id, cancellationReason) => api.patch(`/expert-interviewers/bookings/${id}/cancel`, { cancellationReason }),
  startSession: (id) => api.patch(`/expert-interviewers/bookings/${id}/start`),
  markNoShow: (id, data) => api.patch(`/expert-interviewers/bookings/${id}/no-show`, data),

  // Evaluations & Reviews
  submitEvaluation: (data) => api.post('/expert-interviewers/evaluations', data),
  getEvaluation: (bookingId) => api.get(`/expert-interviewers/evaluations/booking/${bookingId}`),
  getDualScorecard: (bookingId) => api.get(`/expert-interviewers/evaluations/booking/${bookingId}/dual`),
  getDualScorecardById: (id) => api.get(`/expert-interviewers/evaluations/${id}/dual`),
  updateEvaluation: (id, data) => api.put(`/expert-interviewers/evaluations/${id}`, data),
  synthesizeEvaluation: (id, data) => api.post(`/expert-interviewers/evaluations/${id}/synthesize`, data),
  getCandidateEvaluations: () => api.get('/expert-interviewers/evaluations/my'),
  submitReview: (data) => api.post('/expert-interviewers/reviews', data),

  // Interviewer Workspace
  getDashboard: () => api.get('/expert-interviewers/dashboard'),

  // Admin Verification
  adminListInterviewers: (params) => api.get('/admin/expert-interviewers', { params }),
  adminVerifyInterviewer: (id, data) => api.patch(`/admin/expert-interviewers/${id}/verify`, data),
};

export const skillAPI = {
  analyze: (data, config = {}) => api.post('/skills/analyze', data, config),
  getProfile: (config = {}) => api.get('/skills/profile', config),
  getGaps: (params, config = {}) => api.get('/skills/gaps', { params, ...config }),
  getRecommendations: (params, config = {}) => api.get('/skills/recommendations', { params, ...config }),
  getRoles: (config = {}) => api.get('/skills/roles', config),
  getCandidateProfile: (candidateId, params, config = {}) => api.get(`/skills/candidates/${candidateId}/profile`, { params, ...config }),
};

export const projectDefenseAPI = {
  getImportableProjects: () => api.get('/project-defense/importable-projects'),
  inspectRepo: (githubUrl) => api.post('/project-defense/inspect-repo', { githubUrl }),
  startSession: (data) => api.post('/project-defense/sessions', data),
  listSessions: (params) => api.get('/project-defense/sessions', { params }),
  getSession: (id) => api.get(`/project-defense/sessions/${id}`),
  submitAnswer: (id, data) => api.post(`/project-defense/sessions/${id}/answer`, data),
  completeSession: (id) => api.post(`/project-defense/sessions/${id}/complete`),
  deleteSession: (id) => api.delete(`/project-defense/sessions/${id}`),
};

export const blueprintAPI = {
  extract: (data) => api.post('/blueprints/extract', data),
  list: (params) => api.get('/blueprints', { params }),
  getById: (id) => api.get(`/blueprints/${id}`),
  update: (id, data) => api.put(`/blueprints/${id}`, data),
  delete: (id) => api.delete(`/blueprints/${id}`),
};

export const integrityAPI = {
  getPolicy: () => api.get('/integrity/policy'),
  getMyAttempts: () => api.get('/integrity/my-attempts'),
  getAttemptState: (attemptId) => api.get(`/integrity/attempts/${encodeURIComponent(attemptId)}/state`),
  recordEvent: (attemptId, data) => api.post(`/integrity/attempts/${encodeURIComponent(attemptId)}/events`, data),
  acknowledgeWarning: (attemptId, eventId = null) =>
    api.post(`/integrity/attempts/${encodeURIComponent(attemptId)}/acknowledge`, { eventId }),
  requestReassessment: (attemptId, data) =>
    api.post(`/integrity/attempts/${encodeURIComponent(attemptId)}/request-reassessment`, data),
  startApprovedReassessment: (attemptId, data) =>
    api.post(`/integrity/attempts/${encodeURIComponent(attemptId)}/start-reassessment`, data, { timeout: 60000 }),

  // Admin Governance
  adminUpdatePolicy: (data) => api.put('/integrity/admin/policy', data),
  adminListAttempts: (params) => api.get('/integrity/admin/attempts', { params }),
  adminGetAttemptDetail: (attemptId) =>
    api.get(`/integrity/admin/attempts/${encodeURIComponent(attemptId)}`),
  adminSubmitDecision: (attemptId, data) =>
    api.post(`/integrity/admin/attempts/${encodeURIComponent(attemptId)}/decision`, data),
  adminPurgeAttemptEvidence: (attemptId) =>
    api.delete(`/integrity/admin/attempts/${encodeURIComponent(attemptId)}/evidence`),
  adminPurgeExpiredEvidence: () => api.post('/integrity/admin/retention/purge'),
};

export const applicationsAPI = {
  getSummary: () => api.get('/applications/summary'),
  checkReminders: () => api.post('/applications/check-reminders'),
  list: (params) => api.get('/applications', { params }),
  getById: (id) => api.get(`/applications/${encodeURIComponent(id)}`),
  create: (data) => api.post('/applications', data),
  importRecommendation: (data) => api.post('/applications/import-recommendation', data),
  update: (id, data) => api.put(`/applications/${encodeURIComponent(id)}`, data),
  updateStatus: (id, data) => api.patch(`/applications/${encodeURIComponent(id)}/status`, data),
  delete: (id) => api.delete(`/applications/${encodeURIComponent(id)}`),
  addSchedule: (id, data) => api.post(`/applications/${encodeURIComponent(id)}/schedules`, data),
  toggleSchedule: (id, scheduleId) =>
    api.patch(`/applications/${encodeURIComponent(id)}/schedules/${encodeURIComponent(scheduleId)}/toggle`),
  deleteSchedule: (id, scheduleId) =>
    api.delete(`/applications/${encodeURIComponent(id)}/schedules/${encodeURIComponent(scheduleId)}`),
  addChecklist: (id, label) => api.post(`/applications/${encodeURIComponent(id)}/checklist`, { label }),
  toggleChecklist: (id, itemId) =>
    api.patch(`/applications/${encodeURIComponent(id)}/checklist/${encodeURIComponent(itemId)}/toggle`),
  deleteChecklist: (id, itemId) =>
    api.delete(`/applications/${encodeURIComponent(id)}/checklist/${encodeURIComponent(itemId)}`),
  prepareBlueprint: (id, data) =>
    api.post(`/applications/${encodeURIComponent(id)}/prepare-blueprint`, data, { timeout: 60000 }),
};

export const debriefAPI = {
  list: (params) => api.get('/debriefs', { params }),
  getById: (id) => api.get(`/debriefs/${encodeURIComponent(id)}`),
  getApplicationRounds: (applicationId) =>
    api.get(`/debriefs/application/${encodeURIComponent(applicationId)}`),
  create: (data) => api.post('/debriefs', data),
  update: (id, data) => api.put(`/debriefs/${encodeURIComponent(id)}`, data),
  analyze: (id) => api.post(`/debriefs/${encodeURIComponent(id)}/analyze`, {}, { timeout: 60000 }),
  delete: (id) => api.delete(`/debriefs/${encodeURIComponent(id)}`),
};

export const learningAPI = {
  getDashboard: () => api.get('/learning/dashboard'),
  discoverGaps: () => api.get('/learning/gap-candidates'),
  listPlans: (params) => api.get('/learning/plans', { params }),
  getPlan: (id) => api.get(`/learning/plans/${encodeURIComponent(id)}`),
  createPlan: (data) => api.post('/learning/plans', data, { timeout: 60000 }),
  updatePlan: (id, data) => api.patch(`/learning/plans/${encodeURIComponent(id)}`, data),
  updateTask: (planId, taskId, data) =>
    api.patch(`/learning/plans/${encodeURIComponent(planId)}/tasks/${encodeURIComponent(taskId)}`, data),
  completeReviewStage: (planId, stageKey, notes = '') =>
    api.patch(`/learning/plans/${encodeURIComponent(planId)}/reviews/${encodeURIComponent(stageKey)}`, { notes }),
  createReassessment: (planId) =>
    api.post(`/learning/plans/${encodeURIComponent(planId)}/reassess`, {}, { timeout: 60000 }),
  submitReassessment: (planId, reassessmentId, answers) =>
    api.post(`/learning/plans/${encodeURIComponent(planId)}/reassess/${encodeURIComponent(reassessmentId)}/submit`, { answers }, { timeout: 60000 }),
  deletePlan: (id) => api.delete(`/learning/plans/${encodeURIComponent(id)}`),
};

export const opportunitiesAPI = {
  // Candidate Hub
  list: (params) => api.get('/opportunities', { params }),
  getDetail: (id) => api.get(`/opportunities/${encodeURIComponent(id)}`),
  getSkillGap: (id) => api.get(`/opportunities/${encodeURIComponent(id)}/skill-gap`),
  getPreferences: () => api.get('/opportunities/preferences'),
  updatePreferences: (data) => api.put('/opportunities/preferences', data),
  listSaved: (params) => api.get('/opportunities/saved', { params }),
  save: (id, data = {}) => api.post(`/opportunities/saved/${encodeURIComponent(id)}`, data),
  updateSaved: (id, data) => api.patch(`/opportunities/saved/${encodeURIComponent(id)}`, data),
  removeSaved: (id) => api.delete(`/opportunities/saved/${encodeURIComponent(id)}`),
  recordFeedback: (id, data) => api.post(`/opportunities/${encodeURIComponent(id)}/feedback`, data),
  importExternalLink: (data) => api.post('/opportunities/external-import', data),
  deleteManualExternalLink: (id) => api.delete(`/opportunities/external-import/${encodeURIComponent(id)}`),
  apply: (id, data = {}) => api.post(`/opportunities/${encodeURIComponent(id)}/apply`, data),
  checkAlerts: () => api.post('/opportunities/alerts/check'),

  // Recruiter Internal Postings
  listRecruiterListings: () => api.get('/opportunities/recruiter/listings'),
  createRecruiterListing: (data) => api.post('/opportunities/recruiter/listings', data),
  updateRecruiterListing: (id, data) => api.put(`/opportunities/recruiter/listings/${encodeURIComponent(id)}`, data),
  updateRecruiterListingStatus: (id, status) =>
    api.patch(`/opportunities/recruiter/listings/${encodeURIComponent(id)}/status`, { status }),
  getRecruiterListingApplicants: (id) =>
    api.get(`/opportunities/recruiter/listings/${encodeURIComponent(id)}/applicants`),

  // Admin Governance & Source Sync
  listAdminSources: () => api.get('/opportunities/admin/sources'),
  createAdminSource: (data) => api.post('/opportunities/admin/sources', data),
  updateAdminSource: (sourceId, data) =>
    api.patch(`/opportunities/admin/sources/${encodeURIComponent(sourceId)}`, data),
  triggerAdminSync: (sourceId) =>
    api.post(`/opportunities/admin/sources/${encodeURIComponent(sourceId)}/sync`),
  testAdminSource: (sourceId) =>
    api.post(`/opportunities/admin/sources/${encodeURIComponent(sourceId)}/test`),
  importApprovedFeed: (data) => api.post('/opportunities/admin/import', data),
  listSyncLogs: () => api.get('/opportunities/admin/sync-logs'),
  listDuplicates: () => api.get('/opportunities/admin/duplicates'),
  resolveDuplicate: (id, resolution) =>
    api.patch(`/opportunities/admin/duplicates/${encodeURIComponent(id)}/resolve`, { resolution }),
  listAdminListings: (params) => api.get('/opportunities/admin/listings', { params }),
  updateListingGovernance: (id, data) =>
    api.patch(`/opportunities/admin/listings/${encodeURIComponent(id)}/governance`, data),
};

export { liveAPI } from './liveApi';
