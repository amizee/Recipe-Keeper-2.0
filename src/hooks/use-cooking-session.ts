import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/auth";
import type { Recipe } from "@/lib/recipes";
import { startAlarm, stopAlarm } from "@/lib/timer-alarm";

export type CookingTimer = {
  id: string;
  /** Position of the step it was started from. */
  step: number;
  label: string;
  /** When it finishes, or null while paused. A clock time stays right across reloads. */
  endsAt: number | null;
  /** Milliseconds left, used while paused. */
  remaining: number;
};

type Session = {
  /** The recipe as it was, to notice when it has been edited since. */
  fingerprint: string;
  updatedAt: number;
  /** True from Start cooking until Finish. */
  started: boolean;
  step: number | null;
  checked: Record<number, boolean>;
  servings: number;
  timers: CookingTimer[];
};

const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export const timeLeft = (timer: CookingTimer, now: number) =>
  Math.max(0, timer.endsAt === null ? timer.remaining : timer.endsAt - now);

const newSession = (recipe: Recipe, fingerprint: string): Session => ({
  fingerprint,
  updatedAt: 0,
  started: false,
  step: null,
  checked: {},
  servings: recipe.baseServings,
  timers: [],
});

function loadSession(key: string, fingerprint: string): Session | null {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null") as Session | null;
    if (saved?.fingerprint !== fingerprint) return null;
    return Date.now() - saved.updatedAt < MAX_AGE_MS ? saved : null;
  } catch {
    // Storage can be unavailable (private mode) or hold something unreadable.
    return null;
  }
}

/** Sounds the alarm while any timer is finished and hasn't been dismissed. */
function useTimerAlarm(timers: CookingTimer[]) {
  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      clearTimeout(timeout);
      const now = Date.now();
      const ends = timers.flatMap(({ endsAt }) => (endsAt === null ? [] : [endsAt]));
      if (ends.some((end) => end <= now)) startAlarm();
      else stopAlarm();
      const upcoming = ends.filter((end) => end > now);
      if (upcoming.length > 0) timeout = setTimeout(check, Math.min(...upcoming) - now);
    };
    check();
    // Browsers hold timeouts back in the background, so look again on return.
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(timeout);
      document.removeEventListener("visibilitychange", check);
    };
  }, [timers]);

  useEffect(() => stopAlarm, []);
}

/**
 * Progress through cooking a recipe: step, ticked ingredients, servings and
 * timers. It's kept on this device for a day, so a reload or a closed tab
 * doesn't lose it, and dropped if the recipe is edited.
 */
export function useCookingSession(recipe: Recipe) {
  const { user } = useAuth();
  const key = `heirloom-cooking:${user?.id}:${recipe.id}`;
  const fingerprint = useMemo(
    () => JSON.stringify([recipe.baseServings, recipe.ingredients, recipe.steps]),
    [recipe],
  );
  const [session, setSession] = useState(
    () => loadSession(key, fingerprint) ?? newSession(recipe, fingerprint),
  );
  // Edited while this page was open: the old positions may no longer line up.
  if (session.fingerprint !== fingerprint) setSession(newSession(recipe, fingerprint));

  useEffect(() => {
    try {
      if (session.updatedAt === 0) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(session));
    } catch {
      // Without storage, progress lasts until the page is closed.
    }
  }, [key, session]);

  useTimerAlarm(session.timers);

  const update = (change: (current: Session) => Partial<Session>) =>
    setSession((current) => ({ ...current, ...change(current), updatedAt: Date.now() }));
  const updateTimer = (id: string, change: (timer: CookingTimer) => CookingTimer) =>
    update(({ timers }) => ({ timers: timers.map((t) => (t.id === id ? change(t) : t)) }));

  return {
    started: session.started,
    step: session.step,
    checked: session.checked,
    servings: session.servings,
    timers: session.timers,
    start: () => update(({ step }) => ({ started: true, step: step ?? 0 })),
    finish: () => setSession(newSession(recipe, fingerprint)),
    setStep: (step: number | null) => update(() => ({ step })),
    setServings: (servings: number) => update(() => ({ servings: Math.max(1, servings) })),
    toggleChecked: (index: number) =>
      update(({ checked }) => ({ checked: { ...checked, [index]: !checked[index] } })),
    startTimer: (step: number, label: string, seconds: number) =>
      update(({ timers }) => {
        const id = `${step}:${seconds}`;
        if (timers.some((timer) => timer.id === id)) return {};
        const remaining = seconds * 1000;
        return {
          timers: [...timers, { id, step, label, remaining, endsAt: Date.now() + remaining }],
        };
      }),
    toggleTimer: (id: string) =>
      updateTimer(id, (timer) =>
        timer.endsAt === null
          ? { ...timer, endsAt: Date.now() + timer.remaining }
          : { ...timer, endsAt: null, remaining: timeLeft(timer, Date.now()) },
      ),
    /** One more minute, also for a timer that has already finished. */
    extendTimer: (id: string) =>
      updateTimer(id, (timer) => {
        const remaining = timeLeft(timer, Date.now()) + 60_000;
        return {
          ...timer,
          remaining,
          endsAt: timer.endsAt === null ? null : Date.now() + remaining,
        };
      }),
    removeTimer: (id: string) =>
      update(({ timers }) => ({ timers: timers.filter((timer) => timer.id !== id) })),
  };
}

export type CookingSession = ReturnType<typeof useCookingSession>;
