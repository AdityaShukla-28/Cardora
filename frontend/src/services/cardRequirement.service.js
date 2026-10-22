import { apiFetch } from '../utils/api';

export const cardRequirementService = {
  create: async (payload) => {
    return apiFetch('/api/card-requirements', {
      method: 'POST',
      body: payload,
    });
  },

  list: async (schoolId) => {
    return apiFetch(`/api/card-requirements?schoolId=${schoolId}`);
  },

  getById: async (requirementId) => {
    return apiFetch(`/api/card-requirements/${requirementId}`);
  },

  update: async (requirementId, payload) => {
    return apiFetch(`/api/card-requirements/${requirementId}`, {
      method: 'PATCH',
      body: payload,
    });
  },

  activate: async (requirementId) => {
    return apiFetch(`/api/card-requirements/${requirementId}/activate`, {
      method: 'PATCH',
    });
  }
};
