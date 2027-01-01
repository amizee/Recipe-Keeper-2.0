import { supabase } from "@/lib/supabase/client";

/** The private bucket for every uploaded photo: cooks, and recipes under "<user id>/recipes/". */
export const PHOTO_BUCKET = "cook-photos";

/** Photos larger than this on their longest side are scaled down before upload. */
const MAX_PHOTO_SIDE = 2560;
/** JPEG quality for scaled-down photos. 0.9 is visually indistinguishable from the original. */
const JPEG_QUALITY = 0.9;
/** How long a photo link stays valid. Photos are re-fetched (with new links) well before then. */
export const SIGNED_URL_SECONDS = 60 * 60;

/** Image types the bucket accepts; anything else (e.g. HEIC) is converted to JPEG. */
const UPLOADABLE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

/** How long a recipe photo's link is reused, so refetching a recipe doesn't reload its photo. */
const REUSE_LINK_MS = (SIGNED_URL_SECONDS / 3) * 1000;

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
async function preparePhoto(file: File): Promise<Blob> {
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

/** Uploads a photo to the user's folder and returns its path in the bucket. */
export async function uploadPhoto(photo: File, folder: string): Promise<string> {
  const blob = await preparePhoto(photo);
  const path = `${folder}/${crypto.randomUUID()}.${EXTENSIONS[blob.type] ?? "jpg"}`;
  const { error } = await supabase.storage
    .from(PHOTO_BUCKET)
    .upload(path, blob, { contentType: blob.type, cacheControl: "31536000" });
  if (error) throw error;
  return path;
}

export async function removePhoto(path: string) {
  await supabase.storage.from(PHOTO_BUCKET).remove([path]);
}

/** The folder for a user's uploaded recipe photos. */
export const recipePhotoFolder = (userId: string) => `${userId}/recipes`;

/** Whether a recipe's image_path is an uploaded photo, rather than a link to another site. */
export function isStoredRecipePhoto(path: string | null | undefined): path is string {
  return Boolean(path && /^[0-9a-f-]{36}\/recipes\//.test(path));
}

const recipePhotoLinks = new Map<string, { url: string; signedAt: number }>();

/**
 * Turns recipes' image_path values into links the browser can load. Uploaded
 * photos get temporary links; other values are left out, as they already are links.
 * A photo that can't be linked is left out too, so its recipe still opens.
 */
export async function getRecipePhotoLinks(paths: (string | null)[]): Promise<Map<string, string>> {
  const now = Date.now();
  const stored = [...new Set(paths.filter(isStoredRecipePhoto))];
  const expired = stored.filter((path) => {
    const link = recipePhotoLinks.get(path);
    return !link || now - link.signedAt > REUSE_LINK_MS;
  });

  if (expired.length > 0) {
    for (const path of expired) recipePhotoLinks.delete(path);
    const { data, error } = await supabase.storage
      .from(PHOTO_BUCKET)
      .createSignedUrls(expired, SIGNED_URL_SECONDS);
    if (error) console.error("Couldn't load recipe photos", error);
    for (const { path, signedUrl } of data ?? []) {
      if (path && signedUrl) recipePhotoLinks.set(path, { url: signedUrl, signedAt: now });
    }
  }

  return new Map(
    stored.flatMap((path) => {
      const link = recipePhotoLinks.get(path);
      return link ? [[path, link.url] as const] : [];
    }),
  );
}
