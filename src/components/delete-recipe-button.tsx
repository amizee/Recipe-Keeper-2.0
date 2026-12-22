import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Loader2, Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useDeleteRecipe } from "@/lib/cooks";
import type { Recipe } from "@/lib/recipes";

/** Deletes the recipe after a confirmation, then goes back to the library. */
export function DeleteRecipeButton({ recipe, className }: { recipe: Recipe; className?: string }) {
  const [open, setOpen] = useState(false);
  const deleteRecipe = useDeleteRecipe();
  const navigate = useNavigate();

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        // Don't close while it's being deleted.
        if (deleteRecipe.isPending) return;
        setOpen(next);
        if (!next) deleteRecipe.reset();
      }}
    >
      <AlertDialogTrigger asChild>
        <button type="button" className={className}>
          <Trash2 className="size-3.5" /> Delete
        </button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this recipe?</AlertDialogTitle>
          <AlertDialogDescription>
            {recipe.title} and its cook notes will be deleted. This can't be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {deleteRecipe.error && (
          <p className="text-sm text-red-700 dark:text-red-400" role="alert">
            Couldn't delete this recipe: {deleteRecipe.error.message}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleteRecipe.isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={deleteRecipe.isPending}
            onClick={(event) => {
              // Stay open until it's done, so a failure can be shown here.
              event.preventDefault();
              deleteRecipe.mutate(recipe.id, {
                onSuccess: () => void navigate({ to: "/library", replace: true }),
              });
            }}
            className="bg-accent text-accent-foreground hover:bg-accent/90"
          >
            {deleteRecipe.isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" /> Deleting
              </>
            ) : (
              "Delete"
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
