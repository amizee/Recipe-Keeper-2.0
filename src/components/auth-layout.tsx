import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { ThemeToggle } from "@/lib/theme";

/**
 * The frame for sign in, sign up and password pages. On wider screens the form
 * sits on a card.
 */
export function AuthLayout({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="relative min-h-screen flex flex-col overflow-hidden bg-background text-foreground">
      {/* Faint dot grid, as on the welcome page */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(var(--line)_1px,transparent_1px)] bg-size-[22px_22px] [mask-image:radial-gradient(ellipse_70%_60%_at_50%_50%,black,transparent)]"
      />

      <header className="relative z-10 h-14 md:h-16 px-5 md:px-8 lg:px-10 flex items-center justify-between">
        <Link to="/" className="flex items-baseline gap-2">
          <span className="font-display text-xl md:text-2xl font-medium tracking-tight">
            Recipe Cooker
          </span>
          <span className="text-[11px] uppercase tracking-[0.25em] text-muted-foreground">2.0</span>
        </Link>
        <ThemeToggle className="size-9 grid place-items-center rounded-full text-muted-foreground hover:text-ink hover:bg-muted transition-colors" />
      </header>

      <main className="relative z-10 flex-1 grid place-items-center px-5 py-10 md:py-16">
        <div className="w-full max-w-sm md:max-w-md md:rounded-[28px] md:bg-card md:ring-1 md:ring-line md:shadow-2xl md:shadow-ink/10 md:p-10">
          {/* Keyed so the heading eases in when the page switches mode */}
          <div
            key={title}
            className="animate-in fade-in slide-in-from-bottom-2 duration-300 motion-reduce:animate-none"
          >
            <h1 className="font-display text-4xl md:text-5xl font-medium tracking-tight leading-[1.05]">
              {title}
            </h1>
            <p className="text-[15px] text-muted-foreground mt-3 mb-8">{description}</p>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}

/** A labelled text field in the auth style. Password fields get a show/hide button. */
export function AuthField({
  id,
  label,
  type,
  autoComplete,
  value,
  onChange,
  action,
}: {
  id: string;
  label: string;
  type: "email" | "password";
  autoComplete: string;
  value: string;
  onChange: (value: string) => void;
  /** Shown at the end of the label row, such as "Forgot password?". */
  action?: ReactNode;
}) {
  const [visible, setVisible] = useState(false);
  const isPassword = type === "password";

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        {action}
      </div>
      <div className="relative">
        <input
          id={id}
          type={isPassword && visible ? "text" : type}
          autoComplete={autoComplete}
          required
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={`w-full h-12 rounded-xl bg-card px-4 text-[15px] ring-1 ring-line shadow-xs shadow-ink/5 outline-none transition placeholder:text-muted-foreground hover:ring-ink/20 focus:ring-2 focus:ring-accent ${
            isPassword ? "pr-12" : ""
          }`}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? "Hide password" : "Show password"}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 size-9 grid place-items-center rounded-lg text-muted-foreground hover:text-ink hover:bg-muted transition-colors"
          >
            {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        )}
      </div>
    </div>
  );
}

/** The full-width submit button, lifting on hover like the welcome page's. */
export function AuthSubmit({
  busy,
  disabled,
  children,
}: {
  busy: boolean;
  disabled: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="submit"
      disabled={disabled}
      className="w-full h-12 rounded-full bg-ink text-bone text-sm font-medium inline-flex items-center justify-center gap-2 shadow-sm shadow-ink/10 transition duration-200 ease-out enabled:hover:-translate-y-0.5 enabled:hover:shadow-lg enabled:hover:shadow-ink/20 enabled:active:translate-y-0 enabled:active:shadow-sm disabled:opacity-60 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
    >
      {busy && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

export function FormMessage({ kind, children }: { kind: "error" | "info"; children: ReactNode }) {
  return (
    <p
      role={kind === "error" ? "alert" : "status"}
      className={`rounded-xl px-4 py-3 text-sm ring-1 animate-in fade-in duration-200 ${
        kind === "error"
          ? "bg-red-50 text-red-700 ring-red-200 dark:bg-red-950/40 dark:text-red-300 dark:ring-red-900/60"
          : "bg-accent-soft text-ink ring-accent/20"
      }`}
    >
      {children}
    </p>
  );
}
