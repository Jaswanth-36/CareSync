import axios from 'axios';
import { clearSession, getToken, getUser } from '../utils/session';

export const SERVER_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/$/, '');

const api = axios.create({ baseURL: `${SERVER_URL}/api`, timeout: 30000 });

/* ---------- offline read cache ----------
 * Every successful GET is saved on the device (per account). When the network is down - or the server is
 * asleep / unreachable - the last saved copy is returned instead, flagged with `cached: true`, so every
 * page (dose log, reports, care circle, notifications, library...) still opens offline. */
const PREFIX = 'cs_cache_';
const MAX_ENTRY = 600 * 1024; // do not cache a single huge response (600 KB)
const NO_CACHE = ['/auth/', '/admin/', '/users/export'];

const cacheKey = (config) => {
  const uid = getUser()?._id;
  if (!uid || (config.method || 'get').toLowerCase() !== 'get') return null;
  const url = config.url || '';
  if (NO_CACHE.some((p) => url.includes(p))) return null;
  const params = config.params ? JSON.stringify(Object.entries(config.params).sort()) : '';
  return `${PREFIX}${uid}:${url}?${params}`;
};

const saveCache = (key, data) => {
  const body = JSON.stringify({ at: Date.now(), data });
  if (body.length > MAX_ENTRY) return;
  try {
    localStorage.setItem(key, body);
  } catch {
    // Storage is full: drop the oldest cached responses and try once more.
    try {
      Object.keys(localStorage)
        .filter((k) => k.startsWith(PREFIX))
        .map((k) => [k, Number(JSON.parse(localStorage.getItem(k) || '{}').at) || 0])
        .sort((a, b) => a[1] - b[1])
        .slice(0, 10)
        .forEach(([k]) => localStorage.removeItem(k));
      localStorage.setItem(key, body);
    } catch { /* give up quietly */ }
  }
};

const loadCache = (key) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const clearApiCache = () => {
  try {
    Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).forEach((k) => localStorage.removeItem(k));
  } catch { /* ignore */ }
};

// "The server could not be reached" (offline, DNS, timeout, or a sleeping host answering 502/503/504).
export const isUnreachable = (err) => {
  if (!err) return false;
  if (!err.response) return true;
  return [502, 503, 504].includes(err.response.status);
};

// True when this response came from the saved copy on the device rather than the server.
export const isCached = (res) => !!res?.cached;

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  // Offline: fail instantly (instead of waiting for a timeout) so saved data / the offline queue take over.
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return Promise.reject(new axios.AxiosError('Network Error', 'ERR_NETWORK', config));
  }
  return config;
});

api.interceptors.response.use(
  (res) => {
    const key = cacheKey(res.config);
    if (key) saveCache(key, res.data);
    return res;
  },
  (err) => {
    const config = err.config;
    const url = config?.url || '';

    if (err.response?.status === 401 && !url.startsWith('/auth/login') && getToken()) {
      window.dispatchEvent(new Event('cs:logout'));
    }

    if (config && isUnreachable(err)) {
      const key = cacheKey(config);
      const hit = key && loadCache(key);
      if (hit) {
        return Promise.resolve({ data: hit.data, status: 200, statusText: 'OK (saved copy)', headers: {}, config, request: null, cached: true, cachedAt: hit.at });
      }
    }
    return Promise.reject(err);
  }
);

export { clearSession };
export const assetUrl = (p) => (!p ? '' : p.startsWith('http') ? p : SERVER_URL + p);

export const errMsg = (e, fallback = 'Something went wrong') =>
  e?.response?.data?.message ||
  (isUnreachable(e) ? 'You appear to be offline or the server is not reachable' : fallback);

export default api;