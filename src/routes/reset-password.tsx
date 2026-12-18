import { useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { AuthLayout, FormMessage } from "@/components/auth-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
        description="This reset link is invalid or was already used."
      >
        <Link to="/login" className="text-sm font-medium underline underline-offset-4">
          Back to sign in
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="New password" description="Choose a new password for your account.">
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="password">New password</Label>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="h-11"
          />
        </div>
        {error && <FormMessage kind="error">{error}</FormMessage>}
        <Button
          type="submit"
          disabled={busy || loading}
          className="w-full h-11 bg-ink text-bone hover:bg-ink/90"
        >
          {busy && <Loader2 className="animate-spin" />}
          Save password
        </Button>
      </form>
    </AuthLayout>
  );
}
