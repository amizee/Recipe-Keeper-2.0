import type { ReactNode } from "react";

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
    <main className="min-h-screen grid place-items-center bg-background text-foreground px-5 py-8 md:py-12">
      <div className="w-full max-w-sm">
        <p className="font-display text-xl md:text-2xl font-medium tracking-tight mb-6 md:mb-10">
          Recipe Cooker
        </p>
        <h1 className="font-display text-3xl md:text-4xl font-medium tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground mt-2 mb-6 md:mb-8">{description}</p>
        {children}
      </div>
    </main>
  );
}

export function FormMessage({ kind, children }: { kind: "error" | "info"; children: ReactNode }) {
  return (
    <p
      role={kind === "error" ? "alert" : "status"}
      className={`rounded-xl border px-4 py-3 text-sm ${
        kind === "error"
          ? "border-red-300 bg-red-50 text-red-700"
          : "border-emerald-300 bg-emerald-50 text-emerald-700"
      }`}
    >
      {children}
    </p>
  );
}
