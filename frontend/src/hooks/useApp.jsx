import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { apiRequest, apiUrl, getStoredToken, setStoredToken, clearStoredSession } from '../services/api.js';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [storageMode, setStorageMode] = useState('local');
  const [authLoading, setAuthLoading] = useState(true);
  const [settings, setSettings] = useState({
    account_currency: 'USD',
    starting_balance: 10000,
    default_risk_percent: 1,
    default_instrument: 'XAUUSD',
    default_commission: 0,
    timezone: 'UTC',
    date_format: 'yyyy-MM-dd',
  });
  const [accounts, setAccounts] = useState([]);
  const [instruments, setInstruments] = useState([]);
  const [toast, setToast] = useState(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const notify = useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() });
    setTimeout(() => {
      setToast((prev) => (prev && Date.now() - prev.id >= 3400 ? null : prev));
    }, 3600);
  }, []);

  const triggerRefresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  const loadBootstrap = useCallback(async () => {
    try {
      const [settingsRes, accRes, instRes] = await Promise.all([
        apiRequest('/api/settings'),
        apiRequest('/api/accounts'),
        apiRequest('/api/instruments'),
      ]);
      if (settingsRes?.data) setSettings(settingsRes.data);
      if (accRes?.data) setAccounts(accRes.data);
      if (instRes?.data) setInstruments(instRes.data);
    } catch {
      // ignore if unauthorized
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const health = await fetch(apiUrl('/api/health')).then((r) => r.json()).catch(() => null);
        if (active && health?.storage_mode) setStorageMode(health.storage_mode);

        const token = getStoredToken();
        if (!token) {
          if (active) setAuthLoading(false);
          return;
        }
        const me = await apiRequest('/api/auth/me');
        if (active && me?.data?.user) {
          setUser(me.data.user);
          if (me.data.mode) setStorageMode(me.data.mode);
          await loadBootstrap();
        }
      } catch {
        clearStoredSession();
        if (active) setUser(null);
      } finally {
        if (active) setAuthLoading(false);
      }
    })();
    return () => { active = false; };
  }, [loadBootstrap]);

  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null);
      notify('Session expired — please sign in again', 'error');
    };
    window.addEventListener('ej:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('ej:unauthorized', handleUnauthorized);
  }, [notify]);

  const login = async (email, password) => {
    const res = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setStoredToken(res.data.token, res.data.refresh_token || null);
    setUser(res.data.user);
    setStorageMode(res.data.mode || storageMode);
    await loadBootstrap();
    return res.data;
  };

  const signup = async (email, password, full_name) => {
    const res = await apiRequest('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password, full_name }),
    });
    if (res.data.token) {
      setStoredToken(res.data.token, res.data.refresh_token || null);
      setUser(res.data.user);
      setStorageMode(res.data.mode || storageMode);
      await loadBootstrap();
    }
    return res.data;
  };

  const logout = async () => {
    await apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => null);
    clearStoredSession();
    setUser(null);
  };

  const instrumentsMap = Object.fromEntries(
    instruments.map((i) => [String(i.symbol).toUpperCase(), i])
  );

  return (
    <AppContext.Provider
      value={{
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
      }}
    >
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
