const TOKEN_KEY = 'edge_journal_token';
const REFRESH_KEY = 'edge_journal_refresh_token';

// On Vercel production, set VITE_API_URL to your Render backend URL (no trailing slash).
// In local dev, leave it blank to use Vite's /api proxy.
const API_BASE = String(import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');

// Lightweight client-side GET cache (SWR) + in-flight request deduplication
const responseCache = new Map();
const inFlightGets = new Map();
const DEFAULT_CACHE_TTL_MS = 45 * 1000;

export function apiUrl(endpoint) {
  if (/^https?:\/\//i.test(endpoint)) return endpoint;
  const path = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  return `${API_BASE}${path}`;
}

export function clearApiCache() {
  responseCache.clear();
  inFlightGets.clear();
}

export function getCachedResponse(endpoint) {
  const key = apiUrl(endpoint);
  const entry = responseCache.get(key);
  if (!entry) return undefined;
  return entry.data;
}

function isFresh(entry) {
  return entry && Date.now() < entry.expiresAt;
}

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function getStoredRefreshToken() {
  try {
    return localStorage.getItem(REFRESH_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredToken(token, refreshToken = undefined) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);

    if (refreshToken !== undefined) {
      if (refreshToken) localStorage.setItem(REFRESH_KEY, refreshToken);
      else localStorage.removeItem(REFRESH_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function clearStoredSession() {
  clearApiCache();
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_KEY);
  } catch {
    // ignore storage errors
  }
}

let refreshInFlight = null;

async function tryRefreshSession() {
  const refreshToken = getStoredRefreshToken();
  if (!refreshToken) return null;

  if (!refreshInFlight) {
    refreshInFlight = fetch(apiUrl('/api/auth/refresh'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    })
      .then(async (res) => {
        if (!res.ok) return null;
        const json = await res.json().catch(() => null);
        const token = json?.data?.token;
        const nextRefresh = json?.data?.refresh_token;
        if (!token) return null;
        setStoredToken(token, nextRefresh || refreshToken);
        return token;
      })
      .catch(() => null)
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

export async function apiRequest(endpoint, options = {}, _isRetry = false) {
  const method = String(options.method || 'GET').toUpperCase();
  const url = apiUrl(endpoint);
  const useCache = method === 'GET' && options.cache !== false && !options.skipCache;
  const forceRefresh = Boolean(options.forceRefresh);
  const ttlMs = typeof options.ttlMs === 'number' ? options.ttlMs : DEFAULT_CACHE_TTL_MS;

  // Return fresh cached GET immediately
  if (useCache && !forceRefresh && !_isRetry) {
    const cached = responseCache.get(url);
    if (isFresh(cached)) return cached.data;
    // Deduplicate concurrent identical GET requests
    if (inFlightGets.has(url)) return inFlightGets.get(url);
  }

  const token = getStoredToken();
  const isFormData = options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const exec = (async () => {
    const res = await fetch(url, {
      ...options,
      method,
      headers,
    });

    const isAuthEndpoint =
      endpoint.startsWith('/api/auth/login') ||
      endpoint.startsWith('/api/auth/signup') ||
      endpoint.startsWith('/api/auth/refresh');

    if (res.status === 401 && !isAuthEndpoint && !_isRetry) {
      const newToken = await tryRefreshSession();
      if (newToken) {
        return apiRequest(endpoint, options, true);
      }
      clearStoredSession();
      window.dispatchEvent(new CustomEvent('ej:unauthorized'));
    }

    if (res.status === 204) return null;

    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await res.json() : await res.text();

    if (!res.ok) {
      const errMsg =
        (typeof data === 'object' && (data?.error || data?.message)) ||
        `Request failed (${res.status})`;
      const err = new Error(errMsg);
      err.status = res.status;
      err.details = typeof data === 'object' ? data?.details : null;
      throw err;
    }

    if (useCache) {
      responseCache.set(url, { data, expiresAt: Date.now() + ttlMs });
    } else if (method !== 'GET' && !isAuthEndpoint) {
      // Any write invalidates cached GETs so views stay consistent
      responseCache.clear();
    }

    return data;
  })();

  if (useCache && !_isRetry) {
    inFlightGets.set(url, exec);
    exec.finally(() => inFlightGets.delete(url));
  }

  return exec;
}

export function prefetchEndpoint(endpoint) {
  if (!getStoredToken()) return;
  const url = apiUrl(endpoint);
  const cached = responseCache.get(url);
  if (isFresh(cached) || inFlightGets.has(url)) return;
  apiRequest(endpoint).catch(() => null);
}

export async function downloadFile(endpoint, filename) {
  const token = getStoredToken();
  let res = await fetch(apiUrl(endpoint), {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (res.status === 401) {
    const newToken = await tryRefreshSession();
    if (newToken) {
      res = await fetch(apiUrl(endpoint), {
        headers: { Authorization: `Bearer ${newToken}` },
      });
    } else {
      clearStoredSession();
      window.dispatchEvent(new CustomEvent('ej:unauthorized'));
      throw new Error('Session expired — please sign in again');
    }
  }
  if (!res.ok) throw new Error('Export failed');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
