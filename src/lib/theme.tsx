import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

type Theme = "light" | "dark";

const STORAGE_KEY = "theme";

/**
 * Runs in <head> before the page paints, so a dark-mode visitor never sees a
 * flash of the light theme. Uses the saved choice, else the system setting.
 */
export const themeInitScript = `(function(){try{var t=localStorage.getItem("${STORAGE_KEY}");if(t!=="light"&&t!=="dark"){t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}document.documentElement.classList.toggle("dark",t==="dark")}catch(e){}})();`;

/**
 * Swaps the theme class with every element's own transitions switched off,
 * so the page changes in one step instead of piece by piece.
 */
function swapThemeClass(theme: Theme) {
  const root = document.documentElement;
  root.classList.add("theme-switching");
  root.classList.toggle("dark", theme === "dark");
  // Force the new colours to apply before transitions come back on.
  void getComputedStyle(root).backgroundColor;
  requestAnimationFrame(() => root.classList.remove("theme-switching"));
}

function applyTheme(theme: Theme) {
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (document.startViewTransition && !reduceMotion) {
    // The browser snapshots the old and new page and crossfades between them.
    document.startViewTransition(() => swapThemeClass(theme));
  } else {
    swapThemeClass(theme);
  }

  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Storage can be unavailable (private mode); the theme still applies for this visit.
  }
}

/** The current theme, and the theme a toggle would switch to. */
export function useTheme() {
  // The server can't know the theme, so the real value is read after mounting.
  const [theme, setTheme] = useState<Theme | null>(null);

  useEffect(() => {
    setTheme(document.documentElement.classList.contains("dark") ? "dark" : "light");
  }, []);

  const next: Theme = theme === "dark" ? "light" : "dark";
  const toggle = () => {
    applyTheme(next);
    setTheme(next);
  };

  return { theme, next, toggle };
}

/** Sun/moon button that switches between light and dark mode. */
export function ThemeToggle({ className }: { className: string }) {
  const { theme, next, toggle } = useTheme();

  return (
    <button
      type="button"
      onClick={toggle}
      className={className}
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
    >
      {theme === "dark" ? <Sun className="size-4.5" /> : <Moon className="size-4.5" />}
    </button>
  );
}
