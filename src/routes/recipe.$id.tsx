import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { CookingModeSwitch } from "@/components/cooking-mode-switch";
import { DeleteRecipeButton } from "@/components/delete-recipe-button";
import { LogCookDialog } from "@/components/log-cook-dialog";
import { RecipeImage } from "@/components/recipe-image";
import { ShareRecipeMenu } from "@/components/share-recipe-menu";
import {
  useAddCookNote,
  useCookNotes,
  useDeleteCookNote,
  useUpdateCookNote,
  type CookNote,
} from "@/lib/cook-notes";
import { useRecipe, useSetFavourite, type Ingredient, type Recipe, type Step } from "@/lib/recipes";
import { Minus, Pencil, Plus, ArrowLeft, Heart, Check, Plus as PlusIcon, X } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

// Recipes are private, so they load in the browser once the user's session is known.
// The server can't see the session, which is why there's no route loader here.
export const Route = createFileRoute("/recipe/$id")({
  head: () => ({ meta: [{ title: "Heirloom" }] }),
  component: RecipePage,
});

function RecipePage() {
  const { id } = Route.useParams();
  const { data: recipe, isPending, error } = useRecipe(id);

  if (isPending) {
    return (
      <AppShell>
        <div className="mx-auto w-full max-w-7xl px-5 pt-12 lg:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-[420px_1fr] gap-8 lg:gap-16">
            <div className="aspect-4/5 rounded-3xl bg-muted animate-pulse" />
            <div className="space-y-4">
              <div className="h-12 w-3/4 rounded-xl bg-muted animate-pulse" />
              <div className="h-5 w-1/2 rounded-lg bg-muted animate-pulse" />
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

  if (error || !recipe) {
    return (
      <AppShell>
        <div className="text-center py-32">
          <p className="text-muted-foreground">
            {error ? `Couldn't load this recipe: ${error.message}` : "Recipe not found."}
          </p>
          <Link
            to="/library"
            className="inline-block mt-4 text-sm font-medium underline underline-offset-4"
          >
            Back to library
          </Link>
        </div>
      </AppShell>
    );
  }

  return <RecipeView recipe={recipe} />;
}

// A bullet ("-", "*", "•") or a number ("1." or "1)") that starts a point.
const NOTE_MARKER = /^\s*(?:[-*•]|\d+[.)])\s+/;

/**
 * Splits the recipe's note into points only where the note itself uses
 * bullets or numbers. Lines without a marker stay in the point above them,
 * each still on its own line. A note without any markers comes back whole,
 * as one point. Line breaks are always kept (rendered with pre-line).
 */
function splitNote(note: string | null | undefined): string[] {
  const text = (note ?? "").trim();
  if (!text) return [];

  const lines = text.split(/\r?\n/);
  if (!lines.some((line) => NOTE_MARKER.test(line))) return [text];

  const points: string[] = [];
  for (const line of lines) {
    if (NOTE_MARKER.test(line) || points.length === 0) {
      points.push(line.replace(NOTE_MARKER, "").trim());
    } else {
      // Keep every line, empty ones too, on its own line within the point.
      points[points.length - 1] += `\n${line.trim()}`;
    }
  }
  return points.map((point) => point.replace(/\n{3,}/g, "\n\n").trim()).filter(Boolean);
}

/**
 * Makes a textarea as tall as its text. CSS max-height caps it, and past that
 * it scrolls. Re-measures when the text changes and when the box's width
 * changes, since narrower boxes wrap onto more lines.
 */
function useAutoGrow(value: string) {
  const ref = useRef<HTMLTextAreaElement>(null);

  const fit = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  useLayoutEffect(fit, [value, fit]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let width = el.offsetWidth;
    const observer = new ResizeObserver(() => {
      if (el.offsetWidth !== width) {
        width = el.offsetWidth;
        fit();
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [fit]);

  return ref;
}

// Shared look of the Edit and Delete buttons.
const HEADER_ACTION =
  "inline-flex h-9 items-center gap-1.5 rounded-lg bg-card px-3 text-xs font-medium text-muted-foreground ring-1 ring-line hover:ring-ink/20 transition";

// Shared look of the note text boxes: grow with the text, then scroll.
const NOTE_TEXTAREA =
  "block w-full bg-transparent text-sm text-note-foreground leading-relaxed outline-none resize-none overflow-y-auto scrollbar-note pr-1";

/** Today as YYYY-MM-DD in the user's own timezone (the en-CA format). */
const todayIso = () => new Date().toLocaleDateString("en-CA");

/** Turns a stored YYYY-MM-DD date into DD-MM-YYYY for display. */
const formatNoteDate = (isoDate: string) => isoDate.split("-").reverse().join("-");

/**
 * One saved cook note. Edits stay local while typing and are saved when the
 * box loses focus; emptying it restores the saved text (delete with the X).
 */
function CookNoteItem({
  recipeId,
  note,
  onDelete,
}: {
  recipeId: string;
  note: CookNote;
  onDelete: () => void;
}) {
  const [text, setText] = useState(note.text);
  const textRef = useAutoGrow(text);
  const updateNote = useUpdateCookNote(recipeId);

  // Show the saved text again when it changes, e.g. after a save or a refetch.
  useEffect(() => setText(note.text), [note.text]);

  const save = () => {
    if (!text.trim()) {
      setText(note.text);
      return;
    }
    if (text.trim() !== note.text) updateNote.mutate({ id: note.id, text });
  };

  return (
    <li className="bg-note/60 rounded-xl ring-1 ring-accent/10 p-3">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[11px] uppercase tracking-widest text-note-foreground/70 font-mono">
          {formatNoteDate(note.date)}
          {updateNote.isPending && " · Saving"}
        </span>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <button
              type="button"
              className="text-note-foreground/50 hover:text-accent transition"
              aria-label="Delete note"
            >
              <X className="size-3.5" />
            </button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this note?</AlertDialogTitle>
              <AlertDialogDescription>
                Your cook note from {formatNoteDate(note.date)} will be deleted. This can't be
                undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={onDelete}
                className="bg-accent text-accent-foreground hover:bg-accent/90"
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
      <textarea
        ref={textRef}
        rows={1}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={save}
        className={`${NOTE_TEXTAREA} min-h-6 max-h-40`}
      />
      {updateNote.error && (
        <p className="mt-1 text-xs text-red-600">
          Couldn't save this edit: {updateNote.error.message}
        </p>
      )}
    </li>
  );
}

function RecipeView({ recipe }: { recipe: Recipe }) {
  const [servings, setServings] = useState(recipe.baseServings);

  const { data: notes = [], error: notesLoadError } = useCookNotes(recipe.id);
  const addNoteMutation = useAddCookNote(recipe.id);
  const deleteNoteMutation = useDeleteCookNote(recipe.id);
  const setFavourite = useSetFavourite();
  const recipeNotes = useMemo(() => splitNote(recipe.note), [recipe.note]);
  const [draft, setDraft] = useState("");
  const draftRef = useAutoGrow(draft);
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const [activeStep, setActiveStep] = useState<number | null>(null);
  const scale = servings / recipe.baseServings;

  const addNote = () => {
    if (!draft.trim() || addNoteMutation.isPending) return;
    addNoteMutation.mutate({ date: todayIso(), text: draft }, { onSuccess: () => setDraft("") });
  };

  const notesError = notesLoadError ?? addNoteMutation.error ?? deleteNoteMutation.error;

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-7xl px-4 pt-3 md:px-5 md:pt-4 lg:px-10 lg:pt-8">
        <div className="flex items-center justify-between gap-4 mb-4 md:mb-6">
          <Link
            to="/library"
            className="inline-flex items-center gap-2 text-xs uppercase tracking-widest text-muted-foreground hover:text-ink"
          >
            <ArrowLeft className="size-3.5" /> Library
          </Link>
          <div className="flex gap-2">
            <Link
              to="/recipe/$id/edit"
              params={{ id: recipe.id }}
              className={`${HEADER_ACTION} hover:text-ink`}
            >
              <Pencil className="size-3.5" /> Edit
            </Link>
            <DeleteRecipeButton
              recipe={recipe}
              className={`${HEADER_ACTION} hover:text-red-700 dark:hover:text-red-400`}
            />
          </div>
        </div>

        {/* On phones the sidebar dissolves (display: contents) so its parts can be
            ordered around the recipe: title, photo, favourite/share, log cook,
            cooking mode, scaling, the recipe itself, then cook notes. On wide screens it's a
            normal sticky column in the same order. */}
        <div className="flex flex-col gap-5 md:gap-8 lg:grid lg:grid-cols-[420px_1fr] lg:gap-16">
          {/* Sticky sidebar */}
          <aside className="contents lg:block lg:sticky lg:top-24 lg:self-start lg:space-y-6">
            <div className="lg:hidden">
              <RecipeHeading recipe={recipe} />
            </div>

            <div className="aspect-4/3 md:aspect-16/10 lg:aspect-4/5 rounded-2xl lg:rounded-3xl overflow-hidden ring-1 ring-line bg-muted">
              <RecipeImage src={recipe.image} alt={recipe.title} loading="eager" />
            </div>

            {/* Quick actions stay by the photo, before the cooking starts. */}
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() =>
                  setFavourite.mutate({ id: recipe.id, isFavourite: !recipe.isFavourite })
                }
                aria-pressed={recipe.isFavourite}
                className={`flex-1 h-11 rounded-xl bg-card ring-1 text-sm font-medium flex items-center justify-center gap-2 transition ${
                  recipe.isFavourite
                    ? "ring-accent/40 text-accent hover:ring-accent/60"
                    : "ring-line hover:ring-ink/20"
                }`}
              >
                <Heart className={`size-4 ${recipe.isFavourite ? "fill-current" : ""}`} />
                {recipe.isFavourite ? "Favourited" : "Favourite"}
              </button>
              <ShareRecipeMenu
                recipe={recipe}
                className="w-full h-11 rounded-xl bg-card ring-1 ring-line text-sm font-medium flex items-center justify-center gap-2 hover:ring-ink/20 data-[state=open]:ring-ink/20 transition"
              />
            </div>
            {setFavourite.error && (
              <p className="-mt-3 text-xs text-red-600">
                Couldn't update favourite: {setFavourite.error.message}
              </p>
            )}

            <LogCookDialog recipeId={recipe.id} recipeTitle={recipe.title} />

            {/* Phones and tablets only: computers rarely sleep mid-recipe. */}
            <CookingModeSwitch className="lg:hidden" />

            {/* Scaling sits right above the ingredients it changes. */}
            <div>
              <label className="text-[10px] uppercase tracking-[0.25em] font-semibold text-muted-foreground block mb-3">
                Scaling
              </label>
              <div className="flex items-center justify-between p-1.5 bg-muted rounded-xl">
                <button
                  onClick={() => setServings(Math.max(1, servings - 1))}
                  className="size-10 grid place-items-center bg-card rounded-lg ring-1 ring-line hover:ring-ink/20 transition"
                  aria-label="Decrease"
                >
                  <Minus className="size-4" />
                </button>
                <div className="text-center">
                  <div className="font-display text-xl font-medium leading-none">{servings}</div>
                  <div className="text-[9px] uppercase tracking-widest text-muted-foreground mt-1">
                    Servings
                  </div>
                </div>
                <button
                  onClick={() => setServings(servings + 1)}
                  className="size-10 grid place-items-center bg-card rounded-lg ring-1 ring-line hover:ring-ink/20 transition"
                  aria-label="Increase"
                >
                  <Plus className="size-4" />
                </button>
              </div>
            </div>

            {/* After the recipe, write down what changed. */}
            <div className="order-2 lg:order-none mt-2">
              <div className="flex items-center justify-between mb-3">
                <label className="text-[10px] uppercase tracking-[0.25em] font-semibold text-muted-foreground">
                  Cook notes
                </label>
                <span className="text-[10px] uppercase tracking-widest text-muted-foreground">
                  {notes.length} {notes.length === 1 ? "entry" : "entries"}
                </span>
              </div>

              {/* New entry composer */}
              <div className="bg-note rounded-xl ring-1 ring-accent/10 p-3 mb-3 transition focus-within:ring-accent/40">
                <textarea
                  ref={draftRef}
                  rows={3}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  aria-label="New cook note"
                  placeholder="What changed this cook? Timings, swaps, amounts?"
                  className={`${NOTE_TEXTAREA} min-h-18 max-h-48 placeholder:text-note-foreground/40`}
                />
                <div className="flex items-center justify-between gap-2 mt-2 pt-2.5 border-t border-accent/10">
                  <span className="text-[11px] uppercase tracking-widest text-note-foreground/70 font-mono">
                    Today,{" "}
                    {new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                  </span>
                  <button
                    type="button"
                    onClick={addNote}
                    disabled={!draft.trim() || addNoteMutation.isPending}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-accent text-accent-foreground text-xs font-medium transition-opacity hover:opacity-90 disabled:opacity-40"
                  >
                    <PlusIcon className="size-3.5" />
                    {addNoteMutation.isPending ? "Adding" : "Add note"}
                  </button>
                </div>
              </div>

              {notesError && (
                <p className="mb-3 text-xs text-red-600">
                  Couldn't save or load notes: {notesError.message}
                </p>
              )}

              {/* Existing entries, newest first. On wide screens the sidebar is
                  sticky, so the list scrolls on its own instead of outgrowing it. */}
              <ul className="space-y-3 lg:max-h-[50vh] lg:overflow-y-auto scrollbar-note lg:pr-1.5">
                {notes.map((n) => (
                  <CookNoteItem
                    key={n.id}
                    recipeId={recipe.id}
                    note={n}
                    onDelete={() => deleteNoteMutation.mutate(n.id)}
                  />
                ))}
              </ul>
            </div>
          </aside>

          {/* Content */}
          {/* Full width like the rest of the single column below lg; capped at a
              readable width beside the sidebar. */}
          <article className="order-1 lg:order-none w-full lg:max-w-[64ch]">
            <div className="hidden lg:block">
              <RecipeHeading recipe={recipe} />
            </div>

            <div className="space-y-8 md:space-y-12">
              <section>
                <h3 className="font-display text-xl font-medium mb-4 md:mb-6 flex items-baseline gap-3">
                  Ingredients
                  <span className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                    for {servings}
                  </span>
                </h3>
                <ul className="space-y-3">
                  {recipe.ingredients.map((ing: Ingredient, i: number) => {
                    const scaled = +(ing.qty * scale).toFixed(2);
                    const isChecked = !!checked[i];
                    const startsSection =
                      ing.section && ing.section !== recipe.ingredients[i - 1]?.section;
                    return (
                      <li key={i} className="border-b border-line pb-2.5">
                        {startsSection && (
                          <h4
                            className={`font-display text-base font-medium text-ink mb-4 ${i > 0 ? "pt-5" : ""}`}
                          >
                            {ing.section}
                          </h4>
                        )}
                        <button
                          type="button"
                          onClick={() => setChecked((c) => ({ ...c, [i]: !c[i] }))}
                          className="w-full flex justify-between items-baseline text-sm gap-4 text-left group"
                          aria-pressed={isChecked}
                        >
                          <span className="flex items-baseline gap-3 min-w-0">
                            <span
                              className={`relative inline-block size-4 rounded-sm ring-1 transition shrink-0 translate-y-0.5 ${
                                isChecked
                                  ? "bg-accent ring-accent"
                                  : "ring-line group-hover:ring-ink/40"
                              }`}
                            >
                              {isChecked && (
                                <Check
                                  className="size-3 text-accent-foreground absolute inset-0 m-auto"
                                  strokeWidth={3}
                                />
                              )}
                            </span>
                            <span
                              className={`text-ink transition ${isChecked ? "line-through text-muted-foreground" : ""}`}
                            >
                              {ing.name}
                            </span>
                          </span>
                          <span
                            className={`font-mono text-xs whitespace-nowrap transition ${isChecked ? "line-through text-muted-foreground/60" : "text-muted-foreground"}`}
                          >
                            {scaled} {ing.unit}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>

              <section>
                <h3 className="font-display text-xl font-medium mb-3 md:mb-6">Preparation</h3>
                <ol className="space-y-1 md:space-y-2">
                  {recipe.steps.map((step: Step, i: number) => {
                    const isActive = activeStep === i;
                    const startsSection =
                      step.section && step.section !== recipe.steps[i - 1]?.section;
                    return (
                      <li key={i}>
                        {startsSection && (
                          <h4
                            className={`font-display text-base font-medium text-ink mb-2 ${i > 0 ? "pt-5" : ""}`}
                          >
                            {step.section}
                          </h4>
                        )}
                        <button
                          type="button"
                          onClick={() => setActiveStep(isActive ? null : i)}
                          // Below lg the column nearly fills the screen, so the box stays
                          // inside it. On lg it hangs out evenly on both sides, so the
                          // text lines up with the heading; the width grows by the same
                          // amount the margins pull it out, or it would only shift left.
                          className={`w-full text-left flex gap-3 md:gap-4 p-3 md:p-4 lg:-mx-4 lg:w-[calc(100%+2rem)] rounded-xl transition ${
                            isActive ? "bg-accent-soft ring-1 ring-accent/30" : "hover:bg-muted/60"
                          }`}
                          aria-pressed={isActive}
                        >
                          <span
                            className={`font-display text-sm shrink-0 mt-0.5 tabular-nums transition ${isActive ? "text-accent font-semibold" : "text-accent/70"}`}
                          >
                            {String(i + 1).padStart(2, "0")}
                          </span>
                          <p
                            className={`text-[15px] leading-relaxed text-pretty transition ${isActive ? "text-ink" : "text-ink/85"}`}
                          >
                            {step.content}
                          </p>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </section>

              {recipeNotes.length > 0 && (
                <section className="bg-note rounded-xl ring-1 ring-accent/10 px-4 py-3">
                  <h3 className="text-[10px] uppercase tracking-[0.25em] font-semibold text-note-foreground/70 mb-2">
                    Notes
                  </h3>
                  {recipeNotes.length === 1 ? (
                    <p className="text-sm leading-relaxed text-note-foreground whitespace-pre-line text-pretty">
                      {recipeNotes[0]}
                    </p>
                  ) : (
                    <ol className="space-y-1 text-sm leading-relaxed text-note-foreground">
                      {recipeNotes.map((note, i) => (
                        <li key={i} className="flex gap-2">
                          <span className="shrink-0 tabular-nums font-medium text-accent">
                            {i + 1}.
                          </span>
                          <span className="whitespace-pre-line text-pretty">{note}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
              )}
            </div>
          </article>
        </div>
      </div>
    </AppShell>
  );
}

/** Source, time and cook count, then the title and description. */
function RecipeHeading({ recipe }: { recipe: Recipe }) {
  return (
    <>
      <p className="text-[10px] md:text-[11px] uppercase tracking-[0.25em] text-accent mb-2 md:mb-3">
        {recipe.source &&
          (recipe.sourceUrl ? (
            <a
              href={recipe.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="underline-offset-4 hover:underline"
              title="Open the original recipe"
            >
              {recipe.source}
            </a>
          ) : (
            recipe.source
          ))}
        {recipe.source && " · "}
        {[recipe.time, `cooked ${recipe.cookedTimes}×`].filter(Boolean).join(" · ")}
      </p>
      <h1 className="font-display text-3xl md:text-4xl lg:text-6xl font-medium leading-[1.05] tracking-tight mb-3 md:mb-5 text-balance">
        {recipe.title}
      </h1>
      <p className="text-[15px] md:text-lg text-muted-foreground lg:mb-12 leading-relaxed text-pretty">
        {recipe.subtitle}
      </p>
    </>
  );
}
