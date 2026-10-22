import { apiFetch } from '../utils/api';

export const studentService = {
  create: (data) => apiFetch('/api/students', { method: 'POST', body: data }),
  list: (query = '') => apiFetch(`/api/students${query}`, { method: 'GET' }),
  getById: (id) => apiFetch(`/api/students/${id}`, { method: 'GET' }),
  update: (id, data) => apiFetch(`/api/students/${id}`, { method: 'PATCH', body: data }),
  activate: (id) => apiFetch(`/api/students/${id}/activate`, { method: 'PATCH' }),
  deactivate: (id) => apiFetch(`/api/students/${id}/deactivate`, { method: 'PATCH' })
};
