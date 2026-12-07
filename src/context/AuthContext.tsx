import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { authService } from "../services/auth";

import {
  setSessionExpiredHandler,
  tokenStore,
} from "../services/api";

import type {
  UserLogin,
  UserRegister,
  UserOut,
} from "../types/auth";

/* ---------- CONTEXT TYPES ---------- */

interface AuthContextValue {
  user: UserOut | null;
  isAuthenticated: boolean;
  isInitializing: boolean;
  initializationError: string | null;

  login: (data: UserLogin) => Promise<UserOut>;
  register: (data: UserRegister) => Promise<UserOut>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;

  refreshUser: () => Promise<UserOut>;
  restoreSession: () => Promise<void>;

  getAccessToken: () => string | null;
}

interface AuthProviderProps {
  children: ReactNode;
}

/* ---------- AUTH CONTEXT ---------- */

export const AuthContext =
  createContext<AuthContextValue | undefined>(
    undefined
  );

/* ---------- AUTH PROVIDER ---------- */

export function AuthProvider({
  children,
}: AuthProviderProps) {
  const [user, setUser] =
    useState<UserOut | null>(null);

  const [isInitializing, setIsInitializing] =
    useState(true);

  const [
    initializationError,
    setInitializationError,
  ] = useState<string | null>(null);

  const sessionVersion = useRef(0);

  /* ---------- RESTORE SESSION ---------- */

  const loadSession = useCallback(
    async (version: number): Promise<void> => {
      try {
        const restoredUser =
          await authService.restoreSession();

        if (version === sessionVersion.current) {
          setUser(restoredUser);
        }
      } catch (error) {
        if (version === sessionVersion.current) {
          setInitializationError(
            error instanceof Error
              ? error.message
              : "Unable to restore your session."
          );
        }
      } finally {
        if (version === sessionVersion.current) {
          setIsInitializing(false);
        }
      }
    },
    []
  );

  const restoreSession = useCallback(
    async (): Promise<void> => {
      const version = ++sessionVersion.current;

      setIsInitializing(true);
      setInitializationError(null);

      await loadSession(version);
    },
    [loadSession]
  );

  /* ---------- INITIALIZATION ---------- */

  useEffect(() => {
    setSessionExpiredHandler(() => {
      sessionVersion.current += 1;

      setUser(null);
      setInitializationError(null);
      setIsInitializing(false);
    });

    const version = ++sessionVersion.current;

    void loadSession(version);

    return () => {
      sessionVersion.current += 1;
      setSessionExpiredHandler(null);
    };
  }, [loadSession]);

  /* ---------- LOGIN ---------- */

  const login = useCallback(
    async (data: UserLogin): Promise<UserOut> => {
      const version = ++sessionVersion.current;

      const authenticatedUser =
        await authService.login(data);

      if (version === sessionVersion.current) {
        setUser(authenticatedUser);
        setInitializationError(null);
        setIsInitializing(false);
      }

      return authenticatedUser;
    },
    []
  );

  /* ---------- REGISTER ---------- */

  const register = useCallback(
    async (
      data: UserRegister
    ): Promise<UserOut> => {
      return authService.register(data);
    },
    []
  );

  /* ---------- LOGOUT ---------- */

  const logout = useCallback(async () => {
    sessionVersion.current += 1;

    try {
      await authService.logout();
    } finally {
      setUser(null);
      setInitializationError(null);
      setIsInitializing(false);
    }
  }, []);

  /* ---------- LOGOUT ALL ---------- */

  const logoutAll = useCallback(async () => {
    sessionVersion.current += 1;

    try {
      await authService.logoutAll();
    } finally {
      setUser(null);
      setInitializationError(null);
      setIsInitializing(false);
    }
  }, []);

  /* ---------- REFRESH USER ---------- */

  const refreshUser = useCallback(
    async (): Promise<UserOut> => {
      const version = sessionVersion.current;

      const updatedUser =
        await authService.me();

      if (version === sessionVersion.current) {
        setUser(updatedUser);
      }

      return updatedUser;
    },
    []
  );

  /* ---------- ACCESS TOKEN ---------- */

  const getAccessToken = useCallback(
    (): string | null => {
      return tokenStore.access;
    },
    []
  );

  /* ---------- CONTEXT VALUE ---------- */

  const value = useMemo<AuthContextValue>(
    () => ({
      user,

      isAuthenticated: user !== null,

      isInitializing,
      initializationError,

      login,
      register,
      logout,
      logoutAll,

      refreshUser,
      restoreSession,
      getAccessToken,
    }),
    [
      user,
      isInitializing,
      initializationError,
      login,
      register,
      logout,
      logoutAll,
      refreshUser,
      restoreSession,
      getAccessToken,
    ]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}