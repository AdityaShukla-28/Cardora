import { apiFetch } from '../utils/api';

export const studentAcademicRecordService = {
  create: (data) => apiFetch('/api/student-academic-records', { method: 'POST', body: data }),
  list: (query = '') => apiFetch(`/api/student-academic-records${query}`, { method: 'GET' }),
  getById: (id) => apiFetch(`/api/student-academic-records/${id}`, { method: 'GET' }),
  update: (id, data) => apiFetch(`/api/student-academic-records/${id}`, { method: 'PATCH', body: data })
};
