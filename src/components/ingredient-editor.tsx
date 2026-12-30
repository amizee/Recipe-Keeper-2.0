import { SectionedListEditor } from "@/components/sectioned-list-editor";
import { Input } from "@/components/ui/input";
import { createEmptyIngredient, type IngredientRow } from "@/lib/recipe-import";

/** The editable ingredient list, on the import and edit pages. */
export function IngredientEditor({
  rows,
  onUpdate,
}: {
  rows: IngredientRow[];
  onUpdate: (update: (rows: IngredientRow[]) => IngredientRow[]) => void;
}) {
  return (
    <SectionedListEditor
      title="Ingredients"
      itemName="ingredient"
      sectionPlaceholder="Section, e.g. For The Topping"
      rows={rows}
      onUpdate={onUpdate}
      createItem={createEmptyIngredient}
      getLabel={(row) => row.name}
      renderItem={(row, { handle, actions, onChange }) => (
        <div className="flex items-center gap-1">
          {handle}
          {/* One line of name, qty, unit and actions. */}
          <div className="grid flex-1 min-w-0 grid-cols-[minmax(0,1fr)_2.75rem_3.25rem_auto] sm:grid-cols-12 gap-1 sm:gap-2 items-center">
            <Input
              className="sm:col-span-5 max-sm:h-8 max-sm:px-2"
              placeholder="Name"
              value={row.name}
              onChange={(event) => onChange({ ...row, name: event.target.value })}
            />
            <Input
              className="sm:col-span-2 max-sm:h-8 max-sm:px-2"
              placeholder="Qty"
              inputMode="decimal"
              value={row.qty}
              onChange={(event) => onChange({ ...row, qty: event.target.value })}
            />
            <Input
              className="sm:col-span-3 max-sm:h-8 max-sm:px-2"
              placeholder="Unit"
              value={row.unit}
              onChange={(event) => onChange({ ...row, unit: event.target.value })}
            />
            <div className="sm:col-span-2 flex justify-end">{actions}</div>
          </div>
        </div>
      )}
    />
  );
}
