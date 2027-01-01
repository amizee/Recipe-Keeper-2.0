// src/routes/import.tsx
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { ImportMethods, type ImportMethod } from "@/components/import-methods";
import { RecipeDraftForm } from "@/components/recipe-draft-form";
import { UnsavedChangesDialog } from "@/components/unsaved-changes-dialog";
import { recipeKeys } from "@/lib/recipes";
import { supabase } from "@/lib/supabase/client";
import {
  checkRecipeContent,
  createBlankDraft,
  draftToInsertPayload,
  slugifyRecipeId,
  type ImportDraft,
} from "@/lib/recipe-import";

export const Route = createFileRoute("/import")({
  head: () => ({
    meta: [
      { title: "Heirloom" },
      {
        name: "description",
        content:
          "Add a recipe from a link, text or a PDF, or type it in, and save it to your kitchen.",
      },
    ],
  }),
  component: ImportPage,
});

/** What happened last, shown on the tab it happened on. */
type Message = { method: ImportMethod } & ({ error: string } | { savedRecipeId: string });

function ImportPage() {
  const [method, setMethod] = useState<ImportMethod>("link");
  // One for each tab, so switching between them never loses anything.
  const [drafts, setDrafts] = useState<Record<ImportMethod, ImportDraft | null>>(() => ({
    link: null,
    text: null,
    pdf: null,
    manual: createBlankDraft(),
  }));
  const [isManualEdited, setIsManualEdited] = useState(false);
  const [isTextPending, setIsTextPending] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const queryClient = useQueryClient();

  const draft = drafts[method];
  const shownMessage = message?.method === method ? message : null;
  const hasUnsaved = Boolean(
    drafts.link || drafts.text || drafts.pdf || isManualEdited || isTextPending,
  );

  const setDraft = (target: ImportMethod, value: ImportDraft | null) =>
    setDrafts((current) => ({ ...current, [target]: value }));

  const updateDraft = (update: (draft: ImportDraft) => ImportDraft) => {
    if (method === "manual") setIsManualEdited(true);
    setDrafts((current) => {
      const existing = current[method];
      return existing ? { ...current, [method]: update(existing) } : current;
    });
  };

  const saveRecipe = async () => {
    if (!draft) return;
    const fail = (error: string) => setMessage({ method, error });
    setMessage(null);

    if (!draft.title.trim()) {
      fail("Recipe title is required.");
      return;
    }

    const content = checkRecipeContent(draft.ingredients, draft.steps);
    if ("error" in content) {
      fail(content.error);
      return;
    }

    setIsSaving(true);
    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) {
        throw userError;
      }
      if (!user) {
        throw new Error("You must be signed in to save imported recipes.");
      }

      const insertRecipe = (id: string) =>
        supabase.from("recipes").insert({
          id,
          user_id: user.id,
          ...draftToInsertPayload(draft),
          cooked_times: 0,
        });

      const baseId = slugifyRecipeId(draft.title);
      let recipeId = await createAvailableRecipeId(baseId);
      let { error: recipeInsertError } = await insertRecipe(recipeId);
      if (recipeInsertError?.code === UNIQUE_VIOLATION) {
        // Ids are shared by all users, but only your own can be looked up. Someone
        // else has this one, so add something they're very unlikely to have.
        recipeId = `${baseId}-${Math.random().toString(36).slice(2, 10)}`;
        ({ error: recipeInsertError } = await insertRecipe(recipeId));
      }

      if (recipeInsertError) {
        throw recipeInsertError;
      }

      const { error: ingredientsInsertError } = await supabase.from("ingredients").insert(
        content.ingredients.map((ingredient, index) => ({
          recipe_id: recipeId,
          ...ingredient,
          sort_order: index,
        })),
      );

      if (ingredientsInsertError) {
        await supabase.from("recipes").delete().eq("id", recipeId);
        throw ingredientsInsertError;
      }

      const { error: stepsInsertError } = await supabase.from("steps").insert(
        content.steps.map((step, index) => ({
          recipe_id: recipeId,
          step_number: index + 1,
          ...step,
        })),
      );

      if (stepsInsertError) {
        await supabase.from("recipes").delete().eq("id", recipeId);
        throw stepsInsertError;
      }

      await queryClient.invalidateQueries({ queryKey: recipeKeys.root });
      setMessage({ method, savedRecipeId: recipeId });
      setDraft(method, method === "manual" ? createBlankDraft() : null);
      if (method === "manual") setIsManualEdited(false);
      // The form is long, so the message above it may be out of view.
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      console.error("Couldn't save the recipe", err);
      fail(describeSaveError(err));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AppShell>
      <UnsavedChangesDialog
        hasChanges={hasUnsaved}
        description="The recipe you're adding hasn't been saved and will be lost."
      />
      <div className="mx-auto w-full max-w-7xl px-4 pt-3 pb-10 md:px-5 md:pt-4 md:pb-16 lg:px-10 lg:pt-8">
        <Link
          to="/"
          className="hidden md:inline-flex items-center gap-2 text-xs uppercase tracking-widest text-muted-foreground hover:text-ink mb-6"
        >
          <ArrowLeft className="size-3.5" /> Home
        </Link>

        <header className="mb-4 md:mb-8">
          <h1 className="font-display text-2xl md:text-4xl lg:text-6xl font-medium tracking-tight">
            Import recipe
          </h1>
        </header>

        <ImportMethods
          method={method}
          onMethodChange={setMethod}
          onStart={() => setMessage(null)}
          onImported={(from, imported) => setDraft(from, imported)}
          onDiscard={(from) => setDraft(from, null)}
          onError={(from, error) => setMessage({ method: from, error })}
          onTextPendingChange={setIsTextPending}
        />

        {shownMessage && "error" in shownMessage && (
          <p
            role="alert"
            className="mb-6 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {shownMessage.error}
          </p>
        )}

        {shownMessage && "savedRecipeId" in shownMessage && (
          <p
            role="status"
            className="mb-6 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
          >
            Recipe saved.{" "}
            <Link
              to="/recipe/$id"
              params={{ id: shownMessage.savedRecipeId }}
              className="font-medium underline underline-offset-4"
            >
              View it
            </Link>
          </p>
        )}

        {draft && (
          <RecipeDraftForm
            draft={draft}
            onUpdate={updateDraft}
            onSave={() => void saveRecipe()}
            isSaving={isSaving}
          />
        )}
      </div>
    </AppShell>
  );
}

/** Postgres's code for a value that has to be unique but is already taken. */
const UNIQUE_VIOLATION = "23505";

/** Supabase's database errors are plain objects with a message, not instances of Error. */
function describeSaveError(error: unknown) {
  const reason =
    typeof error === "object" && error !== null && "message" in error ? error.message : null;
  return typeof reason === "string" && reason
    ? `Save failed: ${reason}`
    : "Save failed. Please try again.";
}

async function createAvailableRecipeId(baseId: string) {
  const { data, error } = await supabase
    .from("recipes")
    .select("id")
    .like("id", `${baseId}%`)
    .limit(200);

  if (error) throw error;

  const existing = new Set((data ?? []).map((row) => row.id));
  if (!existing.has(baseId)) return baseId;

  let index = 2;
  while (existing.has(`${baseId}-${index}`)) {
    index += 1;
  }

  return `${baseId}-${index}`;
}
