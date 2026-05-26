import api from './axios';

export const authAPI = {
  register: (data) => api.post('/auth/register', data),
  login: (data) => api.post('/auth/login', data),
  logout: () => api.post('/auth/logout'),
  getMe: () => api.get('/auth/me'),
  refresh: (refreshToken) => api.post('/auth/refresh', { refreshToken }),
};

export const interviewAPI = {
  start: (data) => api.post('/interviews/start', data),
  submitAnswer: (id, data) => api.post(`/interviews/${id}/answer`, data),
  complete: (id) => api.post(`/interviews/${id}/complete`),
  cancel: (id) => api.post(`/interviews/${id}/cancel`),
  list: (params) => api.get('/interviews', { params }),
  get: (id) => api.get(`/interviews/${id}`),
  getReport: (id) => api.get(`/interviews/${id}/report`),
  getResponses: (id) => api.get(`/interviews/${id}/responses`),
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
};

export const resumeAPI = {
  upload: (formData) => api.post('/resume/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
  getSkillGap: (skills) => api.post('/resume/skill-gap', { skills }),
  generateQuestions: (payload) => api.post('/resume/generate-questions', payload),
};

export const codeAPI = {
  run: (payload) => api.post('/code/run', payload),
};

export const hrAPI = {
  createSession: (data) => api.post('/hr/session', data),
  startSession: (sessionId) => api.post(`/hr/session/${sessionId}/start`),
  submitAnswer: (sessionId, data) => api.post(`/hr/session/${sessionId}/answer`, data),
  completeSession: (sessionId) => api.post(`/hr/session/${sessionId}/complete`),
  getSession: (sessionId) => api.get(`/hr/session/${sessionId}`),
};

export { liveAPI } from './liveApi';
