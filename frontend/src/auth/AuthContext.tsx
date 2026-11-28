import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { api, refreshAccess, setAccessToken, setSessionExpiredHandler } from "../api/client";
import type { Me, Role } from "../api/types";

interface AuthState {
  user: Me | null;
  ready: boolean;
  login: (email: string, password: string) => Promise<Me>;
  logout: () => Promise<void>;
  reloadUser: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export const homeFor = (role: Role | string) =>
  role === "ADMIN" ? "/admin" : role === "TEACHER" ? "/teacher" : "/student";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Me | null>(null);
  const [ready, setReady] = useState(false);
  const qc = useQueryClient();

  useEffect(() => {
    setSessionExpiredHandler(() => setUser(null));
    // Restore the session from the refresh cookie on page load.
    refreshAccess()
      .then(async (token) => {
        if (token) setUser((await api.get<Me>("/me/")).data);
      })
      .finally(() => setReady(true));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const { data } = await api.post("/auth/login/", { email, password });
    setAccessToken(data.access);
    setUser(data.user);
    return data.user as Me;
  }, []);

  const logout = useCallback(async () => {
    await api.post("/auth/logout/").catch(() => undefined);
    setAccessToken(null);
    setUser(null);
    qc.clear();
  }, [qc]);

  const reloadUser = useCallback(async () => {
    setUser((await api.get<Me>("/me/")).data);
  }, []);

  const value = useMemo(() => ({ user, ready, login, logout, reloadUser }), [user, ready, login, logout, reloadUser]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth outside AuthProvider");
  return ctx;
}
