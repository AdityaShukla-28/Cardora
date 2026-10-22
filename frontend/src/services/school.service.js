import { apiFetch } from '../utils/api';

export const schoolService = {
  create: (data) => apiFetch('/api/schools', { method: 'POST', body: data }),
  list: () => apiFetch('/api/schools', { method: 'GET' }),
  getById: (id) => apiFetch(`/api/schools/${id}`, { method: 'GET' }),
  update: (id, data) => apiFetch(`/api/schools/${id}`, { method: 'PATCH', body: data }),
  activate: (id) => apiFetch(`/api/schools/${id}/activate`, { method: 'PATCH' }),
  deactivate: (id) => apiFetch(`/api/schools/${id}/deactivate`, { method: 'PATCH' })
};
