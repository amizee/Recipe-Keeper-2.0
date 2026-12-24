import { useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { AuthField, AuthLayout, AuthSubmit, FormMessage } from "@/components/auth-layout";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({ meta: [{ title: "Choose a new password — Heirloom" }] }),
  component: ResetPasswordPage,
});

/** Opened from the reset email, whose link signs the user in. */
function ResetPasswordPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) setError(error.message);
    else navigate({ to: "/", replace: true });
  };

  if (!loading && !user) {
    return (
      <AuthLayout
        title="Link expired"
        description="This reset link is invalid or was already used. Ask for a new one from the sign in page."
      >
        <Link
          to="/login"
          className="inline-flex items-center gap-2 h-12 px-6 rounded-full bg-ink text-bone text-sm font-medium shadow-sm shadow-ink/10 transition duration-200 ease-out hover:-translate-y-0.5 hover:shadow-lg hover:shadow-ink/20 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
        >
          <ArrowLeft className="size-4" /> Back to sign in
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="New password" description="Choose a new password for your account.">
      <form onSubmit={submit} className="space-y-5">
        <AuthField
          id="password"
          label="New password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={setPassword}
        />
        {error && <FormMessage kind="error">{error}</FormMessage>}
        <div className="pt-1">
          <AuthSubmit busy={busy} disabled={busy || loading}>
            Save password
          </AuthSubmit>
        </div>
      </form>
    </AuthLayout>
  );
}
