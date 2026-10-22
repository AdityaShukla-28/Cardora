import { apiFetch } from '../utils/api';

export const academicSessionService = {
  create: (data) => apiFetch('/api/academic-sessions', { method: 'POST', body: data }),
  list: (query = '') => apiFetch(`/api/academic-sessions${query}`, { method: 'GET' }),
  getById: (id) => apiFetch(`/api/academic-sessions/${id}`, { method: 'GET' }),
  update: (id, data) => apiFetch(`/api/academic-sessions/${id}`, { method: 'PATCH', body: data }),
  activate: (id) => apiFetch(`/api/academic-sessions/${id}/activate`, { method: 'PATCH' }),
  archive: (id) => apiFetch(`/api/academic-sessions/${id}/archive`, { method: 'PATCH' })
};
