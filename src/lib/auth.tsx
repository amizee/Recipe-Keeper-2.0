import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase/client";

type AuthState = {
  user: User | null;
  /** True on the server and until the browser has read the saved session. */
  loading: boolean;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Fires once with the saved session, then on every sign-in and sign-out.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });

    return () => data.subscription.unsubscribe();
  }, []);

  const signOut = async () => {
    // "local" signs out this browser only, not the user's other devices.
    await supabase.auth.signOut({ scope: "local" });
  };

  return <AuthContext.Provider value={{ user, loading, signOut }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider.");
  return value;
}

/** Reachable while signed out. "/" shows the welcome page instead of the app. */
const PUBLIC_PATHS = ["/login", "/reset-password"];

export const isPublicPath = (pathname: string) =>
  PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));

/** Only allows paths within this app, so a crafted link can't redirect elsewhere. */
export function safeRedirect(value: unknown): string {
  if (typeof value !== "string" || !/^\/(?![/\\])/.test(value)) return "/";
  return isPublicPath(value.split(/[?#]/)[0]) ? "/" : value;
}

/** Search params for /login that bring the user back to `href` afterwards. */
export const loginSearch = (href: string) => ({ redirect: href === "/" ? undefined : href });
