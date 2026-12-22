import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api, {
  clearSessionStorage,
  getStoredAccessToken,
  getStoredRefreshToken,
  getStoredUser,
  setSessionStorage,
} from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => getStoredUser());
  const [loading, setLoading] = useState(() => Boolean(getStoredAccessToken()));

  const refreshProfile = useCallback(async () => {
    const tok = getStoredAccessToken();
    if (!tok) {
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const res = await api.get('/auth/me');
      setUser(res.data);
      localStorage.setItem('sentinel_user', JSON.stringify(res.data));
      return res.data;
    } catch {
      clearSessionStorage();
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshProfile();
    const onExpired = () => {
      clearSessionStorage();
      setUser(null);
    };
    window.addEventListener('sentinel:session-expired', onExpired);
    return () => window.removeEventListener('sentinel:session-expired', onExpired);
  }, [refreshProfile]);

  const login = async (username_or_email, password) => {
    const res = await api.post('/auth/login', { username_or_email, password });
    setSessionStorage(res.data);
    setUser(res.data.user);
    return res.data;
  };

  const register = async (payload) => {
    const res = await api.post('/auth/register', payload);
    return res.data;
  };

  const logout = async () => {
    const refresh_token = getStoredRefreshToken();
    try {
      if (refresh_token) {
        await api.post('/auth/logout', { refresh_token });
      }
    } catch {
      // ignore errors on logout cleanup
    } finally {
      clearSessionStorage();
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, setUser, loading, login, register, logout, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
