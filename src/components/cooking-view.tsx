import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ArrowLeft, ArrowRight, Check, ListChecks, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { StepTimerButtons, TimerBar } from "@/components/cooking-timers";
import { IngredientChecklist } from "@/components/ingredient-checklist";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { CookingSession } from "@/hooks/use-cooking-session";
import { useWakeLock } from "@/hooks/use-wake-lock";
import type { Recipe } from "@/lib/recipes";
import { findDurations } from "@/lib/step-timers";

/** A quick second tap on Next shouldn't land on the Finish that replaces it. */
const FINISH_GUARD_MS = 600;

const BOTTOM_BUTTON =
  "h-14 rounded-xl flex items-center justify-center gap-2 text-base font-medium transition";

/** Cooking mode: one step at a time on the whole screen, which stays on. */
export function CookingView({
  recipe,
  session,
  onClose,
}: {
  recipe: Recipe;
  session: CookingSession;
  onClose: () => void;
}) {
  const wakeLockError = useWakeLock(true);
  const [showIngredients, setShowIngredients] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const steppedAt = useRef(0);

  const count = recipe.steps.length;
  const current = Math.min(session.step ?? 0, count - 1);
  const step = recipe.steps[current];
  const durations = useMemo(() => findDurations(step.content), [step.content]);
  const scale = session.servings / recipe.baseServings;
  const isLast = current === count - 1;

  const goTo = (next: number) => {
    if (next < 0 || next >= count) return;
    steppedAt.current = Date.now();
    setShowIngredients(false);
    session.setStep(next);
  };

  const finish = () => {
    session.finish();
    onClose();
  };

  const next = () => {
    if (!isLast) goTo(current + 1);
    else if (Date.now() - steppedAt.current < FINISH_GUARD_MS) return;
    else if (session.timers.length > 0) setConfirmFinish(true);
    else finish();
  };

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        {/* Radix locks the page's scrolling through the overlay. Without it the page moves
            behind this view, and the phone's toolbar with it. It's as tall as the screen
            gets with that toolbar hidden, so the page never shows underneath. */}
        <DialogPrimitive.Overlay className="fixed inset-x-0 top-0 z-50 h-lvh bg-background" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          onKeyDown={(event) => {
            // The finish question is inside this one for React, but not on the page.
            if (!event.currentTarget.contains(event.target as Node)) return;
            if (event.key === "ArrowLeft") goTo(current - 1);
            if (event.key === "ArrowRight") goTo(current + 1);
          }}
          className="fixed inset-x-0 top-0 z-50 h-dvh flex flex-col bg-background text-foreground outline-none animate-in fade-in-0 duration-200"
        >
          <header className="pt-[env(safe-area-inset-top)]">
            <div className="mx-auto flex w-full max-w-3xl items-center gap-2 p-2 md:py-4">
              <DialogPrimitive.Close
                className="size-11 shrink-0 grid place-items-center rounded-full text-ink hover:bg-muted transition-colors"
                aria-label="Close cooking mode"
                title="Close"
              >
                <X className="size-5" />
              </DialogPrimitive.Close>
              <DialogPrimitive.Title className="min-w-0 flex-1 truncate font-display text-lg font-medium">
                {recipe.title}
              </DialogPrimitive.Title>
              <span className="shrink-0 pr-3 text-sm tabular-nums text-muted-foreground">
                Step {current + 1} of {count}
              </span>
            </div>
            <div className="h-1 bg-muted" aria-hidden>
              <div
                className="h-full bg-accent transition-[width]"
                style={{ width: `${((current + 1) / count) * 100}%` }}
              />
            </div>
            {wakeLockError && (
              <p
                role="status"
                className="bg-note px-4 py-2 text-center text-xs text-note-foreground"
              >
                {wakeLockError}
              </p>
            )}
          </header>

          {/* The key starts each step scrolled to its top. */}
          <div
            key={showIngredients ? "ingredients" : current}
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain"
          >
            <div className="mx-auto w-full max-w-3xl px-5 py-6 md:py-10">
              {showIngredients ? (
                <>
                  <h2 className="font-display text-2xl font-medium mb-6">
                    Ingredients{" "}
                    <span className="text-sm text-muted-foreground">for {session.servings}</span>
                  </h2>
                  <IngredientChecklist
                    ingredients={recipe.ingredients}
                    scale={scale}
                    checked={session.checked}
                    onToggle={session.toggleChecked}
                  />
                </>
              ) : (
                <div className="space-y-7">
                  <div aria-live="polite">
                    {step.section && (
                      <h2 className="font-display text-base font-medium text-accent mb-3">
                        {step.section}
                      </h2>
                    )}
                    <p className="text-2xl md:text-3xl leading-relaxed md:leading-relaxed text-ink text-pretty wrap-break-word">
                      {step.content}
                    </p>
                  </div>

                  <StepTimerButtons durations={durations} step={current} session={session} />
                </div>
              )}
            </div>
          </div>

          <footer className="border-t border-line pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <div className="mx-auto w-full max-w-3xl px-3 pt-3">
              <TimerBar session={session} className="mb-3 max-h-[35dvh] overflow-y-auto p-px" />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowIngredients(!showIngredients)}
                  aria-pressed={showIngredients}
                  aria-label="Ingredients"
                  className={`${BOTTOM_BUTTON} px-4 ring-1 ${
                    showIngredients
                      ? "bg-accent-soft text-accent ring-accent/30"
                      : "bg-card ring-line hover:ring-ink/20"
                  }`}
                >
                  <ListChecks className="size-5" />
                  <span className="hidden sm:inline">Ingredients</span>
                </button>
                <button
                  type="button"
                  onClick={() => goTo(current - 1)}
                  // Not disabled, which would drop keyboard focus out of the view.
                  aria-disabled={current === 0}
                  className={`${BOTTOM_BUTTON} flex-1 bg-card ring-1 ring-line hover:ring-ink/20 aria-disabled:opacity-40`}
                >
                  <ArrowLeft className="size-5" /> Back
                </button>
                <button
                  type="button"
                  onClick={next}
                  className={`${BOTTOM_BUTTON} flex-[1.5] bg-accent text-accent-foreground hover:opacity-90`}
                >
                  {isLast ? "Finish" : "Next"}
                  {isLast ? <Check className="size-5" /> : <ArrowRight className="size-5" />}
                </button>
              </div>
            </div>
          </footer>

          <AlertDialog open={confirmFinish} onOpenChange={setConfirmFinish}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Finish cooking?</AlertDialogTitle>
                <AlertDialogDescription>
                  You still have a timer on. Finishing cancels it and clears your progress.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep cooking</AlertDialogCancel>
                <AlertDialogAction
                  onClick={finish}
                  className="bg-accent text-accent-foreground hover:bg-accent/90"
                >
                  Finish
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
