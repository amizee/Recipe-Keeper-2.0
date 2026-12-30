import { SectionedListEditor } from "@/components/sectioned-list-editor";
import { Textarea } from "@/components/ui/textarea";
import { createEmptyStep, type StepRow } from "@/lib/recipe-import";

/** The editable list of preparation steps, on the import and edit pages. */
export function StepsEditor({
  rows,
  onUpdate,
}: {
  rows: StepRow[];
  onUpdate: (update: (rows: StepRow[]) => StepRow[]) => void;
}) {
  return (
    <SectionedListEditor
      title="Preparation steps"
      itemName="step"
      sectionPlaceholder="Section, e.g. Make The Topping"
      rows={rows}
      onUpdate={onUpdate}
      createItem={createEmptyStep}
      getLabel={(row) => row.content}
      renderItem={(row, { number, handle, actions, onChange }) => (
        <div className="flex items-start gap-1">
          {handle}
          <span className="mt-2 w-4 sm:w-6 shrink-0 text-[11px] sm:text-xs tabular-nums tracking-wider text-muted-foreground">
            {number}
          </span>
          <Textarea
            value={row.content}
            aria-label={`Step ${number}`}
            onChange={(event) => onChange({ ...row, content: event.target.value })}
            className="flex-1 min-w-0 min-h-14 sm:min-h-20 field-sizing-content max-sm:px-2"
          />
          <div className="flex shrink-0">{actions}</div>
        </div>
      )}
    />
  );
}
