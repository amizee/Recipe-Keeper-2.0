import { Pause, Play, Plus, Timer, X } from "lucide-react";
import { useEffect, useReducer, useState } from "react";
import { timeLeft, type CookingSession, type CookingTimer } from "@/hooks/use-cooking-session";
import type { StepDuration } from "@/lib/step-timers";
import { unlockAlarm } from "@/lib/timer-alarm";

/** The current time, re-rendering to keep it current while something is counting down. */
function useNow(running: boolean) {
  const [, tick] = useReducer((count: number) => count + 1, 0);
  useEffect(() => {
    if (!running) return;
    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
  }, [running]);
  // Read on every render: a saved time would lag behind a timer that was just started.
  return Date.now();
}

/** "4:05" or "1:20:00". */
function formatClock(ms: number) {
  const total = Math.ceil(ms / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}`
    : `${minutes}:${seconds}`;
}

/** Starts a timer for each time written in the step. */
export function StepTimerButtons({
  durations,
  step,
  session,
}: {
  durations: StepDuration[];
  step: number;
  session: CookingSession;
}) {
  if (durations.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-3">
      {durations.map(({ label, seconds }) => {
        const started = session.timers.some(
          (t) => t.step === step && t.id === `${step}:${seconds}`,
        );
        return (
          <button
            key={seconds}
            type="button"
            disabled={started}
            onClick={() => {
              unlockAlarm();
              session.startTimer(step, label, seconds);
            }}
            className="inline-flex h-12 items-center gap-2 rounded-xl bg-accent-soft px-4 text-base font-medium text-accent ring-1 ring-accent/30 transition hover:ring-accent/60 disabled:opacity-60"
          >
            <Timer className="size-5" />
            {started ? `${label} timer on` : `Start ${label} timer`}
          </button>
        );
      })}
    </div>
  );
}

// Fully round: 22px at this height, which follows the card's 28px corner inside its 6px padding.
const CONTROL =
  "inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-card text-ink text-sm font-medium ring-1 ring-line hover:ring-ink/20 transition";

/** Every timer that's on. Tap one for its controls; a finished one shows them itself. */
export function TimerBar({
  session,
  className = "",
}: {
  session: CookingSession;
  className?: string;
}) {
  const { timers } = session;
  const now = useNow(timers.some((timer) => timer.endsAt !== null));
  const [openId, setOpenId] = useState<string | null>(null);
  if (timers.length === 0) return null;

  const isDone = (timer: CookingTimer) => timer.endsAt !== null && timeLeft(timer, now) === 0;

  return (
    <ul aria-label="Timers" className={`space-y-2 ${className}`}>
      {timers.map((timer) => {
        const done = isDone(timer);
        const paused = timer.endsAt === null;
        const name = `Step ${timer.step + 1} · ${timer.label}`;
        return (
          <li
            key={timer.id}
            className={`rounded-xl p-1.5 ring-1 ${
              done ? "bg-accent text-accent-foreground ring-accent" : "bg-muted text-ink ring-line"
            }`}
          >
            <button
              type="button"
              onClick={() => {
                unlockAlarm();
                setOpenId(openId === timer.id ? null : timer.id);
              }}
              aria-expanded={done || openId === timer.id}
              className="flex h-11 w-full items-center justify-between gap-3 rounded-full px-3.5 text-sm"
            >
              <span className="truncate font-medium">{name}</span>
              <span className="shrink-0 text-base font-medium tabular-nums">
                {done ? "Done" : `${paused ? "Paused " : ""}${formatClock(timeLeft(timer, now))}`}
              </span>
            </button>
            {done && (
              <span role="alert" className="sr-only">
                {name} timer finished
              </span>
            )}
            {(done || openId === timer.id) && (
              <div className="mt-1 flex gap-1.5">
                {!done && (
                  <button
                    type="button"
                    className={CONTROL}
                    onClick={() => session.toggleTimer(timer.id)}
                  >
                    {paused ? <Play className="size-4" /> : <Pause className="size-4" />}
                    {paused ? "Resume" : "Pause"}
                  </button>
                )}
                <button
                  type="button"
                  className={CONTROL}
                  onClick={() => session.extendTimer(timer.id)}
                >
                  <Plus className="size-4" /> 1 min
                </button>
                <button
                  type="button"
                  className={CONTROL}
                  onClick={() => session.removeTimer(timer.id)}
                >
                  <X className="size-4" /> {done ? "Dismiss" : "Cancel"}
                </button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
