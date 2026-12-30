import { useEffect, useState } from "react";

/**
 * Keeps the screen on while enabled. Browsers drop the lock whenever the page
 * is hidden (switching apps, locking the phone), so it's taken again on return.
 * Returns an error message if the lock can't be had. Leaving the page that uses
 * it lets the screen sleep again.
 */
export function useWakeLock(enabled: boolean): string | null {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    if (!enabled) return;
    // Missing in older browsers, and on pages not served over HTTPS.
    if (!("wakeLock" in navigator)) {
      setError("This browser can't keep the screen on.");
      return;
    }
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
        setError(null);
        // The phone can also drop the lock while the page is still showing.
        next.addEventListener("release", () => void acquire());
      } catch {
        // Hidden mid-request: coming back to the page tries again.
        if (stopped || document.visibilityState !== "visible") return;
        setError("Couldn't keep the screen on. Check that battery saver is off.");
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

  return error;
}
