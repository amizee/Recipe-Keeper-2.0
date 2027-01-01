import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { IngredientEditor } from "@/components/ingredient-editor";
import { EDITOR_CARD } from "@/components/sectioned-list-editor";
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
import type { ImportDraft } from "@/lib/recipe-import";

/** The form for checking and saving a new recipe, however it was added. */
export function RecipeDraftForm({
  draft,
  onUpdate,
  onSave,
  isSaving,
}: {
  draft: ImportDraft;
  onUpdate: (update: (draft: ImportDraft) => ImportDraft) => void;
  onSave: () => void;
  isSaving: boolean;
}) {
  const updateField = <K extends keyof ImportDraft>(key: K, value: ImportDraft[K]) => {
    onUpdate((current) => ({ ...current, [key]: value }));
  };

  return (
    <section className="space-y-4 md:space-y-6">
      {draft.warnings.length > 0 && (
        <div className="rounded-2xl bg-amber-50 ring-1 ring-amber-200 p-4">
          <p className="text-xs uppercase tracking-wider text-amber-700 mb-2">Check these</p>
          <ul className="space-y-1 text-sm text-amber-900">
            {draft.warnings.map((warning, index) => (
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
              onChange={(event) => updateField("title", event.target.value)}
            />
          </Field>
          <Field label="Source">
            <Input
              value={draft.source}
              onChange={(event) => updateField("source", event.target.value)}
            />
          </Field>
        </div>

        <Field label="Subtitle">
          <Textarea
            value={draft.subtitle}
            onChange={(event) => updateField("subtitle", event.target.value)}
            className="min-h-16 md:min-h-18 field-sizing-content"
          />
        </Field>

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
          <Field label="Time">
            <Input
              value={draft.time}
              onChange={(event) => updateField("time", event.target.value)}
              placeholder="45 min"
            />
          </Field>
          <Field label="Base servings" required>
            <Input
              value={draft.baseServings}
              onChange={(event) => updateField("baseServings", event.target.value)}
              inputMode="numeric"
            />
          </Field>
          <Field label="Category" className="col-span-2 lg:col-span-1">
            <Select
              value={draft.category}
              onValueChange={(value) => updateField("category", value as RecipeCategory)}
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
            onChange={(event) => updateField("imageUrl", event.target.value)}
            placeholder="https://..."
          />
        </Field>

        <Field label="Note">
          <Textarea
            value={draft.note}
            onChange={(event) => updateField("note", event.target.value)}
            className="field-sizing-content"
          />
        </Field>
      </div>

      <IngredientEditor
        rows={draft.ingredients}
        onUpdate={(update) =>
          onUpdate((current) => ({ ...current, ingredients: update(current.ingredients) }))
        }
      />

      <StepsEditor
        rows={draft.steps}
        onUpdate={(update) => onUpdate((current) => ({ ...current, steps: update(current.steps) }))}
      />

      <div className="flex justify-end">
        <Button
          onClick={onSave}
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
  );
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
