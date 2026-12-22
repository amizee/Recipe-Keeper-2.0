import { FunctionsFetchError, FunctionsHttpError } from "@supabase/supabase-js";
import { toRecipeCategory, type RecipeCategory } from "@/lib/categories";
import type { Ingredient } from "@/lib/recipes";
import { capitalizeFirst, capitalizeWords } from "@/lib/utils";

/** An ingredient as the import function returns it, or as saved in a recipe. */
type ImportedIngredient = {
  name?: string;
  qty?: string | number;
  unit?: string;
  section?: string | null;
};

/**
 * A row of the editable ingredient list. A heading covers the ingredients below
 * it, up to the next heading.
 */
export type IngredientRow = IngredientItemRow | HeadingRow;
export type IngredientItemRow = {
  kind: "ingredient";
  id: string;
  name: string;
  qty: string;
  unit: string;
};
export type HeadingRow = { kind: "heading"; id: string; text: string };

let lastRowId = 0;
/** Identifies a row while it's being edited, so it can be moved around. Never saved. */
const nextRowId = () => `row-${++lastRowId}`;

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
  ingredients: IngredientRow[];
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

export function createEmptyIngredient(): IngredientRow {
  return { kind: "ingredient", id: nextRowId(), name: "", qty: "", unit: "" };
}

export function createEmptyHeading(): IngredientRow {
  return { kind: "heading", id: nextRowId(), text: "" };
}

/** Lists the ingredients, adding a heading row wherever the section changes. */
export function toIngredientRows(items: ImportedIngredient[]): IngredientRow[] {
  const rows: IngredientRow[] = [];
  let currentSection = "";
  for (const item of items) {
    const name = capitalizeFirst(item.name ?? "");
    if (!name) continue;

    const section = capitalizeWords(item.section ?? "");
    if (section && section !== currentSection) {
      rows.push({ kind: "heading", id: nextRowId(), text: section });
    }
    currentSection = section;

    rows.push({
      kind: "ingredient",
      id: nextRowId(),
      name,
      qty: (item.qty ?? "").toString().trim(),
      unit: (item.unit ?? "").trim(),
    });
  }
  return rows;
}

/**
 * The ingredients to save, each with the heading above it. Rows left blank are
 * skipped, and so are headings with nothing under them.
 */
function rowsToIngredients(rows: IngredientRow[]) {
  const ingredients: { name: string; qtyRaw: string; unit: string; section: string | null }[] = [];
  let section: string | null = null;
  for (const row of rows) {
    if (row.kind === "heading") {
      section = capitalizeWords(row.text) || section;
      continue;
    }
    const name = capitalizeFirst(row.name);
    if (name) ingredients.push({ name, qtyRaw: row.qty.trim(), unit: row.unit.trim(), section });
  }
  return ingredients;
}

/** The ingredients and steps ready to save, or what the user needs to fix first. */
export function checkRecipeContent(
  rows: IngredientRow[],
  steps: string[],
): { ingredients: Ingredient[]; steps: string[] } | { error: string } {
  const ingredients = rowsToIngredients(rows).map(({ qtyRaw, ...ingredient }) => ({
    ...ingredient,
    qty: Number.parseFloat(qtyRaw),
  }));
  if (ingredients.length === 0) return { error: "Add at least one ingredient before saving." };

  const invalidQty = ingredients.find((ingredient) => !Number.isFinite(ingredient.qty));
  if (invalidQty) {
    return { error: `Ingredient '${invalidQty.name}' must have a numeric quantity.` };
  }

  const cleanSteps = steps.map((step) => step.trim()).filter((step) => step.length > 0);
  if (cleanSteps.length === 0) {
    return { error: "Add at least one preparation step before saving." };
  }
  return { ingredients, steps: cleanSteps };
}

export type IngredientGroup = {
  /** Null for ingredients above the first heading. */
  heading: HeadingRow | null;
  items: { row: IngredientItemRow; index: number }[];
  /** Where the group's rows begin in the full list, and the position just after them. */
  start: number;
  end: number;
};

/** Splits the ingredient list at its headings, so each part can be shown as a box. */
export function groupIngredientRows(rows: IngredientRow[]): IngredientGroup[] {
  const groups: IngredientGroup[] = [];
  rows.forEach((row, index) => {
    if (row.kind === "heading") {
      groups.push({ heading: row, items: [], start: index, end: index + 1 });
      return;
    }
    if (groups.length === 0) groups.push({ heading: null, items: [], start: index, end: index });
    const group = groups[groups.length - 1];
    group.items.push({ row, index });
    group.end = index + 1;
  });
  return groups;
}

/** Moves the rows from `start` up to `end` so they come before the row now at `to`. */
export function moveIngredientRows(
  rows: IngredientRow[],
  start: number,
  end: number,
  to: number,
): IngredientRow[] {
  if (to >= start && to <= end) return rows;
  const moved = rows.slice(start, end);
  return to < start
    ? [...rows.slice(0, to), ...moved, ...rows.slice(to, start), ...rows.slice(end)]
    : [...rows.slice(0, start), ...rows.slice(end, to), ...moved, ...rows.slice(to)];
}

export function normalizeDraft(
  input: Partial<Omit<ImportDraft, "ingredients">> & {
    sourceUrl: string;
    ingredients?: ImportedIngredient[];
  },
): ImportDraft {
  const ingredients = toIngredientRows(input.ingredients ?? []);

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
