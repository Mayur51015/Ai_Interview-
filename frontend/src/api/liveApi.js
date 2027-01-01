import api from './axios';

export const liveAPI = {
  getIceServers: () => api.get('/live/ice-servers'),
  getActiveSession: () => api.get('/live/active'),
  createSession: (data) => api.post('/live/session', data),
  startSession: (roomId) => {
    if (!roomId || roomId === 'undefined' || roomId === 'null') return Promise.reject(new Error('Valid room ID is required'));
    return api.post(`/live/session/${encodeURIComponent(roomId)}/start`);
  },
  submitResponse: (roomId, data) => {
    if (!roomId || roomId === 'undefined' || roomId === 'null') return Promise.reject(new Error('Valid room ID is required'));
    return api.post(`/live/session/${encodeURIComponent(roomId)}/response`, data);
  },
  completeSession: (roomId) => {
    if (!roomId || roomId === 'undefined' || roomId === 'null') return Promise.reject(new Error('Valid room ID is required'));
    return api.post(`/live/session/${encodeURIComponent(roomId)}/complete`);
  },
  cancelSession: (roomId) => {
    if (!roomId || roomId === 'undefined' || roomId === 'null') return Promise.reject(new Error('Valid room ID is required'));
    return api.post(`/live/session/${encodeURIComponent(roomId)}/cancel`);
  },
  getSession: (roomId) => {
    if (!roomId || roomId === 'undefined' || roomId === 'null') return Promise.reject(new Error('Valid room ID is required'));
    return api.get(`/live/session/${encodeURIComponent(roomId)}`);
  },
  validateJoin: (roomId) => {
    if (!roomId || roomId === 'undefined' || roomId === 'null') return Promise.reject(new Error('Valid room ID is required'));
    return api.post(`/live/session/${encodeURIComponent(roomId)}/validate-join`);
  },
  saveNotes: (roomId, notes) => {
    if (!roomId || roomId === 'undefined' || roomId === 'null') return Promise.reject(new Error('Valid room ID is required'));
    return api.post(`/live/session/${encodeURIComponent(roomId)}/notes`, { notes });
  },
  getNotes: (roomId) => {
    if (!roomId || roomId === 'undefined' || roomId === 'null') return Promise.reject(new Error('Valid room ID is required'));
    return api.get(`/live/session/${encodeURIComponent(roomId)}/notes`);
  },
  getSuggestedQuestions: (roomId) => {
    if (!roomId || roomId === 'undefined' || roomId === 'null') return Promise.reject(new Error('Valid room ID is required'));
    return api.get(`/live/session/${encodeURIComponent(roomId)}/suggested-questions`);
  },
};
