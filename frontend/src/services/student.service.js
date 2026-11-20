import { apiFetch } from '../utils/api';

export const studentService = {
  create: (data) => apiFetch('/api/students', { method: 'POST', body: data }),
  // R6: server-side pagination. Returns { students, pagination }.
  list: (query = '') => apiFetch(`/api/students${query}`, { method: 'GET' }),
  /**
   * Loads every student visible to the caller, page by page (max 100 per request).
   * Used only by screens that need a complete lookup (academic records), which
   * previously loaded the whole unpaginated list.
   */
  listAll: async () => {
    const all = [];
    for (let page = 1; page <= 1000; page += 1) {
      const data = await apiFetch(`/api/students?pageSize=100&page=${page}`, { method: 'GET' });
      all.push(...data.students);
      if (!data.pagination || page >= data.pagination.totalPages) break;
    }
    return { students: all };
  },
  getById: (id) => apiFetch(`/api/students/${id}`, { method: 'GET' }),
  update: (id, data) => apiFetch(`/api/students/${id}`, { method: 'PATCH', body: data }),
  activate: (id) => apiFetch(`/api/students/${id}/activate`, { method: 'PATCH' }),
  deactivate: (id) => apiFetch(`/api/students/${id}/deactivate`, { method: 'PATCH' }),
  cardReadiness: (id) => apiFetch(`/api/students/${id}/card-readiness`, { method: 'GET' })
};
