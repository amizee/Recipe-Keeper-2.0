import { Check } from "lucide-react";
import { formatQuantity } from "@/lib/quantity";
import type { Ingredient } from "@/lib/recipes";

/** The ingredients with scaled amounts, ticked off by tapping. */
export function IngredientChecklist({
  ingredients,
  scale,
  checked,
  onToggle,
}: {
  ingredients: Ingredient[];
  scale: number;
  checked: Record<number, boolean>;
  onToggle: (index: number) => void;
}) {
  return (
    <ul className="space-y-3">
      {ingredients.map((ing, i) => {
        const isChecked = !!checked[i];
        const startsSection = ing.section && ing.section !== ingredients[i - 1]?.section;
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
              onClick={() => onToggle(i)}
              className="w-full flex justify-between items-baseline text-sm gap-4 text-left group"
              aria-pressed={isChecked}
            >
              <span className="flex items-baseline gap-3 min-w-0">
                <span
                  className={`relative inline-block size-4 rounded-sm ring-1 transition shrink-0 translate-y-0.5 ${
                    isChecked ? "bg-accent ring-accent" : "ring-line group-hover:ring-ink/40"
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
                {formatQuantity(ing.qty, ing.unit, scale)} {ing.unit}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
