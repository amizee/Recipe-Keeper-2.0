import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { ArrowLeft, Loader2 } from "lucide-react";
import { AuthLayout, FormMessage } from "@/components/auth-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { safeRedirect, useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase/client";

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): { redirect?: string; mode?: "sign-up" } => ({
    redirect: typeof search.redirect === "string" ? search.redirect : undefined,
    mode: search.mode === "sign-up" ? "sign-up" : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Sign in — Heirloom" },
      { name: "description", content: "Sign in to save recipes and keep your cook journal." },
    ],
  }),
  component: LoginPage,
});

type Mode = "sign-in" | "sign-up" | "forgot";

const COPY: Record<Mode, { title: string; description: string; submit: string }> = {
  "sign-in": {
    title: "Welcome back",
    description: "Sign in to your kitchen.",
    submit: "Sign in",
  },
  "sign-up": {
    title: "Create account",
    description: "Save recipes and keep a cook journal.",
    submit: "Create account",
  },
  forgot: {
    title: "Reset password",
    description: "We'll email you a link to choose a new one.",
    submit: "Send reset link",
  },
};

function LoginPage() {
  const { user, loading } = useAuth();
  const search = Route.useSearch();
  const redirect = safeRedirect(search.redirect);
  const router = useRouter();

  const [mode, setMode] = useState<Mode>(search.mode ?? "sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (user) router.history.replace(redirect);
  }, [user, redirect, router]);

  // An expired or already used email link comes back with the reason in the hash.
  useEffect(() => {
    const reason = new URLSearchParams(window.location.hash.slice(1)).get("error_description");
    if (reason) setError(reason);
  }, []);

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
    setInfo(null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);

    try {
      if (mode === "sign-in") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === "sign-up") {
        const returnTo = new URL("/login", window.location.origin);
        if (redirect !== "/") returnTo.searchParams.set("redirect", redirect);

        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: returnTo.toString() },
        });
        if (error) throw error;
        // No session means the project requires the email to be confirmed first.
        if (!data.session) {
          setInfo(
            `Check ${email} for a confirmation link. If you already have an account, sign in instead.`,
          );
        }
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setInfo(`If ${email} has an account, a reset link is on its way.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const copy = COPY[mode];

  return (
    <AuthLayout title={copy.title} description={copy.description}>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="h-11"
          />
        </div>

        {mode !== "forgot" && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="password">Password</Label>
              {mode === "sign-in" && (
                <button
                  type="button"
                  onClick={() => switchMode("forgot")}
                  className="text-xs text-muted-foreground hover:text-ink underline underline-offset-4"
                >
                  Forgot password?
                </button>
              )}
            </div>
            <Input
              id="password"
              type="password"
              autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="h-11"
            />
          </div>
        )}

        {error && <FormMessage kind="error">{error}</FormMessage>}
        {info && <FormMessage kind="info">{info}</FormMessage>}

        {/* Disabled until loaded, so the form can't submit before React handles it. */}
        <Button
          type="submit"
          disabled={busy || loading}
          className="w-full h-11 bg-ink text-bone hover:bg-ink/90"
        >
          {busy && <Loader2 className="animate-spin" />}
          {copy.submit}
        </Button>
      </form>

      <p className="mt-5 text-sm text-muted-foreground">
        {mode === "sign-in" ? "New here? " : "Already have an account? "}
        <button
          type="button"
          onClick={() => switchMode(mode === "sign-in" ? "sign-up" : "sign-in")}
          className="text-ink font-medium underline underline-offset-4"
        >
          {mode === "sign-in" ? "Create an account" : "Sign in"}
        </button>
      </p>

      <Link
        to="/"
        className="mt-8 inline-flex items-center gap-2 text-xs uppercase tracking-widest text-muted-foreground hover:text-ink"
      >
        <ArrowLeft className="size-3.5" /> Home
      </Link>
    </AuthLayout>
  );
}
