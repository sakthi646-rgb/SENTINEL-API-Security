import axios from 'axios';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api/v1';

export const WS_BASE_URL =
  import.meta.env.VITE_WS_BASE_URL ||
  API_BASE_URL.replace(/^http/, 'ws');

const STORAGE_ACCESS = 'sentinel_access_token';
const STORAGE_REFRESH = 'sentinel_refresh_token';
const STORAGE_USER = 'sentinel_user';

export function getStoredAccessToken() {
  return localStorage.getItem(STORAGE_ACCESS) || '';
}

export function getStoredRefreshToken() {
  return localStorage.getItem(STORAGE_REFRESH) || '';
}

export function setSessionStorage({ access_token, refresh_token, user }) {
  if (access_token) localStorage.setItem(STORAGE_ACCESS, access_token);
  if (refresh_token) localStorage.setItem(STORAGE_REFRESH, refresh_token);
  if (user) localStorage.setItem(STORAGE_USER, JSON.stringify(user));
}

export function clearSessionStorage() {
  localStorage.removeItem(STORAGE_ACCESS);
  localStorage.removeItem(STORAGE_REFRESH);
  localStorage.removeItem(STORAGE_USER);
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(STORAGE_USER);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 15000,
});

function getCookieValue(name) {
  const match = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`));
  return match ? decodeURIComponent(match[2]) : '';
}

api.interceptors.request.use((config) => {
  const token = getStoredAccessToken();
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  const csrf = getCookieValue('sentinel_csrf_token');
  if (csrf) {
    config.headers['X-CSRF-Token'] = csrf;
  }
  return config;
});

let refreshPromise = null;

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    if (
      error.response?.status === 401 &&
      !originalRequest?._retry &&
      !originalRequest?.url?.includes('/auth/login') &&
      !originalRequest?.url?.includes('/auth/refresh')
    ) {
      const rToken = getStoredRefreshToken();
      if (!rToken) {
        clearSessionStorage();
        return Promise.reject(error);
      }

      originalRequest._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = axios
            .post(
              `${API_BASE_URL}/auth/refresh`,
              { refresh_token: rToken },
              {
                withCredentials: true,
                headers: { 'X-CSRF-Token': getCookieValue('sentinel_csrf_token') },
              }
            )
            .finally(() => {
              refreshPromise = null;
            });
        }
        const res = await refreshPromise;
        setSessionStorage(res.data);
        originalRequest.headers.Authorization = `Bearer ${res.data.access_token}`;
        return api(originalRequest);
      } catch (refreshErr) {
        clearSessionStorage();
        window.dispatchEvent(new Event('sentinel:session-expired'));
        return Promise.reject(refreshErr);
      }
    }
    return Promise.reject(error);
  }
);

export default api;
