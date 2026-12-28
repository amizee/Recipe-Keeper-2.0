import { useCallback, useEffect, useState } from "react";

/**
 * Keeps the screen on while enabled. Browsers drop the lock whenever the page
 * is hidden (switching apps, locking the phone), so it's taken again on return.
 * If the lock can't be had, this turns itself off and sets an error. Leaving
 * the page that uses it lets the screen sleep again.
 */
export function useWakeLock() {
  const [enabled, setEnabled] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let lock: WakeLockSentinel | null = null;
    let requesting = false;
    let stopped = false;

    const acquire = async () => {
      if (stopped || requesting || document.visibilityState !== "visible") return;
      if (lock && !lock.released) return;
      requesting = true;
      try {
        const next = await navigator.wakeLock.request("screen");
        // Turned off, or left the page, while the request was still running.
        if (stopped) {
          void next.release();
          return;
        }
        lock = next;
        // The phone can also drop the lock while the page is still showing.
        next.addEventListener("release", () => void acquire());
      } catch {
        // Hidden mid-request: coming back to the page tries again.
        if (stopped || document.visibilityState !== "visible") return;
        setError("Couldn't keep the screen on. Check that battery saver is off.");
        setEnabled(false);
      } finally {
        requesting = false;
      }
    };

    const onVisibilityChange = () => void acquire();
    document.addEventListener("visibilitychange", onVisibilityChange);
    void acquire();

    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      void lock?.release();
    };
  }, [enabled]);

  const toggle = useCallback(() => {
    // Missing in older browsers, and on pages not served over HTTPS.
    if (!("wakeLock" in navigator)) {
      setError("This browser can't keep the screen on.");
      return;
    }
    setError(null);
    setEnabled((on) => !on);
  }, []);

  return { enabled, error, toggle };
}
