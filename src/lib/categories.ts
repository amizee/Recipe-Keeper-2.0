/**
 * The only categories a recipe can have. The database enforces the same list
 * (see supabase/migrations/20261220010000_fixed_recipe_categories.sql).
 */
export const RECIPE_CATEGORIES = ["Breakfast", "Mains", "Dessert", "Other"] as const;

export type RecipeCategory = (typeof RECIPE_CATEGORIES)[number];

// What recipe sites call these categories, checked in this order.
const CATEGORY_PATTERNS: [RecipeCategory, RegExp][] = [
  ["Breakfast", /\b(?:breakfasts?|brunch(?:es)?)\b/i],
  // Lunch and dinner are both mains.
  ["Mains", /\b(?:lunch(?:es)?|dinners?|suppers?|mains?|main (?:courses?|dish(?:es)?|meals?))\b/i],
  ["Dessert", /\b(?:desserts?|puddings?|sweets?)\b/i],
];

/**
 * One of RECIPE_CATEGORIES for any category text: "dessert" → "Dessert",
 * "Brunch" → "Breakfast", "Dinner" or "Main course" → "Mains", and "Other" for anything
 * else, including no category at all.
 */
export function toRecipeCategory(value: string | null | undefined): RecipeCategory {
  const text = (value ?? "").trim();
  const exact = RECIPE_CATEGORIES.find((category) => category.toLowerCase() === text.toLowerCase());
  if (exact) return exact;
  return CATEGORY_PATTERNS.find(([, pattern]) => pattern.test(text))?.[0] ?? "Other";
}
