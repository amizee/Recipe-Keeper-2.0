import { useRef } from "react";
import { Camera, Loader2 } from "lucide-react";
import { RecipeImage } from "@/components/recipe-image";
import { useUpdateRecipePhoto, type Recipe } from "@/lib/recipes";

/** The photo on the recipe page, with a button to replace it. */
export function RecipePhoto({ recipe }: { recipe: Recipe }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const updatePhoto = useUpdateRecipePhoto();

  return (
    <div>
      <div className="relative aspect-4/3 md:aspect-16/10 lg:aspect-4/5 rounded-2xl lg:rounded-3xl overflow-hidden ring-1 ring-line bg-muted">
        <RecipeImage src={recipe.image} alt={recipe.title} loading="eager" />
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          hidden
          onChange={(event) => {
            const photo = event.target.files?.[0];
            // Clear it, so choosing the same photo again after a failure still counts.
            event.target.value = "";
            if (photo) updatePhoto.mutate({ id: recipe.id, photo });
          }}
        />
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          disabled={updatePhoto.isPending}
          className="absolute bottom-3 right-3 h-9 px-3 rounded-lg bg-card/90 text-card-foreground ring-1 ring-line text-xs font-medium flex items-center gap-1.5 hover:bg-card transition"
        >
          {updatePhoto.isPending ? (
            <>
              <Loader2 className="size-3.5 animate-spin" /> Saving…
            </>
          ) : (
            <>
              <Camera className="size-3.5" /> {recipe.image ? "Change photo" : "Add photo"}
            </>
          )}
        </button>
      </div>
      {updatePhoto.error && (
        <p className="mt-2 text-xs text-red-600" role="alert">
          Couldn't update the photo: {updatePhoto.error.message}
        </p>
      )}
    </div>
  );
}
