import axios from 'axios';
import { supabase } from '../services/supabase';

/**
 * Axios instance configured with Supabase JWT token authorization,
 * mutex-protected session refresh, proactive expiry detection, and automatic multipart/boundary support.
 */
const api = axios.create({
  baseURL: '/api/v1',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Helper to safely extract Authorization header from Axios config
const getAuthHeader = (req) => {
  if (!req?.headers) return null;
  if (typeof req.headers.get === 'function') {
    return req.headers.get('Authorization') || req.headers.get('authorization');
  }
  return req.headers.Authorization || req.headers.authorization || null;
};

// Helper to safely set Authorization header on Axios config
const setAuthHeader = (req, token) => {
  if (!req.headers) req.headers = {};
  const val = `Bearer ${token}`;
  if (typeof req.headers.set === 'function') {
    req.headers.set('Authorization', val);
  } else {
    req.headers.Authorization = val;
  }
};

// Mutex & Queue for handling concurrent 401s during token refresh
let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

// Request interceptor — attach Supabase session access token & handle FormData
api.interceptors.request.use(
  async (config) => {
    // If request payload is FormData, let the browser/Axios determine the boundary
    if (config.data instanceof FormData) {
      delete config.headers['Content-Type'];
    }

    try {
      // If Authorization header is already explicitly set (e.g. caller passed custom token), do not overwrite
      const existingAuth = getAuthHeader(config);
      if (!existingAuth) {
        let token = null;

        // 1. Retrieve current active session from Supabase (read-only, relies on Supabase autoRefreshToken)
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.access_token) {
          token = session.access_token;
        } else {
          // 2. Fallback to localStorage accessToken if session is not yet loaded into memory
          token = localStorage.getItem('accessToken');
        }

        // 3. Attach Authorization header if token exists
        if (token) {
          setAuthHeader(config, token);
        }
      }
    } catch {
      // Non-fatal fallback for storage access errors
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor — mutex-protected 401 handling with automatic token refresh
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // Guard: ignore if not 401 or if request was already retried
    if (!error.response || error.response.status !== 401 || !originalRequest || originalRequest._retry) {
      return Promise.reject(error);
    }

    // Do not attempt to refresh for public auth endpoints
    const requestUrl = originalRequest.url || '';
    if (
      requestUrl.includes('/auth/login') ||
      requestUrl.includes('/auth/register') ||
      requestUrl.includes('/auth/refresh')
    ) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    // If a refresh is already in progress, enqueue this request to await the new token
    if (isRefreshing) {
      return new Promise((resolve, reject) => {
        failedQueue.push({ resolve, reject });
      })
        .then((newToken) => {
          setAuthHeader(originalRequest, newToken);
          return api(originalRequest);
        })
        .catch((err) => Promise.reject(err));
    }

    isRefreshing = true;

    try {
      // Attempt token refresh via Supabase Auth
      const { data, error: refreshError } = await supabase.auth.refreshSession();
      if (refreshError || !data?.session?.access_token) {
        // Refresh token failed or is invalid (e.g. 400 Bad Request, invalid_grant)
        localStorage.removeItem('accessToken');
        const errToThrow = refreshError || new Error('Session refresh failed');
        processQueue(errToThrow, null);
        return Promise.reject(error);
      }

      const newToken = data.session.access_token;
      localStorage.setItem('accessToken', newToken);
      setAuthHeader(originalRequest, newToken);
      processQueue(null, newToken);

      return api(originalRequest);
    } catch (refreshErr) {
      localStorage.removeItem('accessToken');
      processQueue(refreshErr, null);
      return Promise.reject(error);
    } finally {
      isRefreshing = false;
    }
  }
);

export default api;
