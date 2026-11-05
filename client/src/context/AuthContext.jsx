import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../api/client';
import { clearApiCache } from '../api/client';
import { clearSession, getToken, getUser, saveSession } from '../utils/session';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => (getToken() ? getUser() : null));
  // With a cached session we render instantly (works offline / during server cold starts) and verify in the background.
  const [loading, setLoading] = useState(() => !!getToken() && !getUser());

  const persist = useCallback((token, u) => {
    saveSession(token, u);
    setUser(u);
  }, []);

  const logout = useCallback(() => {
    clearSession();
    clearApiCache();
    setUser(null);
  }, []);

  useEffect(() => {
    if (!getToken()) return;
    api
      .get('/auth/me')
      .then((r) => persist(null, r.data.user))
      .catch(() => {}) // offline / server asleep: keep the cached user
      .finally(() => setLoading(false));
  }, [persist]);

  useEffect(() => {
    window.addEventListener('cs:logout', logout);
    return () => window.removeEventListener('cs:logout', logout);
  }, [logout]);

  const login = async (identifier, password, reactivate = false) => {
    const { data } = await api.post('/auth/login', { identifier, password, reactivate });
    persist(data.token, data.user);
    return data.user;
  };

  // Sign-up no longer logs in: the server emails a 6-digit code and answers { needsVerification, email }.
  const register = async (form) => {
    const { data } = await api.post('/auth/register', form);
    return data;
  };

  const verifyEmail = async (email, otp) => {
    const { data } = await api.post('/auth/verify-email', { email, otp });
    persist(data.token, data.user);
    return data.user;
  };

  const updateUser = (u) => persist(null, u);

  return (
    <AuthContext.Provider value={{ user, loading, login, register, verifyEmail, logout, updateUser }}>{children}</AuthContext.Provider>
  );
}
