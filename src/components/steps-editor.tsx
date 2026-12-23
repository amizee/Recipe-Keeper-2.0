import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ADD_BUTTON_PRESS, ADDED_ROW, useJustAdded, useRevealWhenAdded } from "@/lib/added-row";
import { cn } from "@/lib/utils";
import { EDITOR_CARD } from "@/components/ingredient-editor";

/** The editable list of preparation steps, on the import and edit pages. */
export function StepsEditor({
  steps,
  onUpdate,
}: {
  steps: string[];
  onUpdate: (update: (steps: string[]) => string[]) => void;
}) {
  // The step just added (by position), so it can be highlighted, scrolled to and focused.
  const [justAdded, markAdded, clearAdded] = useJustAdded<number>();

  return (
    <div className={EDITOR_CARD}>
      <div className="flex items-center justify-between mb-3 md:mb-4">
        <h2 className="font-display text-xl md:text-2xl">Preparation steps</h2>
        <Button
          variant="outline"
          className={cn("max-sm:h-8 max-sm:px-2.5 max-sm:text-xs", ADD_BUTTON_PRESS)}
          onClick={() => {
            markAdded(steps.length);
            onUpdate((current) => [...current, ""]);
          }}
        >
          <Plus /> Add step
        </Button>
      </div>

      <div className="space-y-2 sm:space-y-3">
        {steps.map((step, index) => (
          <StepRow
            key={`step-${index}`}
            index={index}
            step={step}
            isNew={index === justAdded}
            onChange={(value) =>
              onUpdate((current) => current.map((existing, i) => (i === index ? value : existing)))
            }
            onRemove={() => {
              // Positions shift once a step is removed, so stop tracking the new one.
              clearAdded();
              onUpdate((current) => {
                const next = current.filter((_, i) => i !== index);
                return next.length > 0 ? next : [""];
              });
            }}
          />
        ))}
      </div>
    </div>
  );
}

function StepRow({
  index,
  step,
  isNew,
  onChange,
  onRemove,
}: {
  index: number;
  step: string;
  isNew: boolean;
  onChange: (value: string) => void;
  onRemove: () => void;
}) {
  const revealRef = useRevealWhenAdded<HTMLDivElement>(isNew);

  return (
    // Number, box and remove button side by side; a narrow number gutter on phones.
    <div
      ref={revealRef}
      className={cn(
        "grid grid-cols-[1rem_1fr_auto] sm:grid-cols-[2.5rem_1fr_auto] gap-x-1.5 sm:gap-x-2 items-start rounded-md",
        isNew && ADDED_ROW,
      )}
    >
      <span className="mt-2 text-[11px] sm:text-xs tabular-nums tracking-wider text-muted-foreground">
        {index + 1}
      </span>
      <Textarea
        value={step}
        aria-label={`Step ${index + 1}`}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-14 sm:min-h-20 field-sizing-content max-sm:px-2"
      />
      <Button
        variant="ghost"
        size="icon"
        className="max-sm:size-7"
        aria-label={`Remove step ${index + 1}`}
        onClick={onRemove}
      >
        <Trash2 className="text-muted-foreground" />
      </Button>
    </div>
  );
}
