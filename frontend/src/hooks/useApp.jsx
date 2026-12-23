import { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  apiRequest,
  getStoredToken,
  setStoredToken,
  clearStoredSession,
  clearApiCache,
} from '../services/api.js';

const AppContext = createContext(null);

const DEFAULT_SETTINGS = {
  account_currency: 'USD',
  starting_balance: 10000,
  default_risk_percent: 1,
  default_instrument: 'XAUUSD',
  default_commission: 0,
  timezone: 'UTC',
  date_format: 'yyyy-MM-dd',
};

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [storageMode, setStorageMode] = useState('supabase');
  const [authLoading, setAuthLoading] = useState(true);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [accounts, setAccounts] = useState([]);
  const [instruments, setInstruments] = useState([]);
  const [toast, setToast] = useState(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const toastTimerRef = useRef(null);

  const notify = useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 3500);
  }, []);

  const triggerRefresh = useCallback(() => {
    clearApiCache();
    setRefreshTick((t) => t + 1);
  }, []);

  const applyBootstrap = useCallback((data) => {
    if (!data) return;
    if (data.user) setUser(data.user);
    if (data.mode) setStorageMode(data.mode);
    if (data.settings) setSettings(data.settings);
    if (data.accounts) setAccounts(data.accounts);
    if (data.instruments) setInstruments(data.instruments);
  }, []);

  const loadBootstrap = useCallback(async () => {
    try {
      const res = await apiRequest('/api/bootstrap', { forceRefresh: true });
      applyBootstrap(res?.data);
    } catch {
      // ignore if unauthorized
    }
  }, [applyBootstrap]);

  // Single startup roundtrip: /api/bootstrap returns user + mode + settings + accounts + instruments
  useEffect(() => {
    let active = true;
    (async () => {
      const token = getStoredToken();
      if (!token) {
        if (active) setAuthLoading(false);
        return;
      }
      try {
        const res = await apiRequest('/api/bootstrap', { forceRefresh: true });
        if (active && res?.data?.user) {
          applyBootstrap(res.data);
        }
      } catch {
        clearStoredSession();
        if (active) setUser(null);
      } finally {
        if (active) setAuthLoading(false);
      }
    })();
    return () => { active = false; };
  }, [applyBootstrap]);

  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null);
      notify('Session expired — please sign in again', 'error');
    };
    window.addEventListener('ej:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('ej:unauthorized', handleUnauthorized);
  }, [notify]);

  const login = useCallback(async (email, password) => {
    const res = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setStoredToken(res.data.token, res.data.refresh_token || null);
    setUser(res.data.user);
    if (res.data.mode) setStorageMode(res.data.mode);
    // Load bootstrap after setting token
    await loadBootstrap();
    return res.data;
  }, [loadBootstrap]);

  const signup = useCallback(async (email, password, full_name) => {
    const res = await apiRequest('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password, full_name }),
    });
    if (res.data.token) {
      setStoredToken(res.data.token, res.data.refresh_token || null);
      setUser(res.data.user);
      if (res.data.mode) setStorageMode(res.data.mode);
      await loadBootstrap();
    }
    return res.data;
  }, [loadBootstrap]);

  const logout = useCallback(async () => {
    await apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => null);
    clearStoredSession();
    setUser(null);
    setAccounts([]);
    setInstruments([]);
    setSettings(DEFAULT_SETTINGS);
  }, []);

  const instrumentsMap = useMemo(
    () => Object.fromEntries(instruments.map((i) => [String(i.symbol).toUpperCase(), i])),
    [instruments]
  );

  const contextValue = useMemo(
    () => ({
      user,
      storageMode,
      authLoading,
      settings,
      setSettings,
      accounts,
      setAccounts,
      instruments,
      instrumentsMap,
      setInstruments,
      loadBootstrap,
      login,
      signup,
      logout,
      notify,
      refreshTick,
      triggerRefresh,
    }),
    [
      user,
      storageMode,
      authLoading,
      settings,
      accounts,
      instruments,
      instrumentsMap,
      loadBootstrap,
      login,
      signup,
      logout,
      notify,
      refreshTick,
      triggerRefresh,
    ]
  );

  return (
    <AppContext.Provider value={contextValue}>
      {children}
      {toast && (
        <div
          className={`fixed bottom-4 right-4 z-50 border px-3.5 py-2 text-[12px] font-medium flex items-center gap-2 rounded-xs bg-elevated ${
            toast.type === 'error'
              ? 'border-loss/60 text-loss'
              : 'border-line text-ink'
          }`}
          role="status"
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              toast.type === 'error' ? 'bg-loss' : 'bg-profit'
            }`}
          />
          {toast.message}
        </div>
      )}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
