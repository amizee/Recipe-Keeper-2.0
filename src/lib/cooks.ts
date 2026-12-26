import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { cookNoteKeys } from "@/lib/cook-notes";
import { recipeKeys } from "@/lib/recipes";
import { supabase } from "@/lib/supabase/client";

const BUCKET = "cook-photos";

/** Photos larger than this on their longest side are scaled down before upload. */
const MAX_PHOTO_SIDE = 2560;
/** JPEG quality for scaled-down photos. 0.9 is visually indistinguishable from the original. */
const JPEG_QUALITY = 0.9;
/** How long a photo link stays valid. Cooks are re-fetched (with new links) well before then. */
const SIGNED_URL_SECONDS = 60 * 60;

/** Image types the bucket accepts; anything else (e.g. HEIC) is converted to JPEG. */
const UPLOADABLE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

/** A photo and caption from one cook of a recipe, as the journal shows it. */
export type Capture = {
  id: string;
  /** Null once the recipe has been deleted; recipeTitle then says what it was. */
  recipeId: string | null;
  recipeTitle: string | null;
  image: string;
  date: string;
  caption: string;
  photoPath: string;
  /** Chosen by the user to appear in the journal's slideshow. */
  featured: boolean;
};

type CookRow = {
  id: string;
  recipe_id: string | null;
  recipe_title: string | null;
  cooked_on: string;
  caption: string | null;
  photo_path: string;
  is_featured: boolean;
};

export const cookKeys = {
  root: ["cooks"] as const,
  list: (userId: string | undefined) => ["cooks", userId, "list"] as const,
};

/** The signed-in user's cooks, newest first, each with a temporary link to its photo. */
async function fetchCooks(): Promise<Capture[]> {
  const { data, error } = await supabase
    .from("cooks")
    .select("id, recipe_id, recipe_title, cooked_on, caption, photo_path, is_featured")
    .order("cooked_on", { ascending: false })
    .order("created_at", { ascending: false })
    .returns<CookRow[]>();
  if (error) throw error;
  if (data.length === 0) return [];

  const { data: signed, error: signError } = await supabase.storage.from(BUCKET).createSignedUrls(
    data.map((row) => row.photo_path),
    SIGNED_URL_SECONDS,
  );
  if (signError) throw signError;
  const urlByPath = new Map(signed.map((s) => [s.path, s.signedUrl]));

  return data.flatMap((row) => {
    const image = urlByPath.get(row.photo_path);
    // A cook whose photo is missing from storage is skipped rather than shown broken.
    if (!image) return [];
    return [
      {
        id: row.id,
        recipeId: row.recipe_id,
        recipeTitle: row.recipe_title,
        image,
        date: row.cooked_on,
        caption: row.caption ?? "",
        photoPath: row.photo_path,
        featured: row.is_featured,
      },
    ];
  });
}

export function useCooks() {
  const { user } = useAuth();
  return useQuery({
    queryKey: cookKeys.list(user?.id),
    queryFn: fetchCooks,
    enabled: Boolean(user),
    // Refresh before the signed photo links expire.
    staleTime: (SIGNED_URL_SECONDS / 2) * 1000,
    refetchInterval: (SIGNED_URL_SECONDS / 2) * 1000,
  });
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(
        new Error("This photo couldn't be opened. Try a JPEG or PNG (HEIC works best in Safari)."),
      );
    };
    img.src = url;
  });
}

/**
 * Gets a photo ready to upload. Photos within MAX_PHOTO_SIDE in a format the
 * bucket accepts go up untouched; larger ones, or other formats like HEIC,
 * are redrawn as JPEG with the longest side at most MAX_PHOTO_SIDE.
 */
export async function preparePhoto(file: File): Promise<Blob> {
  const img = await loadImage(file);
  const longest = Math.max(img.naturalWidth, img.naturalHeight);

  if (longest <= MAX_PHOTO_SIDE && UPLOADABLE_TYPES.has(file.type)) return file;

  const scale = Math.min(1, MAX_PHOTO_SIDE / longest);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.naturalWidth * scale);
  canvas.height = Math.round(img.naturalHeight * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser couldn't process this photo.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("Your browser couldn't process this photo.")),
      "image/jpeg",
      JPEG_QUALITY,
    ),
  );
}

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** "2026-12-19" → "19-12-2026". Rearranges the text, so no time-zone shifts. */
export function formatCookDate(isoDate: string) {
  const [year, month, day] = isoDate.split("-");
  return day && month && year ? `${day}-${month}-${year}` : isoDate;
}

/** Longest caption allowed. The journal grid cuts off anything past two lines. */
export const MAX_CAPTION_LENGTH = 55;

/** Cuts a caption to the limit, without leaving half an emoji at the end. */
export function limitCaption(caption: string) {
  return caption.slice(0, MAX_CAPTION_LENGTH).replace(/[\uD800-\uDBFF]$/, "");
}

export type NewCook = { recipeId: string; photo: File; date: string; caption: string };

/** Logs a cook: uploads the photo, then saves the cook. Bumps the recipe's cooked count. */
export function useLogCook() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ recipeId, photo, date, caption }: NewCook) => {
      if (!user) throw new Error("Sign in to log a cook.");

      const blob = await preparePhoto(photo);
      const path = `${user.id}/${crypto.randomUUID()}.${EXTENSIONS[blob.type] ?? "jpg"}`;

      const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(path, blob, { contentType: blob.type, cacheControl: "31536000" });
      if (uploadError) throw uploadError;

      const { error: insertError } = await supabase.from("cooks").insert({
        recipe_id: recipeId,
        cooked_on: date,
        caption: limitCaption(caption.trim()) || null,
        photo_path: path,
      });
      if (insertError) {
        // Don't leave an orphaned photo behind.
        await supabase.storage.from(BUCKET).remove([path]);
        throw insertError;
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: cookKeys.root });
      void queryClient.invalidateQueries({ queryKey: recipeKeys.root });
    },
  });
}

/** Deletes a cook and its photo. Lowers the recipe's cooked count. */
export function useDeleteCook() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (cook: Pick<Capture, "id" | "photoPath">) => {
      const { error } = await supabase.from("cooks").delete().eq("id", cook.id);
      if (error) throw error;
      // The cook is gone either way; a leftover file is harmless, so don't fail on it.
      await supabase.storage.from(BUCKET).remove([cook.photoPath]);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: cookKeys.root });
      void queryClient.invalidateQueries({ queryKey: recipeKeys.root });
    },
  });
}

/** Saves which cooks appear in the journal's slideshow: exactly the given ones. */
export function useSetFeaturedCooks() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (cookIds: string[]) => {
      const { error } = await supabase.rpc("set_featured_cooks", { p_cook_ids: cookIds });
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: cookKeys.root });
    },
  });
}

/**
 * Deletes a recipe. The database removes its ingredients, steps and cook notes
 * with it. Its cooks and their photos stay in the journal.
 */
export function useDeleteRecipe() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (recipeId: string) => {
      const { error } = await supabase.from("recipes").delete().eq("id", recipeId);
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: recipeKeys.root });
      void queryClient.invalidateQueries({ queryKey: cookKeys.root });
      // A recipe imported again can get the same ID, so don't keep the old notes around.
      queryClient.removeQueries({ queryKey: cookNoteKeys.root, type: "inactive" });
      void queryClient.invalidateQueries({ queryKey: cookNoteKeys.root });
    },
  });
}
