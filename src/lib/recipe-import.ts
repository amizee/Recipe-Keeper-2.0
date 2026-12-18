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
  category: string;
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
  category: "",
  note: "",
  ingredients: [],
  steps: [],
};

export function createEmptyIngredient(): ImportIngredient {
  return { name: "", qty: "", unit: "" };
}

/** Trims the text and upper-cases its first character, leaving the rest as-is. */
export function capitalizeFirst(value: string) {
  const trimmed = value.trim();
  return trimmed.charAt(0).toLocaleUpperCase() + trimmed.slice(1);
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
    title: (input.title ?? "").trim(),
    subtitle: (input.subtitle ?? "").trim(),
    source: (input.source ?? "Imported from URL").trim(),
    imageUrl: (input.imageUrl ?? "").trim(),
    time: (input.time ?? "").trim(),
    baseServings: normalizeServings(input.baseServings),
    category: (input.category ?? "").trim(),
    note: (input.note ?? "").trim(),
    ingredients,
    steps,
  };
}

export function draftToInsertPayload(draft: ImportDraft) {
  return {
    title: draft.title,
    subtitle: draft.subtitle || null,
    source: draft.source || null,
    image_path: draft.imageUrl || null,
    time: draft.time || null,
    base_servings: Math.max(1, Number.parseInt(draft.baseServings, 10) || 4),
    category: draft.category || null,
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
