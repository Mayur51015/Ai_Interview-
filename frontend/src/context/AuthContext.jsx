import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../services/supabase';
import { authAPI } from '../api';

export const AUTH_STATES = {
  INITIALIZING: 'INITIALIZING',
  AUTHENTICATED: 'AUTHENTICATED',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  SESSION_EXPIRED: 'SESSION_EXPIRED',
};

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [authState, setAuthState] = useState(AUTH_STATES.INITIALIZING);
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Prevent multiple concurrent syncWithBackend calls while letting callers await the shared promise
  const syncingPromiseRef = useRef(null);

  // Sync user profile, MySQL records, and RBAC roles from backend
  const syncWithBackend = useCallback(async (tokenOverride = null) => {
    if (syncingPromiseRef.current) return syncingPromiseRef.current;

    const syncTask = (async () => {
      try {
        let token = tokenOverride;
        if (!token) {
          const { data: { session: s } } = await supabase.auth.getSession();
          token = s?.access_token || localStorage.getItem('accessToken');
        }
        if (!token) {
          setAuthState(AUTH_STATES.UNAUTHENTICATED);
          return null;
        }

        const res = await authAPI.getMe(token);
        if (res?.data?.data?.user) {
          localStorage.setItem('accessToken', token);
          setUser(res.data.data.user);
          setAuthState(AUTH_STATES.AUTHENTICATED);
          return res.data.data.user;
        }
        return null;
      } catch (err) {
        // If backend explicitly rejected this token with 401, clean up session state cleanly
        if (err.response?.status === 401) {
          setSession(null);
          setUser(null);
          setAuthState(AUTH_STATES.UNAUTHENTICATED);
          localStorage.removeItem('accessToken');
          await supabase.auth.signOut().catch(() => {});
        }
        return null;
      } finally {
        syncingPromiseRef.current = null;
      }
    })();

    syncingPromiseRef.current = syncTask;
    return syncTask;
  }, []);

  // Listen to Supabase Auth state changes (Single Authoritative Subscription)
  useEffect(() => {
    let isMounted = true;

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, newSession) => {
      if (!isMounted) return;

      switch (event) {
        case 'INITIAL_SESSION': {
          let activeSession = newSession;
          setSession(activeSession);
          if (activeSession?.access_token) {
            localStorage.setItem('accessToken', activeSession.access_token);
            const synced = await syncWithBackend(activeSession.access_token);
            if (isMounted) {
              if (synced) {
                setAuthState(AUTH_STATES.AUTHENTICATED);
              } else {
                setSession(null);
                setUser(null);
                setAuthState(AUTH_STATES.UNAUTHENTICATED);
                localStorage.removeItem('accessToken');
              }
            }
          } else {
            // Check fallback token in localStorage
            const fallbackToken = localStorage.getItem('accessToken');
            if (fallbackToken) {
              const synced = await syncWithBackend(fallbackToken);
              if (isMounted) {
                if (synced) {
                  setAuthState(AUTH_STATES.AUTHENTICATED);
                } else {
                  setSession(null);
                  setUser(null);
                  setAuthState(AUTH_STATES.UNAUTHENTICATED);
                  localStorage.removeItem('accessToken');
                }
              }
            } else {
              if (isMounted) {
                setSession(null);
                setUser(null);
                setAuthState(AUTH_STATES.UNAUTHENTICATED);
              }
            }
          }
          if (isMounted) setLoading(false);
          break;
        }

        case 'SIGNED_IN':
        case 'TOKEN_REFRESHED': {
          setSession(newSession);
          if (newSession?.access_token) {
            localStorage.setItem('accessToken', newSession.access_token);
            const synced = await syncWithBackend(newSession.access_token);
            if (isMounted) {
              if (synced) {
                setAuthState(AUTH_STATES.AUTHENTICATED);
              } else {
                setSession(null);
                setUser(null);
                setAuthState(AUTH_STATES.UNAUTHENTICATED);
                localStorage.removeItem('accessToken');
              }
              setLoading(false);
            }
          } else {
            if (isMounted) {
              setSession(null);
              setUser(null);
              setAuthState(AUTH_STATES.UNAUTHENTICATED);
              setLoading(false);
            }
          }
          break;
        }

        case 'SIGNED_OUT':
          if (isMounted) {
            localStorage.removeItem('accessToken');
            setSession(null);
            setUser(null);
            setAuthState(AUTH_STATES.UNAUTHENTICATED);
            setLoading(false);
          }
          break;

        case 'USER_UPDATED':
          setSession(newSession);
          if (newSession?.access_token) {
            localStorage.setItem('accessToken', newSession.access_token);
            await syncWithBackend(newSession.access_token);
          }
          break;

        default:
          if (isMounted && !newSession) {
            setSession(null);
            setUser(null);
            setAuthState(AUTH_STATES.UNAUTHENTICATED);
            setLoading(false);
          }
          break;
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [syncWithBackend]);

  const login = useCallback(async (email, password) => {
    let sessionData = null;
    let authError = null;

    // 1. Primary: Supabase Auth
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) {
        authError = error;
      } else {
        sessionData = data;
      }
    } catch (err) {
      authError = err;
    }

    // 2. Network/DNS Fallback: If Supabase Auth fails due to DNS/network (ERR_NAME_NOT_RESOLVED, fetch failed), try backend login
    if (!sessionData && authError) {
      const isNetError = (
        authError.message?.includes('fetch failed') ||
        authError.message?.includes('Failed to fetch') ||
        authError.message?.includes('network') ||
        authError.message?.includes('resolve') ||
        authError.name === 'AuthRetryableFetchError'
      );

      if (isNetError) {
        try {
          const res = await authAPI.login({ email, password });
          if (res?.data?.data?.user && res.data.data.accessToken) {
            const backendUser = res.data.data.user;
            const token = res.data.data.accessToken;
            localStorage.setItem('accessToken', token);
            setUser(backendUser);
            setAuthState(AUTH_STATES.AUTHENTICATED);
            return backendUser;
          }
        } catch {
          // Fall through
        }
      }
      throw authError;
    }

    setSession(sessionData.session);

    // Sync with backend using the explicit session access token
    const token = sessionData.session?.access_token;
    if (token) {
      localStorage.setItem('accessToken', token);
    }
    const syncedUser = await syncWithBackend(token);

    if (!syncedUser) {
      setSession(null);
      setUser(null);
      setAuthState(AUTH_STATES.UNAUTHENTICATED);
      localStorage.removeItem('accessToken');
      throw new Error('Authentication succeeded with identity provider, but backend profile synchronization failed.');
    }

    return syncedUser;
  }, [syncWithBackend]);

  const register = useCallback(async (name, email, password, extraData = {}) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          name,
          full_name: name,
          ...extraData,
        },
      },
    });
    if (error) throw error;
    return data;
  }, []);

  const loginWithGoogle = useCallback(async () => {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/dashboard`,
      },
    });
    if (error) throw error;
    return data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authAPI.logout().catch(() => {});
      await supabase.auth.signOut();
    } catch {
      // Ignore errors on signout
    }
    localStorage.removeItem('accessToken');
    setSession(null);
    setUser(null);
    setAuthState(AUTH_STATES.UNAUTHENTICATED);
  }, []);

  const resetPassword = useCallback(async (email) => {
    const { data, error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) throw error;
    return data;
  }, []);

  const updatePassword = useCallback(async (newPassword) => {
    const { data, error } = await supabase.auth.updateUser({
      password: newPassword,
    });
    if (error) throw error;
    return data;
  }, []);

  const updateUser = useCallback((updates) => {
    setUser((prev) => (prev ? { ...prev, ...updates } : updates));
  }, []);

  const value = {
    authState,
    session,
    user,
    loading,
    isAuthenticated: authState === AUTH_STATES.AUTHENTICATED && !!user,
    roles: user?.roles || ['Candidate'],
    permissions: user?.permissions || [],
    login,
    register,
    loginWithGoogle,
    logout,
    resetPassword,
    updatePassword,
    syncWithBackend,
    updateUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export default AuthContext;
