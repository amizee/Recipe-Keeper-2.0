import { useState } from "react";
import { createFileRoute, Link, useBlocker, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Loader2 } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { IngredientEditor } from "@/components/ingredient-editor";
import { StepsEditor } from "@/components/steps-editor";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { checkRecipeContent, toIngredientRows } from "@/lib/recipe-import";
import { useRecipe, useUpdateRecipe, type Recipe } from "@/lib/recipes";

export const Route = createFileRoute("/recipe/$id_/edit")({
  head: () => ({ meta: [{ title: "Edit recipe — Heirloom" }] }),
  component: EditRecipePage,
});

function EditRecipePage() {
  const { id } = Route.useParams();
  const { data: recipe, isPending, error } = useRecipe(id);

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-4xl px-5 pt-4 pb-16 lg:px-10 lg:pt-8">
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
  const [rows, setRows] = useState(() => toIngredientRows(recipe.ingredients));
  const [steps, setSteps] = useState(() => (recipe.steps.length > 0 ? recipe.steps : [""]));
  const [isChanged, setIsChanged] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const updateRecipe = useUpdateRecipe();
  const navigate = useNavigate();

  useBlocker({
    shouldBlockFn: () => isChanged && !window.confirm("Leave without saving your changes?"),
    enableBeforeUnload: () => isChanged,
  });

  const save = () => {
    const content = checkRecipeContent(rows, steps);
    if ("error" in content) {
      setProblem(content.error);
      return;
    }
    setProblem(null);
    updateRecipe.mutate(
      { id: recipe.id, subtitle, ...content },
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
      <Link
        to="/recipe/$id"
        params={{ id: recipe.id }}
        className="inline-flex items-center gap-2 text-xs uppercase tracking-widest text-muted-foreground hover:text-ink mb-6"
      >
        <ArrowLeft className="size-3.5" /> Back to recipe
      </Link>
      <h1 className="font-display text-3xl lg:text-5xl font-medium tracking-tight mb-8 text-balance">
        Edit {recipe.title}
      </h1>

      <fieldset disabled={updateRecipe.isPending} className="min-w-0 space-y-6">
        <div className="rounded-2xl bg-card ring-1 ring-line p-5 lg:p-7">
          <label htmlFor="recipe-description" className="font-display text-2xl block mb-4">
            Description
          </label>
          <Textarea
            id="recipe-description"
            value={subtitle}
            onChange={(event) => {
              setSubtitle(event.target.value);
              setIsChanged(true);
            }}
            className="min-h-28"
          />
        </div>

        <IngredientEditor
          rows={rows}
          onUpdate={(update) => {
            setRows(update);
            setIsChanged(true);
          }}
        />
        <StepsEditor
          steps={steps}
          onUpdate={(update) => {
            setSteps(update);
            setIsChanged(true);
          }}
        />

        {message && (
          <p className="text-sm text-red-700 dark:text-red-400" role="alert">
            {message}
          </p>
        )}

        <div className="flex justify-end gap-3">
          <Button variant="outline" className="h-11 px-6" asChild>
            <Link to="/recipe/$id" params={{ id: recipe.id }}>
              Cancel
            </Link>
          </Button>
          <Button onClick={save} className="h-11 px-7 bg-ink text-bone hover:bg-ink/90">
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
