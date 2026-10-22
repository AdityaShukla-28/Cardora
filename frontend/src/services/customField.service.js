import { apiFetch } from '../utils/api';

export const customFieldService = {
  list: async (schoolId) => {
    return apiFetch(`/api/custom-fields?schoolId=${schoolId}`);
  }
};
