import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

/** The editable list of preparation steps, on the import and edit pages. */
export function StepsEditor({
  steps,
  onUpdate,
}: {
  steps: string[];
  onUpdate: (update: (steps: string[]) => string[]) => void;
}) {
  return (
    <div className="rounded-2xl bg-card ring-1 ring-line p-5 lg:p-7">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-display text-2xl">Preparation steps</h2>
        <Button variant="outline" onClick={() => onUpdate((current) => [...current, ""])}>
          <Plus /> Add step
        </Button>
      </div>

      <div className="space-y-3">
        {steps.map((step, index) => (
          <div key={`step-${index}`} className="flex gap-2 items-start">
            <span className="mt-2 text-xs uppercase tracking-wider text-muted-foreground w-10 max-sm:w-5 shrink-0">
              {index + 1}
            </span>
            <Textarea
              value={step}
              aria-label={`Step ${index + 1}`}
              onChange={(event) =>
                onUpdate((current) =>
                  current.map((existing, i) => (i === index ? event.target.value : existing)),
                )
              }
              className="min-h-20"
            />
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Remove step ${index + 1}`}
              onClick={() =>
                onUpdate((current) => {
                  const next = current.filter((_, i) => i !== index);
                  return next.length > 0 ? next : [""];
                })
              }
            >
              <Trash2 className="text-muted-foreground" />
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
