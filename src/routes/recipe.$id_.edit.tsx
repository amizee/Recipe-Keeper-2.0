import { useState } from "react";
import { createFileRoute, Link, useBlocker, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Loader2 } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { IngredientEditor } from "@/components/ingredient-editor";
import { EDITOR_CARD } from "@/components/sectioned-list-editor";
import { StepsEditor } from "@/components/steps-editor";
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
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  checkRecipeContent,
  createEmptyStep,
  toIngredientRows,
  toStepRows,
} from "@/lib/recipe-import";
import { useRecipe, useUpdateRecipe, type Recipe } from "@/lib/recipes";

export const Route = createFileRoute("/recipe/$id_/edit")({
  head: () => ({ meta: [{ title: "Heirloom" }] }),
  component: EditRecipePage,
});

function EditRecipePage() {
  const { id } = Route.useParams();
  const { data: recipe, isPending, error } = useRecipe(id);

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-4xl px-4 pt-3 pb-10 md:px-5 md:pt-4 md:pb-16 lg:px-10 lg:pt-8">
        {recipe ? (
          <EditRecipeForm key={recipe.id} recipe={recipe} />
        ) : isPending ? (
          <div className="space-y-4">
            <div className="h-12 w-3/4 rounded-xl bg-muted animate-pulse" />
            <div className="h-64 rounded-2xl bg-muted animate-pulse" />
          </div>
        ) : (
          <p className="text-center py-32 text-muted-foreground">
            {error ? `Couldn't load this recipe: ${error.message}` : "Recipe not found."}
          </p>
        )}
      </div>
    </AppShell>
  );
}

function EditRecipeForm({ recipe }: { recipe: Recipe }) {
  const [subtitle, setSubtitle] = useState(recipe.subtitle);
  const [note, setNote] = useState(recipe.note);
  const [ingredientRows, setIngredientRows] = useState(() => toIngredientRows(recipe.ingredients));
  const [stepRows, setStepRows] = useState(() =>
    recipe.steps.length > 0 ? toStepRows(recipe.steps) : [createEmptyStep()],
  );
  const [isChanged, setIsChanged] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const updateRecipe = useUpdateRecipe();
  const navigate = useNavigate();

  // In-app navigation asks with the dialog below; closing or reloading the tab
  // can only use the browser's own prompt.
  const blocker = useBlocker({
    shouldBlockFn: () => isChanged,
    enableBeforeUnload: () => isChanged,
    withResolver: true,
  });

  const save = () => {
    const content = checkRecipeContent(ingredientRows, stepRows);
    if ("error" in content) {
      setProblem(content.error);
      return;
    }
    setProblem(null);
    updateRecipe.mutate(
      { id: recipe.id, subtitle, note, ...content },
      {
        onSuccess: () =>
          void navigate({ to: "/recipe/$id", params: { id: recipe.id }, ignoreBlocker: true }),
      },
    );
  };

  const message =
    problem ?? (updateRecipe.error && `Couldn't save your changes: ${updateRecipe.error.message}`);

  return (
    <>
      <AlertDialog
        open={blocker.status === "blocked"}
        onOpenChange={(open) => {
          if (!open) blocker.reset?.();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave without saving?</AlertDialogTitle>
            <AlertDialogDescription>
              Your changes to {recipe.title} haven't been saved and will be lost.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => blocker.proceed?.()}
              className="bg-accent text-accent-foreground hover:bg-accent/90"
            >
              Leave
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Link
        to="/recipe/$id"
        params={{ id: recipe.id }}
        className="inline-flex items-center gap-2 text-xs uppercase tracking-widest text-muted-foreground hover:text-ink mb-4 md:mb-6"
      >
        <ArrowLeft className="size-3.5" /> Back to recipe
      </Link>
      <h1 className="font-display text-xl md:text-3xl lg:text-5xl font-medium tracking-tight mb-5 md:mb-8 text-balance">
        Edit {recipe.title}
      </h1>

      <fieldset disabled={updateRecipe.isPending} className="min-w-0 space-y-4 md:space-y-6">
        <div className={EDITOR_CARD}>
          <label
            htmlFor="recipe-description"
            className="font-display text-lg md:text-2xl block mb-2 md:mb-4"
          >
            Description
          </label>
          <Textarea
            id="recipe-description"
            value={subtitle}
            onChange={(event) => {
              setSubtitle(event.target.value);
              setIsChanged(true);
            }}
            className="min-h-24 md:min-h-28 field-sizing-content"
          />
        </div>

        <IngredientEditor
          rows={ingredientRows}
          onUpdate={(update) => {
            setIngredientRows(update);
            setIsChanged(true);
          }}
        />
        <StepsEditor
          rows={stepRows}
          onUpdate={(update) => {
            setStepRows(update);
            setIsChanged(true);
          }}
        />

        <div className={EDITOR_CARD}>
          <label
            htmlFor="recipe-note"
            className="font-display text-lg md:text-2xl block mb-2 md:mb-4"
          >
            Notes
          </label>
          <Textarea
            id="recipe-note"
            value={note}
            onChange={(event) => {
              setNote(event.target.value);
              setIsChanged(true);
            }}
            className="min-h-24 md:min-h-28 field-sizing-content"
          />
        </div>

        {message && (
          <p className="text-sm text-red-700 dark:text-red-400" role="alert">
            {message}
          </p>
        )}

        <div className="flex justify-end gap-3">
          <Button variant="outline" className="max-sm:flex-1 h-11 px-6" asChild>
            <Link to="/recipe/$id" params={{ id: recipe.id }}>
              Cancel
            </Link>
          </Button>
          <Button
            onClick={save}
            className="max-sm:flex-1 h-11 px-7 bg-ink text-bone hover:bg-ink/90"
          >
            {updateRecipe.isPending ? (
              <>
                <Loader2 className="animate-spin" /> Saving
              </>
            ) : (
              "Save changes"
            )}
          </Button>
        </div>
      </fieldset>
    </>
  );
}
