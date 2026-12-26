import { Link } from "@tanstack/react-router";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { BookOpen, Ellipsis, Images, Trash2, X } from "lucide-react";
import { useRef } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatCookDate, type Capture } from "@/lib/cooks";
import type { RecipeSummary } from "@/lib/recipes";

type CaptureProps = {
  capture: Capture;
  /** Missing once the recipe has been deleted. */
  recipe?: RecipeSummary;
  /** Shows every cook of the same dish. Missing when the dish isn't known. */
  onSeeAll?: () => void;
  onDelete: () => void;
};

/** The ⋯ button on a cook photo: its recipe, other cooks of the dish, or delete. */
export function CaptureMenu({
  recipe,
  onSeeAll,
  onDelete,
  className,
}: Omit<CaptureProps, "capture"> & { className: string }) {
  const seeingAll = useRef(false);

  return (
    // Not modal, so the menu doesn't hold on to the page while Delete opens its confirmation.
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label="Photo options" title="Options" className={className}>
          <Ellipsis className="size-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-48"
        onCloseAutoFocus={(event) => {
          // Focusing the ⋯ button again would scroll away from the results.
          if (seeingAll.current) event.preventDefault();
          seeingAll.current = false;
        }}
      >
        {recipe ? (
          <DropdownMenuItem asChild>
            <Link to="/recipe/$id" params={{ id: recipe.id }}>
              <BookOpen /> Go to recipe
            </Link>
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem disabled>
            <BookOpen /> Recipe deleted
          </DropdownMenuItem>
        )}
        {onSeeAll && (
          <DropdownMenuItem
            onSelect={() => {
              seeingAll.current = true;
              onSeeAll();
            }}
          >
            <Images /> See all cooks
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={onDelete}
          className="text-red-700 focus:text-red-700 dark:text-red-400 dark:focus:text-red-400"
        >
          <Trash2 /> Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const VIEWER_BUTTON =
  "size-10 grid place-items-center rounded-full text-ink hover:bg-muted data-[state=open]:bg-muted transition-colors";

/** One cook on the whole screen: the uncropped photo, with its details underneath. */
export function CaptureViewer({
  capture,
  recipe,
  onSeeAll,
  onDelete,
  onClose,
}: CaptureProps & { onClose: () => void }) {
  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed inset-x-0 top-0 z-50 h-dvh flex flex-col bg-background text-foreground outline-none animate-in fade-in-0 duration-200"
        >
          <div className="flex items-center justify-between p-2 md:p-4">
            <DialogPrimitive.Close className={VIEWER_BUTTON} aria-label="Close" title="Close">
              <X className="size-5" />
            </DialogPrimitive.Close>
            <CaptureMenu
              recipe={recipe}
              onSeeAll={onSeeAll}
              onDelete={onDelete}
              className={VIEWER_BUTTON}
            />
          </div>

          <div className="relative flex-1 min-h-0 md:mx-4">
            <img
              src={capture.image}
              alt={capture.caption}
              className="absolute inset-0 size-full object-contain"
            />
          </div>

          <div className="mx-auto w-full max-w-2xl px-5 pt-4 pb-6 md:pt-5 md:pb-8 text-center">
            <p className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground mb-1.5">
              {formatCookDate(capture.date)}
            </p>
            <DialogPrimitive.Title className="font-display text-xl md:text-2xl font-medium leading-tight text-balance">
              {recipe?.title ?? capture.recipeTitle ?? "Cook photo"}
            </DialogPrimitive.Title>
            {capture.caption && (
              <p className="mt-1.5 max-h-24 overflow-y-auto wrap-break-word font-display italic text-sm md:text-base text-muted-foreground">
                {capture.caption}
              </p>
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
