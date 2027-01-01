import { Link, useRouterState } from "@tanstack/react-router";
import { Home, BookOpen, Plus, ScanLine, Images } from "lucide-react";
import type { ReactNode } from "react";
import { AccountMenu } from "@/components/account-menu";
import { ThemeToggle } from "@/lib/theme";
import { Wordmark } from "@/components/wordmark";

type NavItem = {
  to: "/" | "/library" | "/import" | "/journal";
  label: string;
  icon: typeof Home;
  primary?: boolean;
};

const navItems: NavItem[] = [
  { to: "/", label: "Home", icon: Home },
  { to: "/library", label: "Library", icon: BookOpen },
  { to: "/import", label: "Add", icon: Plus, primary: true },
  { to: "/journal", label: "Journal", icon: Images },
];

export function AppShell({
  children,
  hasPageBar = false,
}: {
  children: ReactNode;
  /** The page has its own bar right under the top bar, which draws the background and line for both. */
  hasPageBar?: boolean;
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Desktop top bar */}
      <header
        className={`hidden lg:flex sticky top-0 z-40 border-b ${
          hasPageBar ? "border-transparent" : "bg-background/80 backdrop-blur-md border-line"
        }`}
      >
        <div className="mx-auto w-full max-w-7xl px-10 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <Wordmark className="text-[1.75rem]" />
          </Link>
          <nav className="flex items-center gap-1">
            {[
              { to: "/", label: "Home" },
              { to: "/library", label: "Library" },
              { to: "/journal", label: "Journal" },
            ].map((item) => {
              const active = pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`px-4 h-9 rounded-full text-sm font-medium flex items-center transition-colors ${
                    active
                      ? "bg-ink text-bone"
                      : "text-muted-foreground hover:text-ink hover:bg-muted"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="flex items-center gap-2">
            <Link
              to="/import"
              className="h-9 px-4 bg-accent text-accent-foreground rounded-full text-sm font-medium flex items-center gap-2 hover:opacity-90 transition-opacity"
            >
              <Plus className="size-4" /> Import recipe
            </Link>
            <ThemeToggle className="size-9 grid place-items-center rounded-full text-muted-foreground hover:text-ink hover:bg-muted transition-colors" />
            <AccountMenu className="size-9 grid place-items-center rounded-full text-muted-foreground hover:text-ink hover:bg-muted transition-colors" />
          </div>
        </div>
      </header>

      <main className="pb-24 lg:pb-12">{children}</main>

      {/* Mobile bottom nav */}
      <nav className="lg:hidden fixed bottom-4 left-1/2 -translate-x-1/2 z-50 bg-ink text-bone rounded-full shadow-2xl shadow-ink/20 ring-1 ring-black/5 px-2 py-2 flex items-center gap-1">
        {navItems.map((item) => {
          const active = pathname === item.to;
          const Icon = item.icon;
          if (item.primary) {
            return (
              <Link
                key={item.to}
                to={item.to}
                className="size-11 -my-2 rounded-full bg-accent text-accent-foreground grid place-items-center ring-4 ring-ink"
                aria-label={item.label}
              >
                <Icon className="size-5" />
              </Link>
            );
          }
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`size-11 grid place-items-center rounded-full transition-colors ${
                active ? "bg-bone/15 text-bone" : "text-bone/60"
              }`}
              aria-label={item.label}
            >
              <Icon className="size-4.5" />
            </Link>
          );
        })}
        <AccountMenu
          themeToggle
          className="size-11 grid place-items-center rounded-full text-bone/60"
        />
      </nav>
    </div>
  );
}
