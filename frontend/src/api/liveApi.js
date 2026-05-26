import api from './axios';

export const liveAPI = {
  createSession: (data) => api.post('/live/session', data),
  startSession: (roomId) => api.post(`/live/session/${roomId}/start`),
  submitResponse: (roomId, data) => api.post(`/live/session/${roomId}/response`, data),
  completeSession: (roomId) => api.post(`/live/session/${roomId}/complete`),
  getSession: (roomId) => api.get(`/live/session/${roomId}`),
};
