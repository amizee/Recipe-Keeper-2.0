import { Check, Loader2 } from "lucide-react";
import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useSetFeaturedCooks, type Capture } from "@/lib/cooks";
import type { RecipeSummary } from "@/lib/recipes";

/** Dialog for choosing which cooks appear in the journal's slideshow. */
export function SlideshowPicker({
  captures,
  getRecipe,
  open,
  onOpenChange,
}: {
  captures: Capture[];
  getRecipe: (id: string | null) => RecipeSummary | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const setFeatured = useSetFeaturedCooks();
  const [selected, setSelected] = useState<Set<string>>(new Set());

  // Each time the dialog opens, start from what's in the slideshow now.
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setSelected(new Set(captures.filter((c) => c.featured).map((c) => c.id)));
  }

  const close = () => {
    // Don't close mid-save.
    if (setFeatured.isPending) return;
    setFeatured.reset();
    onOpenChange(false);
  };

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const save = () =>
    setFeatured.mutate([...selected], {
      onSuccess: () => {
        setFeatured.reset();
        onOpenChange(false);
      },
    });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) close();
      }}
    >
      <DialogContent className="bg-card text-card-foreground rounded-2xl ring-1 ring-line border-0 max-h-[90dvh] flex flex-col sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl font-medium">Edit slideshow</DialogTitle>
          <DialogDescription>Choose the cooks to show in Favourite cooks.</DialogDescription>
        </DialogHeader>

        <div className="-mx-1 px-1 py-1 overflow-y-auto min-h-0 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {captures.map((c) => {
            const isSelected = selected.has(c.id);
            const title = getRecipe(c.recipeId)?.title ?? c.recipeTitle ?? c.caption;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => toggle(c.id)}
                aria-pressed={isSelected}
                className="group text-left min-w-0"
              >
                <div
                  className={`relative aspect-square rounded-xl overflow-hidden bg-muted transition ${
                    isSelected ? "ring-3 ring-accent" : "ring-1 ring-line group-hover:ring-ink/20"
                  }`}
                >
                  <img
                    src={c.image}
                    alt={c.caption}
                    loading="lazy"
                    className={`size-full object-cover transition-opacity ${
                      isSelected ? "" : "opacity-80 group-hover:opacity-100"
                    }`}
                  />
                  <span
                    className={`absolute top-2 right-2 size-6 grid place-items-center rounded-full shadow-sm transition ${
                      isSelected
                        ? "bg-accent text-accent-foreground"
                        : "bg-bone/80 text-transparent ring-1 ring-ink/10"
                    }`}
                  >
                    <Check className="size-3.5" />
                  </span>
                </div>
                <div className="px-0.5 pt-1.5">
                  <div className="font-display text-sm leading-tight truncate">{title}</div>
                  <div className="text-[10px] uppercase tracking-widest text-muted-foreground mt-0.5">
                    {formatDate(c.date)}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {setFeatured.error && (
          <p className="text-sm text-red-700 dark:text-red-400" role="alert">
            {setFeatured.error.message || "Couldn't save the slideshow. Try again."}
          </p>
        )}

        <div className="flex items-center justify-between gap-3 pt-2">
          <span className="text-xs text-muted-foreground tabular-nums">
            {selected.size} selected
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={close}
              disabled={setFeatured.isPending}
              className="h-10 px-4 rounded-xl ring-1 ring-line text-sm font-medium hover:bg-muted transition disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={save}
              disabled={setFeatured.isPending}
              className="h-10 px-5 rounded-xl bg-accent text-accent-foreground text-sm font-medium flex items-center gap-2 hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              {setFeatured.isPending ? (
                <>
                  <Loader2 className="size-4 animate-spin" /> Saving…
                </>
              ) : (
                "Save"
              )}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** "2026-12-19" → "19-12-2026". Rearranges the text, so no time-zone shifts. */
function formatDate(isoDate: string) {
  const [year, month, day] = isoDate.split("-");
  return day && month && year ? `${day}-${month}-${year}` : isoDate;
}
