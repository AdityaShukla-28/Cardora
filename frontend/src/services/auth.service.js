import { apiFetch } from '../utils/api';

export const authService = {
  login: (email, password) => apiFetch('/api/auth/login', { method: 'POST', body: { email, password } }),
  me: () => apiFetch('/api/auth/me', { method: 'GET' }),
  logout: () => apiFetch('/api/auth/logout', { method: 'POST' })
};
