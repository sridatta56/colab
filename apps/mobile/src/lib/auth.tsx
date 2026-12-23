import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { MeResponse } from "@lms/shared";
import { api, getToken, setToken, setUnauthorizedHandler } from "./api";

interface AuthState {
  ready: boolean;
  me: MeResponse | null;
  signIn: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [me, setMe] = useState<MeResponse | null>(null);

  const refresh = useCallback(async () => {
    if (!(await getToken())) return setMe(null);
    try {
      setMe(await api<MeResponse>("GET", "/me"));
    } catch {
      // Keep the old state on network errors; 401 is handled below.
    }
  }, []);

  const signOut = useCallback(async () => {
    await setToken(null);
    setMe(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => void signOut());
    refresh().finally(() => setReady(true));
  }, [refresh, signOut]);

  const signIn = useCallback(
    async (token: string) => {
      await setToken(token);
      await refresh();
    },
    [refresh],
  );

  return <AuthContext.Provider value={{ ready, me, signIn, signOut, refresh }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
