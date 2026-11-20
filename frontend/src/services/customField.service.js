import { apiFetch } from '../utils/api';

const schoolQuery = (schoolId, extra = {}) => {
  const params = new URLSearchParams();
  if (schoolId) params.set('schoolId', schoolId);
  Object.entries(extra).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') params.set(k, v); });
  const s = params.toString();
  return s ? `?${s}` : '';
};

export const customFieldService = {
  // Business Admins pass schoolId; School Admin/Staff are always scoped to their own school.
  list: async (schoolId, status) => apiFetch(`/api/custom-fields${schoolQuery(schoolId, { status })}`),
  create: async (payload) => apiFetch('/api/custom-fields', { method: 'POST', body: payload }),
  update: async (id, payload) => apiFetch(`/api/custom-fields/${id}`, { method: 'PATCH', body: payload }),
  archive: async (id) => apiFetch(`/api/custom-fields/${id}/archive`, { method: 'PATCH' }),
  enforceBackfill: async (id) => apiFetch(`/api/custom-fields/${id}/backfill`, { method: 'PATCH', body: { action: 'enforce' } }),
  extendBackfill: async (id, days) => apiFetch(`/api/custom-fields/${id}/backfill`, { method: 'PATCH', body: { action: 'extend', days } }),
  backfillStatus: async (schoolId) => apiFetch(`/api/custom-fields/backfill-status${schoolQuery(schoolId)}`)
};
