import { apiFetch } from '../utils/api';

export const authService = {
  // M3: email is unique per business, so login names the business by its ID.
  login: (businessId, email, password) => apiFetch('/api/auth/login', { method: 'POST', body: { businessId, email, password } }),
  me: () => apiFetch('/api/auth/me', { method: 'GET' }),
  logout: () => apiFetch('/api/auth/logout', { method: 'POST' })
};
