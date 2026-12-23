// src/routes/import.tsx
import { useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Loader2, WandSparkles } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { EDITOR_CARD, IngredientEditor } from "@/components/ingredient-editor";
import { StepsEditor } from "@/components/steps-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { RECIPE_CATEGORIES, type RecipeCategory } from "@/lib/categories";
import { recipeKeys } from "@/lib/recipes";
import { supabase } from "@/lib/supabase/client";
import {
  checkRecipeContent,
  createEmptyIngredient,
  describeInvokeError,
  draftToInsertPayload,
  EMPTY_IMPORT_DRAFT,
  normalizeDraft,
  slugifyRecipeId,
  type ImportDraft,
  type IngredientRow,
} from "@/lib/recipe-import";

export const Route = createFileRoute("/import")({
  head: () => ({
    meta: [
      { title: "Import Recipe — Heirloom" },
      {
        name: "description",
        content: "Paste a recipe URL, review parsed fields, and save it to your kitchen.",
      },
    ],
  }),
  component: ImportPage,
});

function ImportPage() {
  const [url, setUrl] = useState("");
  const [isImporting, setIsImporting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedRecipeId, setSavedRecipeId] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<ImportDraft | null>(null);

  const warnings = useMemo(() => draft?.warnings ?? [], [draft]);

  const importFromUrl = async () => {
    setError(null);
    setSavedRecipeId(null);

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url.trim());
      if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
        throw new Error("Only http and https URLs are supported.");
      }
    } catch {
      setError("Enter a valid recipe URL (for example: https://example.com/recipe).");
      return;
    }

    setIsImporting(true);
    try {
      const { data, error: invokeError } = await supabase.functions.invoke("import-recipe-url", {
        body: { url: parsedUrl.toString() },
      });

      if (invokeError) {
        throw new Error(await describeInvokeError(invokeError));
      }

      const normalized = normalizeDraft({
        ...(data ?? {}),
        sourceUrl: parsedUrl.toString(),
      });

      if (!normalized.title) {
        normalized.warnings = [
          ...normalized.warnings,
          "Could not confidently detect the recipe title. Please fill it manually.",
        ];
      }

      if (normalized.ingredients.length === 0) {
        normalized.ingredients = [createEmptyIngredient()];
      }
      if (normalized.steps.length === 0) {
        normalized.steps = [""];
      }

      setDraft(normalized);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed.");
    } finally {
      setIsImporting(false);
    }
  };

  const saveRecipe = async () => {
    if (!draft) return;

    setError(null);
    setSavedRecipeId(null);

    if (!draft.title.trim()) {
      setError("Recipe title is required.");
      return;
    }

    const content = checkRecipeContent(draft.ingredients, draft.steps);
    if ("error" in content) {
      setError(content.error);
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

      const recipeId = await createAvailableRecipeId(slugifyRecipeId(draft.title));

      const { error: recipeInsertError } = await supabase.from("recipes").insert({
        id: recipeId,
        user_id: user.id,
        ...draftToInsertPayload(draft),
        cooked_times: 0,
      });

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
          content: step,
        })),
      );

      if (stepsInsertError) {
        await supabase.from("recipes").delete().eq("id", recipeId);
        throw stepsInsertError;
      }

      await queryClient.invalidateQueries({ queryKey: recipeKeys.root });
      setSavedRecipeId(recipeId);
      setDraft({ ...EMPTY_IMPORT_DRAFT, sourceUrl: draft.sourceUrl });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Save failed.";
      setError(`Save failed: ${message}`);
    } finally {
      setIsSaving(false);
    }
  };

  const updateDraftField = <K extends keyof ImportDraft>(key: K, value: ImportDraft[K]) => {
    setDraft((current) => (current ? { ...current, [key]: value } : current));
  };

  const updateIngredients = (update: (rows: IngredientRow[]) => IngredientRow[]) => {
    setDraft((current) =>
      current ? { ...current, ingredients: update(current.ingredients) } : current,
    );
  };

  const updateSteps = (update: (steps: string[]) => string[]) => {
    setDraft((current) => (current ? { ...current, steps: update(current.steps) } : current));
  };

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-7xl px-4 pt-3 pb-10 md:px-5 md:pt-4 md:pb-16 lg:px-10 lg:pt-8">
        <Link
          to="/"
          className="hidden md:inline-flex items-center gap-2 text-xs uppercase tracking-widest text-muted-foreground hover:text-ink mb-6"
        >
          <ArrowLeft className="size-3.5" /> Home
        </Link>

        <header className="mb-4 md:mb-8">
          <p className="hidden md:block text-[11px] uppercase tracking-[0.25em] text-muted-foreground mb-2">
            Deterministic import
          </p>
          <h1 className="font-display text-2xl md:text-4xl lg:text-6xl font-medium tracking-tight">
            Import from URL
          </h1>
          <p className="hidden md:block text-sm text-muted-foreground mt-3 max-w-2xl">
            Paste a public recipe link. We parse structured fields (JSON-LD and HTML metadata),
            review and edit everything, then save.
          </p>
        </header>

        <section className="rounded-2xl bg-card ring-1 ring-line p-4 md:p-5 lg:p-7 mb-5 md:mb-8">
          <label className="text-[11px] md:text-xs uppercase tracking-wider text-muted-foreground block mb-1.5 md:mb-2">
            Recipe URL
          </label>
          <div className="flex flex-col md:flex-row gap-2 md:gap-3">
            <Input
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://example.com/my-recipe"
              className="h-10 md:h-11"
            />
            <Button
              onClick={importFromUrl}
              disabled={isImporting}
              className="h-10 md:h-11 md:px-6 bg-ink text-bone hover:bg-ink/90"
            >
              {isImporting ? (
                <>
                  <Loader2 className="animate-spin" /> Parsing
                </>
              ) : (
                <>
                  <WandSparkles /> Import
                </>
              )}
            </Button>
          </div>
        </section>

        {error && (
          <p className="mb-6 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        )}

        {savedRecipeId && (
          <p className="mb-6 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            Recipe saved.{" "}
            <Link
              to="/recipe/$id"
              params={{ id: savedRecipeId }}
              className="font-medium underline underline-offset-4"
            >
              View it
            </Link>
          </p>
        )}

        {draft && (
          <section className="space-y-4 md:space-y-6">
            {warnings.length > 0 && (
              <div className="rounded-2xl bg-amber-50 ring-1 ring-amber-200 p-4">
                <p className="text-xs uppercase tracking-wider text-amber-700 mb-2">
                  Parser warnings
                </p>
                <ul className="space-y-1 text-sm text-amber-900">
                  {warnings.map((warning, index) => (
                    <li key={`${warning}-${index}`}>• {warning}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className={`${EDITOR_CARD} space-y-4 md:space-y-5`}>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 md:gap-4">
                <Field label="Title" required>
                  <Input
                    value={draft.title}
                    onChange={(event) => updateDraftField("title", event.target.value)}
                  />
                </Field>
                <Field label="Source">
                  <Input
                    value={draft.source}
                    onChange={(event) => updateDraftField("source", event.target.value)}
                  />
                </Field>
              </div>

              <Field label="Subtitle">
                <Textarea
                  value={draft.subtitle}
                  onChange={(event) => updateDraftField("subtitle", event.target.value)}
                  className="min-h-16 md:min-h-18 field-sizing-content"
                />
              </Field>

              <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
                <Field label="Time">
                  <Input
                    value={draft.time}
                    onChange={(event) => updateDraftField("time", event.target.value)}
                    placeholder="45 min"
                  />
                </Field>
                <Field label="Base servings" required>
                  <Input
                    value={draft.baseServings}
                    onChange={(event) => updateDraftField("baseServings", event.target.value)}
                    inputMode="numeric"
                  />
                </Field>
                <Field label="Category" className="col-span-2 lg:col-span-1">
                  <Select
                    value={draft.category}
                    onValueChange={(value) => updateDraftField("category", value as RecipeCategory)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {RECIPE_CATEGORIES.map((category) => (
                        <SelectItem key={category} value={category}>
                          {category}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </div>

              <Field label="Image URL">
                <Input
                  value={draft.imageUrl}
                  onChange={(event) => updateDraftField("imageUrl", event.target.value)}
                  placeholder="https://..."
                />
              </Field>

              <Field label="Note">
                <Textarea
                  value={draft.note}
                  onChange={(event) => updateDraftField("note", event.target.value)}
                  className="field-sizing-content"
                />
              </Field>
            </div>

            <IngredientEditor rows={draft.ingredients} onUpdate={updateIngredients} />

            <StepsEditor steps={draft.steps} onUpdate={updateSteps} />

            <div className="flex justify-end">
              <Button
                onClick={saveRecipe}
                disabled={isSaving}
                className="max-sm:w-full h-11 px-7 bg-ink text-bone hover:bg-ink/90"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="animate-spin" /> Saving
                  </>
                ) : (
                  "Save recipe"
                )}
              </Button>
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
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

function Field({
  label,
  required,
  className,
  children,
}: {
  label: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={`block min-w-0 ${className ?? ""}`}>
      <span className="text-[11px] md:text-xs uppercase tracking-wider text-muted-foreground block mb-1.5 md:mb-2">
        {label}
        {required ? " *" : ""}
      </span>
      {children}
    </label>
  );
}
