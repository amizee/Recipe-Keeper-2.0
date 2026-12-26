import { Camera, ImagePlus, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { limitCaption, MAX_CAPTION_LENGTH, useLogCook } from "@/lib/cooks";

const today = () => new Date().toISOString().slice(0, 10);

/** "Log a cook" button that opens a dialog for a photo, date and caption. */
export function LogCookDialog({
  recipeId,
  recipeTitle,
}: {
  recipeId: string;
  recipeTitle: string;
}) {
  const [open, setOpen] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [date, setDate] = useState(today);
  const [caption, setCaption] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const logCook = useLogCook();

  // Show the chosen photo, and free its preview URL when it changes.
  useEffect(() => {
    if (!photo) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const reset = () => {
    setPhoto(null);
    setDate(today());
    setCaption("");
    logCook.reset();
  };

  const save = () => {
    if (!photo) return;
    logCook.mutate(
      { recipeId, photo, date, caption },
      {
        onSuccess: () => {
          setOpen(false);
          reset();
        },
      },
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // Don't close mid-upload.
        if (logCook.isPending) return;
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger asChild>
        <button
          type="button"
          className="w-full h-11 rounded-xl bg-accent text-accent-foreground text-sm font-medium flex items-center justify-center gap-2 hover:opacity-90 transition-opacity"
        >
          <Camera className="size-4" /> Log cook
        </button>
      </DialogTrigger>

      <DialogContent className="bg-card text-card-foreground rounded-2xl ring-1 ring-line border-0 max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl font-medium">Log cook</DialogTitle>
          <DialogDescription>{recipeTitle}</DialogDescription>
        </DialogHeader>

        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(event) => setPhoto(event.target.files?.[0] ?? null)}
          />
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            // With a photo chosen, the box takes the photo's shape so all of it shows.
            className={`rounded-xl overflow-hidden bg-muted ring-1 ring-line hover:ring-ink/20 transition ${
              preview
                ? "block mx-auto w-fit max-w-full"
                : "w-full aspect-4/3 grid place-items-center"
            }`}
          >
            {preview ? (
              <img
                src={preview}
                alt="Chosen photo"
                className="block h-auto w-auto max-w-full max-h-[50dvh]"
              />
            ) : (
              <span className="flex flex-col items-center gap-2 text-muted-foreground text-sm">
                <ImagePlus className="size-7" />
                Take or choose a photo
              </span>
            )}
          </button>
          {photo && (
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              className="text-xs uppercase tracking-widest text-accent hover:underline"
            >
              Change photo
            </button>
          )}

          <label className="block">
            <span className="text-[10px] uppercase tracking-[0.25em] font-semibold text-muted-foreground block mb-1.5">
              Cooked on
            </span>
            <input
              type="date"
              value={date}
              max={today()}
              onChange={(event) => setDate(event.target.value)}
              required
              className="w-full h-10 rounded-lg bg-background ring-1 ring-line px-3 text-sm outline-none focus:ring-accent"
            />
          </label>

          <label className="block">
            <span className="flex items-baseline justify-between mb-1.5 text-muted-foreground">
              <span className="text-[10px] uppercase tracking-[0.25em] font-semibold">Caption</span>
              <span className="text-[11px] tabular-nums" aria-hidden>
                {caption.length}/{MAX_CAPTION_LENGTH}
              </span>
            </span>
            <input
              type="text"
              value={caption}
              // Phone keyboards can get past maxLength (autocorrect, dictation), so cut it here too.
              onChange={(event) => setCaption(limitCaption(event.target.value))}
              placeholder="Sunday dinner with the family"
              maxLength={MAX_CAPTION_LENGTH}
              className="w-full h-10 rounded-lg bg-background ring-1 ring-line px-3 text-sm outline-none focus:ring-accent"
            />
          </label>

          {logCook.error && (
            <p className="text-sm text-red-700 dark:text-red-400" role="alert">
              {logCook.error.message || "Couldn't save this cook. Try again."}
            </p>
          )}

          <button
            type="submit"
            disabled={!photo || logCook.isPending}
            className="w-full h-11 rounded-xl bg-accent text-accent-foreground text-sm font-medium flex items-center justify-center gap-2 hover:opacity-90 transition-opacity disabled:opacity-50"
          >
            {logCook.isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" /> Saving…
              </>
            ) : (
              "Save cook"
            )}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
