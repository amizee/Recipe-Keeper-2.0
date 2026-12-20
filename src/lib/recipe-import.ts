import { FunctionsFetchError, FunctionsHttpError } from "@supabase/supabase-js";
import { toRecipeCategory, type RecipeCategory } from "@/lib/categories";
import { capitalizeFirst } from "@/lib/utils";

export type ImportIngredient = {
  name: string;
  qty: string;
  unit: string;
};

export type ImportDraft = {
  sourceUrl: string;
  extractionMethod: "json-ld" | "microdata" | "html-fallback" | "unknown";
  warnings: string[];
  title: string;
  subtitle: string;
  source: string;
  imageUrl: string;
  time: string;
  baseServings: string;
  category: RecipeCategory;
  note: string;
  ingredients: ImportIngredient[];
  steps: string[];
};

export const EMPTY_IMPORT_DRAFT: ImportDraft = {
  sourceUrl: "",
  extractionMethod: "unknown",
  warnings: [],
  title: "",
  subtitle: "",
  source: "Imported from URL",
  imageUrl: "",
  time: "",
  baseServings: "4",
  category: "Other",
  note: "",
  ingredients: [],
  steps: [],
};

export function createEmptyIngredient(): ImportIngredient {
  return { name: "", qty: "", unit: "" };
}

export function normalizeDraft(input: Partial<ImportDraft> & { sourceUrl: string }): ImportDraft {
  const ingredients = (input.ingredients ?? [])
    .map((item) => ({
      name: capitalizeFirst(item.name ?? ""),
      qty: (item.qty ?? "").toString().trim(),
      unit: (item.unit ?? "").trim(),
    }))
    .filter((item) => item.name.length > 0);

  const steps = (input.steps ?? []).map((step) => step.trim()).filter((step) => step.length > 0);

  return {
    sourceUrl: input.sourceUrl,
    extractionMethod: input.extractionMethod ?? "unknown",
    warnings: input.warnings ?? [],
    title: capitalizeFirst(input.title ?? ""),
    subtitle: (input.subtitle ?? "").trim(),
    source: capitalizeFirst(input.source ?? "Imported from URL"),
    imageUrl: (input.imageUrl ?? "").trim(),
    time: (input.time ?? "").trim(),
    baseServings: normalizeServings(input.baseServings),
    // A category the site gave, mapped to one of ours; "Other" when there was none.
    category: toRecipeCategory(input.category),
    note: (input.note ?? "").trim(),
    ingredients,
    steps,
  };
}

/**
 * The recipe row to save. Title and source are capitalised here too, since the
 * user may have edited them after import.
 */
export function draftToInsertPayload(draft: ImportDraft) {
  return {
    title: capitalizeFirst(draft.title),
    subtitle: draft.subtitle || null,
    source: capitalizeFirst(draft.source) || null,
    source_url: /^https?:\/\//i.test(draft.sourceUrl.trim()) ? draft.sourceUrl.trim() : null,
    image_path: draft.imageUrl || null,
    time: draft.time || null,
    base_servings: Math.max(1, Number.parseInt(draft.baseServings, 10) || 4),
    category: toRecipeCategory(draft.category),
    note: draft.note || null,
  };
}

export function slugifyRecipeId(input: string) {
  const slug = input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");

  return slug.length > 0 ? slug : `recipe-${Date.now()}`;
}

function normalizeServings(value: string | number | undefined) {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return String(Math.round(value));
  }

  const parsed = Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return "4";
  }

  return String(parsed);
}

/**
 * supabase-js reports any non-2xx answer as "Edge Function returned a non-2xx
 * status code"; the function's own explanation is in the response body.
 */
export async function describeInvokeError(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    const body = await (error.context as Response).json().catch(() => null);
    if (body && typeof body.error === "string" && body.error) {
      return body.error;
    }
  }
  if (error instanceof FunctionsFetchError) {
    return "Couldn't reach the import service. Check your connection, and that the 'import-recipe-url' Edge Function is deployed.";
  }
  return "Import failed. Please try again.";
}
