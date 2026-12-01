import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { fetchAuthSession, signOut } from "aws-amplify/auth";
import { Hub } from "aws-amplify/utils";
import { authConfigured } from "./config";

type AuthState =
  | { status: "checking" | "anonymous" | "error" }
  | { status: "authenticated"; isAdmin: boolean; expiresAt: number };

interface AuthContextValue {
  status: AuthState["status"];
  isAdmin: boolean;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "checking" });
  const generation = useRef(0);
  const invalidate = useCallback(() => { ++generation.current; }, []);

  const refresh = useCallback(async () => {
    const current = ++generation.current;
    setState({ status: "checking" });
    try {
      if (!authConfigured) {
        if (current === generation.current) setState({ status: "anonymous" });
        return;
      }
      // Amplify restores/refreshes the session. Verify the access token before
      // trusting its group claim; decoding browser storage alone isn't enough.
      const session = await fetchAuthSession();
      const token = session.tokens?.accessToken;
      if (!token) {
        if (current === generation.current) setState({ status: "anonymous" });
        return;
      }
      const { verifyToken } = await import("./verifyToken");
      const verified = await verifyToken(token.toString());
      if (current === generation.current) {
        setState({
          status: "authenticated",
          ...verified,
        });
      }
    } catch {
      // Fail closed on network, refresh, signature, issuer, or expiry failures.
      if (current === generation.current) setState({ status: "error" });
    }
  }, []);

  const logout = useCallback(async () => {
    ++generation.current;
    setState({ status: "anonymous" });
    try {
      await signOut();
    } catch (error) {
      setState({ status: "error" });
      throw error;
    }
  }, []);

  useEffect(() => {
    const initialCheck = window.setTimeout(() => void refresh(), 0);
    const stopListening = Hub.listen("auth", ({ payload }) => {
      if (payload.event === "signedOut" || payload.event === "tokenRefresh_failure") {
        ++generation.current;
        setState({ status: payload.event === "signedOut" ? "anonymous" : "error" });
      } else if (payload.event === "signedIn") {
        void refresh();
      }
    });
    const onFocus = () => void refresh();
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key.startsWith("CognitoIdentityServiceProvider.")) {
        void refresh();
      }
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener("storage", onStorage);
    return () => {
      window.clearTimeout(initialCheck);
      invalidate();
      stopListening();
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("storage", onStorage);
    };
  }, [refresh, invalidate]);

  const expiresAt = state.status === "authenticated" ? state.expiresAt : null;
  useEffect(() => {
    if (expiresAt === null) return;
    const timer = window.setTimeout(() => void refresh(), Math.max(0, expiresAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [expiresAt, refresh]);

  return (
    <AuthContext.Provider value={{
      status: state.status,
      // Verification rejects expired tokens; the expiry timer clears this state.
      isAdmin: state.status === "authenticated" && state.isAdmin,
      refresh,
      logout,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("useAuth must be used within AuthProvider");
  return auth;
}
