import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import {
  getRecipePhotoLinks,
  isStoredRecipePhoto,
  recipePhotoFolder,
  removePhoto,
  SIGNED_URL_SECONDS,
  uploadPhoto,
} from "@/lib/photos";
import { supabase } from "@/lib/supabase/client";
import { toRecipeCategory, type RecipeCategory } from "@/lib/categories";
import { capitalizeFirst } from "@/lib/utils";

export type Ingredient = {
  name: string;
  qty: number;
  unit: string;
  /** The subheading it's listed under, such as "For the topping". */
  section: string | null;
};

export type Step = {
  content: string;
  /** The subheading it's listed under, such as "For the topping". */
  section: string | null;
};

/** A recipe as shown in lists: enough to render a card and search by ingredient. */
export type RecipeSummary = {
  id: string;
  title: string;
  subtitle: string;
  source: string;
  /** The web page the recipe was imported from, or null if it wasn't saved. */
  sourceUrl: string | null;
  /** Image URL, or null when the recipe has none. */
  image: string | null;
  time: string;
  baseServings: number;
  category: RecipeCategory;
  note: string;
  cookedTimes: number;
  isFavourite: boolean;
  ingredientNames: string[];
};

export type Recipe = RecipeSummary & {
  ingredients: Ingredient[];
  steps: Step[];
};

const SUMMARY_COLUMNS =
  "id, title, subtitle, source, image_path, time, base_servings, category, note, cooked_times, is_favourite, source_url";

type RecipeRow = {
  id: string;
  title: string;
  subtitle: string | null;
  source: string | null;
  source_url: string | null;
  image_path: string | null;
  time: string | null;
  base_servings: number;
  category: string | null;
  note: string | null;
  cooked_times: number;
  is_favourite: boolean;
};

function toSummary(
  row: RecipeRow,
  ingredientNames: string[],
  photoLinks: Map<string, string>,
): RecipeSummary {
  return {
    id: row.id,
    title: capitalizeFirst(row.title),
    subtitle: row.subtitle ?? "",
    source: capitalizeFirst(row.source ?? ""),
    sourceUrl: row.source_url || null,
    image: isStoredRecipePhoto(row.image_path)
      ? (photoLinks.get(row.image_path) ?? null)
      : row.image_path || null,
    time: row.time ?? "",
    baseServings: row.base_servings,
    category: toRecipeCategory(row.category),
    note: row.note ?? "",
    cookedTimes: row.cooked_times,
    isFavourite: row.is_favourite,
    ingredientNames,
  };
}

/** The signed-in user's recipes, newest first. Row level security limits them to their own. */
async function fetchRecipes(): Promise<RecipeSummary[]> {
  const { data, error } = await supabase
    .from("recipes")
    .select(`${SUMMARY_COLUMNS}, ingredients(name)`)
    .order("created_at", { ascending: false })
    .returns<(RecipeRow & { ingredients: { name: string }[] })[]>();
  if (error) throw error;

  const photoLinks = await getRecipePhotoLinks(data.map((row) => row.image_path));
  return data.map((row) =>
    toSummary(
      row,
      row.ingredients.map((ingredient) => ingredient.name),
      photoLinks,
    ),
  );
}

/** One recipe with its ingredients and steps, or null if it doesn't exist (or isn't yours). */
async function fetchRecipe(id: string): Promise<Recipe | null> {
  const { data, error } = await supabase
    .from("recipes")
    .select(
      `${SUMMARY_COLUMNS}, ingredients(name, qty, unit, section, sort_order), steps(step_number, content, section)`,
    )
    .eq("id", id)
    .returns<
      (RecipeRow & {
        ingredients: (Ingredient & { sort_order: number })[];
        steps: (Step & { step_number: number })[];
      })[]
    >()
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;

  const ingredients = [...data.ingredients]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map(({ name, qty, unit, section }) => ({ name, qty: Number(qty), unit, section }));
  const steps = [...data.steps]
    .sort((a, b) => a.step_number - b.step_number)
    .map(({ content, section }) => ({ content, section }));

  return {
    ...toSummary(
      data,
      ingredients.map((ingredient) => ingredient.name),
      await getRecipePhotoLinks([data.image_path]),
    ),
    ingredients,
    steps,
  };
}

/**
 * Cache keys include the user's ID, so switching accounts never shows the previous
 * user's recipes. Invalidate `recipeKeys.root` after changing recipes.
 */
export const recipeKeys = {
  root: ["recipes"] as const,
  list: (userId: string | undefined) => ["recipes", userId, "list"] as const,
  detail: (userId: string | undefined, id: string) => ["recipes", userId, "detail", id] as const,
};

/** Refetch often enough that links to uploaded photos never expire while in use. */
const REFETCH_MS = (SIGNED_URL_SECONDS / 2) * 1000;

export function useRecipes() {
  const { user } = useAuth();
  return useQuery({
    queryKey: recipeKeys.list(user?.id),
    queryFn: fetchRecipes,
    enabled: Boolean(user),
    refetchInterval: REFETCH_MS,
  });
}

export function useRecipe(id: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: recipeKeys.detail(user?.id, id),
    queryFn: () => fetchRecipe(id),
    enabled: Boolean(user),
    refetchInterval: REFETCH_MS,
  });
}

/**
 * Saves an edited recipe. The description, ingredients and steps save all or
 * nothing. The note saves just before them, so if they fail, saving again is safe.
 */
export function useUpdateRecipe() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (recipe: {
      id: string;
      subtitle: string;
      note: string;
      ingredients: Ingredient[];
      steps: Step[];
    }) => {
      const { error: noteError } = await supabase
        .from("recipes")
        .update({ note: recipe.note.trim() || null })
        .eq("id", recipe.id);
      if (noteError) throw noteError;

      const { error } = await supabase.rpc("update_recipe_content", {
        p_recipe_id: recipe.id,
        p_subtitle: recipe.subtitle,
        p_ingredients: recipe.ingredients,
        p_steps: recipe.steps,
      });
      if (error) throw error;
    },
    // Wait for the refetch, so the recipe page opens with the saved version.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: recipeKeys.root }),
  });
}

/** Replaces a recipe's photo with an uploaded one, and removes the upload it replaces. */
export function useUpdateRecipePhoto() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, photo }: { id: string; photo: File }) => {
      if (!user) throw new Error("Sign in to change the photo.");

      const { data: previous, error: loadError } = await supabase
        .from("recipes")
        .select("image_path")
        .eq("id", id)
        .single<{ image_path: string | null }>();
      if (loadError) throw loadError;

      const path = await uploadPhoto(photo, recipePhotoFolder(user.id));
      const { error } = await supabase
        .from("recipes")
        .update({ image_path: path })
        .eq("id", id)
        .select("id")
        .single();
      if (error) {
        // Don't leave an orphaned photo behind.
        await removePhoto(path);
        throw error;
      }
      if (isStoredRecipePhoto(previous.image_path)) await removePhoto(previous.image_path);
    },
    // Wait for the refetch, so the button stays busy until the new photo is there.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: recipeKeys.root }),
  });
}

/**
 * Marks a recipe as a favourite or not. The heart updates straight away in the
 * library and on the recipe page; if saving fails, it flips back.
 */
export function useSetFavourite() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, isFavourite }: { id: string; isFavourite: boolean }) => {
      const { error } = await supabase
        .from("recipes")
        .update({ is_favourite: isFavourite })
        .eq("id", id);
      if (error) throw error;
    },
    onMutate: async ({ id, isFavourite }) => {
      await queryClient.cancelQueries({ queryKey: recipeKeys.root });
      const previous = queryClient.getQueriesData({ queryKey: recipeKeys.root });
      // Both the library list and the open recipe live under recipeKeys.root.
      queryClient.setQueriesData<RecipeSummary[] | Recipe | null>(
        { queryKey: recipeKeys.root },
        (old) => {
          if (!old) return old;
          if (Array.isArray(old)) {
            return old.map((recipe) => (recipe.id === id ? { ...recipe, isFavourite } : recipe));
          }
          return old.id === id ? { ...old, isFavourite } : old;
        },
      );
      return { previous };
    },
    onError: (_error, _variables, context) => {
      for (const [key, data] of context?.previous ?? []) queryClient.setQueryData(key, data);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: recipeKeys.root }),
  });
}
