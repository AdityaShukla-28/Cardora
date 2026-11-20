import { apiFetch } from '../utils/api';

export const userService = {
  createSchoolAdmin: (data) => apiFetch('/api/users/school-admin', { method: 'POST', body: data }),
  createBusinessAdmin: (data) => apiFetch('/api/users/business-admin', { method: 'POST', body: data }),
  createStaff: (data) => apiFetch('/api/users/staff', { method: 'POST', body: data }),
  list: (role) => {
    const query = role ? `?role=${role}` : '';
    return apiFetch(`/api/users${query}`, { method: 'GET' });
  },
  getById: (id) => apiFetch(`/api/users/${id}`, { method: 'GET' }),
  update: (id, data) => apiFetch(`/api/users/${id}`, { method: 'PATCH', body: data }),
  activate: (id) => apiFetch(`/api/users/${id}/activate`, { method: 'PATCH' }),
  deactivate: (id) => apiFetch(`/api/users/${id}/deactivate`, { method: 'PATCH' })
};
