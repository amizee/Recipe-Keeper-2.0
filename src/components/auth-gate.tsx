import { useEffect, useRef, type ReactNode } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { Welcome } from "@/components/welcome";
import { isPublicPath, loginSearch, useAuth } from "@/lib/auth";

/**
 * The login wall. Signed out, "/" shows the welcome page and every other app
 * page sends you to /login. This only decides what the UI shows; the data
 * itself is protected by the row level security policies in supabase/migrations.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const { user, loading, signingOut } = useAuth();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => (s.resolvedLocation ?? s.location).pathname });
  const href = useRouterState({ select: (s) => (s.resolvedLocation ?? s.location).href });
  const wasSignedIn = useRef(false);

  const isHome = pathname === "/";
  const allowed = Boolean(user) || isPublicPath(pathname) || isHome;

  useEffect(() => {
    if (loading) return;
    if (user) {
      wasSignedIn.current = true;
      return;
    }

    // Just signed out: go to the welcome page rather than the login form.
    const justSignedOut = wasSignedIn.current;
    wasSignedIn.current = false;
    if (allowed) return;

    if (justSignedOut) navigate({ to: "/", replace: true });
    else navigate({ to: "/login", search: loginSearch(href), replace: true });
  }, [loading, user, allowed, href, navigate]);

  if (signingOut) return <Spinner label="Signing out" />;
  if (loading && !isPublicPath(pathname)) return <Spinner />;
  if (!user && isHome) return <Welcome />;
  if (!allowed) return <Spinner />;
  return children;
}

function Spinner({ label }: { label?: string }) {
  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center gap-3 bg-background animate-in fade-in duration-200"
      role="status"
    >
      <Loader2 className="size-6 animate-spin text-muted-foreground" />
      {label ? (
        <span className="text-sm text-muted-foreground">{label}…</span>
      ) : (
        <span className="sr-only">Loading</span>
      )}
    </div>
  );
}
