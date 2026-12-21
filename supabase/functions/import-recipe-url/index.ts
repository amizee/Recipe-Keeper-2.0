import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

type ParseMethod = "json-ld" | "microdata" | "html-fallback" | "unknown";

type DraftIngredient = {
  name: string;
  qty: string;
  unit: string;
  /** The subheading it's listed under, or "" for none. */
  section: string;
};

type DraftResponse = {
  sourceUrl: string;
  extractionMethod: ParseMethod;
  warnings: string[];
  title: string;
  subtitle: string;
  source: string;
  imageUrl: string;
  time: string;
  baseServings: string;
  category: string;
  note: string;
  ingredients: DraftIngredient[];
  steps: string[];
};

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const MAX_HTML_BYTES = 1_500_000;

/** An error whose message is safe to show the user, with the HTTP status to answer with. */
class ImportError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** A message the user can act on, for a status the recipe site answered with. */
function describeRemoteStatus(status: number) {
  if (status === 401 || status === 403) {
    return "This website blocks automatic imports, so the recipe can't be fetched. Try another site, or add the recipe by hand.";
  }
  if (status === 404 || status === 410) {
    return "That page wasn't found on the website. Check the URL and try again.";
  }
  if (status === 429) {
    return "The website is limiting requests right now. Wait a minute and try again.";
  }
  if (status >= 500) {
    return `The website had an error (HTTP ${status}). Try again later.`;
  }
  return `The website refused the request (HTTP ${status}).`;
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }

  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  try {
    const body = await req.json().catch(() => {
      throw new ImportError("Request body must be JSON.", 400);
    });
    const rawUrl = String(body?.url ?? "").trim();
    if (!rawUrl) {
      return json({ error: "URL is required." }, 400);
    }

    const recipeUrl = validateHttpUrl(rawUrl);

    const html = await fetchRecipeHtml(recipeUrl);
    const parsed = parseRecipeFromHtml(html, recipeUrl);

    return json(parsed, 200);
  } catch (error) {
    if (error instanceof ImportError) {
      return json({ error: error.message }, error.status);
    }
    console.error("import-recipe-url failed:", error);
    return json({ error: "Something went wrong while importing this recipe." }, 500);
  }
});

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json",
    },
  });
}

function validateHttpUrl(input: string) {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new ImportError("Invalid URL format.", 400);
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new ImportError("Only http and https URLs are supported.", 400);
  }

  return url.toString();
}

async function fetchRecipeHtml(url: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);

  try {
    let response: Response;
    try {
      response = await fetch(url, {
        method: "GET",
        redirect: "follow",
        signal: controller.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; HeirloomImporter/1.0; +https://supabase.com)",
          Accept: "text/html,application/xhtml+xml",
        },
      });
    } catch (error) {
      if (controller.signal.aborted) {
        throw new ImportError("The website took too long to respond. Try again later.", 504);
      }
      console.error("Fetching recipe page failed:", error);
      throw new ImportError("Couldn't reach that website. Check the URL and try again.", 502);
    }

    // 502: the request was fine, the recipe site is what failed.
    if (!response.ok) {
      throw new ImportError(describeRemoteStatus(response.status), 502);
    }

    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("text/html")) {
      throw new ImportError("That link isn't a web page, so there's no recipe to import.", 422);
    }

    const contentLength = Number.parseInt(response.headers.get("content-length") || "0", 10);
    if (Number.isFinite(contentLength) && contentLength > MAX_HTML_BYTES) {
      throw new ImportError("That page is too large to import.", 422);
    }

    const html = await response.text();
    if (new TextEncoder().encode(html).byteLength > MAX_HTML_BYTES) {
      throw new ImportError("That page is too large to import.", 422);
    }

    return html;
  } finally {
    clearTimeout(timeout);
  }
}

function parseRecipeFromHtml(html: string, sourceUrl: string): DraftResponse {
  const jsonLdResult = parseFromJsonLd(html);
  if (jsonLdResult) {
    return normalizeDraft(jsonLdResult, sourceUrl, "json-ld");
  }

  const microdataResult = parseFromMicrodata(html);
  if (microdataResult) {
    return normalizeDraft(microdataResult, sourceUrl, "microdata");
  }

  const fallbackResult = parseFromMetaFallback(html);
  return normalizeDraft(fallbackResult, sourceUrl, "html-fallback");
}

function parseFromJsonLd(html: string) {
  const blocks = Array.from(
    html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi),
  ).map((match) => match[1]);

  const candidates: Record<string, unknown>[] = [];
  // Nodes that other nodes point at with { "@id": ... } (e.g. the recipe's author).
  const nodesById: NodeIndex = new Map();

  for (const block of blocks) {
    try {
      const data = JSON.parse(block.trim());
      collectJsonLdRecipes(data, candidates, nodesById);
    } catch {
      // Ignore malformed JSON-LD blocks and continue.
    }
  }

  if (candidates.length === 0) {
    return null;
  }

  const recipe = candidates[0];
  const title = toSingleString(recipe.name);
  const ingredientValues = toStringArray(recipe.recipeIngredient);
  const ingredients = parseIngredientStrings(
    ingredientValues,
    findIngredientSections(html, ingredientValues, title),
  );

  return {
    title,
    subtitle: toSingleString(recipe.description),
    source: extractSourceName(
      recipe,
      nodesById,
      extractMetaContent(html, "property", "og:site_name"),
    ),
    imageUrl: extractImage(recipe.image),
    time: normalizeDuration(
      toSingleString(recipe.totalTime),
      toSingleString(recipe.prepTime),
      toSingleString(recipe.cookTime),
    ),
    baseServings: extractServings(recipe.recipeYield),
    category: toSingleString(recipe.recipeCategory),
    note: extractRecipeNotes(html),
    ingredients,
    steps: parseJsonLdInstructions(recipe.recipeInstructions),
    warnings: [],
  };
}

type NodeIndex = Map<string, Record<string, unknown>>;

function collectJsonLdRecipes(
  input: unknown,
  recipes: Record<string, unknown>[],
  nodesById: NodeIndex,
) {
  if (!input) return;

  if (Array.isArray(input)) {
    for (const item of input) {
      collectJsonLdRecipes(item, recipes, nodesById);
    }
    return;
  }

  if (typeof input !== "object") return;

  const obj = input as Record<string, unknown>;
  if (typeof obj["@id"] === "string" && Object.keys(obj).length > 1) {
    nodesById.set(obj["@id"], obj);
  }

  const type = String(obj["@type"] ?? "").toLowerCase();
  if (type.includes("recipe")) {
    recipes.push(obj);
  }

  if (Array.isArray(obj["@graph"])) {
    collectJsonLdRecipes(obj["@graph"], recipes, nodesById);
  }

  if (obj.mainEntity) {
    collectJsonLdRecipes(obj.mainEntity, recipes, nodesById);
  }
}

/**
 * Recipe notes from WP Recipe Maker, the plugin most food blogs use. Ingredients
 * often say "(Note 1)", which means nothing without these.
 */
function extractRecipeNotes(html: string): string {
  const open = html.match(
    /<div[^>]*class=["'](?:[^"']*\s)?wprm-recipe-notes(?:\s[^"']*)?["'][^>]*>/i,
  );
  if (!open || open.index === undefined) return "";

  const body = html
    .slice(open.index + open[0].length, open.index + open[0].length + 20_000)
    .replace(/<div[^>]*>\s*<\/div>/gi, "\n");
  const end = body.search(/<\/div>/i);
  const content = end === -1 ? body : body.slice(0, end);

  return sanitizeMultiline(content.replace(/<br\s*\/?\s*>|<\/(?:p|li|span)>/gi, "\n"));
}

function parseFromMicrodata(html: string) {
  const ingredientValues = Array.from(
    html.matchAll(/itemprop=["']recipeIngredient["'][^>]*>([\s\S]*?)<\//gi),
  ).map((match) => sanitize(match[1]));

  const stepValues = Array.from(
    html.matchAll(/itemprop=["'](?:recipeInstructions|text)["'][^>]*>([\s\S]*?)<\//gi),
  )
    .map((match) => sanitize(match[1]))
    .filter(Boolean);

  if (ingredientValues.length === 0 && stepValues.length === 0) {
    return null;
  }

  const title =
    extractMetaContent(html, "property", "og:title") || extractTagContent(html, "title") || "";

  return {
    title,
    subtitle: extractMetaContent(html, "name", "description"),
    source: "Imported from URL",
    imageUrl: extractMetaContent(html, "property", "og:image"),
    time: "",
    baseServings: "4",
    category: "",
    note: "",
    ingredients: parseIngredientStrings(
      ingredientValues,
      findIngredientSections(html, ingredientValues, title),
    ),
    steps: stepValues,
    warnings: [],
  };
}

function parseFromMetaFallback(html: string) {
  return {
    title:
      extractMetaContent(html, "property", "og:title") || extractTagContent(html, "title") || "",
    subtitle: extractMetaContent(html, "name", "description"),
    source:
      extractMetaContent(html, "property", "og:site_name") ||
      extractMetaContent(html, "name", "author") ||
      "Imported from URL",
    imageUrl: extractMetaContent(html, "property", "og:image"),
    time: "",
    baseServings: "4",
    category: "",
    note: "",
    ingredients: [],
    steps: [],
    warnings: [],
  };
}

function normalizeDraft(
  input: {
    title: string;
    subtitle: string;
    source: string;
    imageUrl: string;
    time: string;
    baseServings: string;
    category: string;
    note: string;
    ingredients: DraftIngredient[];
    steps: string[];
    warnings: string[];
  },
  sourceUrl: string,
  method: ParseMethod,
): DraftResponse {
  const warnings = [...input.warnings];

  const title = sanitize(input.title);
  const subtitle = sanitize(input.subtitle);
  const source = sanitize(input.source) || "Imported from URL";
  const imageUrl = sanitize(input.imageUrl);
  const time = sanitize(input.time);
  const baseServings = normalizeServings(input.baseServings);
  const category = sanitize(input.category);
  const note = sanitizeMultiline(input.note);

  const ingredients = input.ingredients
    .map((item) => ({
      name: sanitize(item.name),
      qty: sanitize(item.qty),
      unit: sanitize(item.unit),
      section: sanitize(item.section),
    }))
    .filter((item) => item.name.length > 0);

  const steps = input.steps.map(sanitize).filter(Boolean);

  if (!title) warnings.push("Title could not be detected.");
  if (ingredients.length === 0) warnings.push("No ingredients were detected.");
  if (steps.length === 0) warnings.push("No preparation steps were detected.");

  return {
    sourceUrl,
    extractionMethod: method,
    warnings,
    title,
    subtitle,
    source,
    imageUrl,
    time,
    baseServings,
    category,
    note,
    ingredients,
    steps,
  };
}

// Only these words count as units, so "2 large eggs" stays qty 2, name "large eggs".
const UNITS = [
  "fl\\.? ?oz",
  "tablespoons?",
  "tbsps?",
  "tbs",
  "teaspoons?",
  "tsps?",
  "cups?",
  "kilograms?",
  "kgs?",
  "grams?",
  "g",
  "milligrams?",
  "mg",
  "millilit(?:re|er)s?",
  "ml",
  "lit(?:re|er)s?",
  "l",
  "ounces?",
  "oz",
  "pounds?",
  "lbs?",
  "pints?",
  "quarts?",
  "qts?",
  "pinch(?:es)?",
  "dash(?:es)?",
  "cloves?",
  "cans?",
  "tins?",
  "sticks?",
  "slices?",
  "bunch(?:es)?",
  "handfuls?",
  "sprigs?",
  "pieces?",
  "packets?",
  "packages?",
  "heads?",
  "stalks?",
  "sheets?",
  "cm",
  "inch(?:es)?",
].join("|");

const QTY = String.raw`\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?`;
const UNIT = String.raw`(?:${UNITS})\.?(?![a-z])`;

// "2 1/2 cups flour", "250g macaroni", "2-3 cloves garlic"
const INGREDIENT_PATTERN = new RegExp(
  String.raw`^(${QTY})(?:\s*(?:-|–|to)\s*(?:${QTY}))?\s*(${UNIT})?\s*(.*)$`,
  "i",
);
// The same amount in another unit right after the first: "/ 8 oz" or "(15g)".
const ALT_MEASURE_PATTERN = new RegExp(
  String.raw`^(?:\/\s*(?:${QTY})\s*${UNIT}|\(\s*(?:${QTY})\s*${UNIT}\s*\))\s*`,
  "i",
);

const UNICODE_FRACTIONS: Record<string, string> = {
  "½": "1/2",
  "⅓": "1/3",
  "⅔": "2/3",
  "¼": "1/4",
  "¾": "3/4",
  "⅕": "1/5",
  "⅛": "1/8",
  "⅜": "3/8",
  "⅝": "5/8",
  "⅞": "7/8",
};

// A list item's own text, a heading, or a WP Recipe Maker group name (any tag).
const LIST_TOKEN_PATTERN = new RegExp(
  [
    String.raw`<li\b[^>]*>(?<item>(?:(?!<\/?(?:li|h[2-6])\b)[\s\S])*)`,
    String.raw`<(?<tag>h[2-6])\b[^>]*>(?<heading>[\s\S]*?)<\/\k<tag>>`,
    String.raw`<(?<groupTag>[a-z]+)\b[^>]*\bwprm-recipe-ingredient-group-name\b[^>]*>(?<group>[\s\S]*?)<\/\k<groupTag>>`,
  ].join("|"),
  "gi",
);

type Heading = { text: string; tag: string };

/**
 * The subheading each ingredient is listed under on the page, such as "For the
 * topping". Recipe data leaves these out, so they're read from the page's own list.
 * Returns [] when there are none, or when the list can't be matched with certainty.
 */
function findIngredientSections(html: string, items: string[], title: string): string[] {
  const wanted = items.map(toMatchKey);
  if (wanted.length === 0 || wanted.includes("")) return [];

  // Every list item on the page, with the latest heading before it.
  const listed: { key: string; heading: Heading }[] = [];
  let heading: Heading = { text: "", tag: "" };
  const body = html.replace(/<(script|style)\b[\s\S]*?<\/\1>|<!--[\s\S]*?-->/gi, "");
  for (const { groups } of body.matchAll(LIST_TOKEN_PATTERN)) {
    if (groups?.item !== undefined) {
      listed.push({ key: toMatchKey(groups.item), heading });
    } else {
      heading = {
        text: cleanHeading(groups?.heading ?? groups?.group ?? ""),
        tag: (groups?.tag ?? groups?.groupTag ?? "").toLowerCase(),
      };
    }
  }

  // Find all the ingredients in order, preferring where they sit closest together:
  // an earlier list elsewhere on the page may mention one of them too.
  let best: { span: number; headings: Heading[] } | null = null;
  for (let start = 0; start < listed.length; start++) {
    if (listed[start].key !== wanted[0]) continue;

    const headings: Heading[] = [];
    let end = start;
    for (; end < listed.length && headings.length < wanted.length; end++) {
      if (listed[end].key === wanted[headings.length]) headings.push(listed[end].heading);
    }
    if (headings.length < wanted.length) break;
    if (!best || end - start < best.span) best = { span: end - start, headings };
  }
  if (!best) return [];

  // The first heading may belong to the page rather than the list, such as
  // "Ingredients" or a "Nutrition" tab. A real subheading uses the same tag as the rest.
  const first = best.headings[0];
  const next = best.headings.find((other) => other !== first);
  const isPageHeading =
    first.tag !== next?.tag ||
    /^ingredients\b/i.test(first.text) ||
    toMatchKey(first.text) === toMatchKey(title);
  const sections = best.headings.map((h) => (isPageHeading && h === first ? "" : h.text));

  return new Set(sections).size > 1 ? sections : [];
}

/** Letters and digits only, so checkboxes, brackets and "½" vs "1/2" don't matter. */
function toMatchKey(value: string) {
  return sanitize(value)
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
}

/** "Graham Cracker Crust¹:" → "Graham Cracker Crust" */
function cleanHeading(value: string) {
  return sanitize(value).replace(/[\s:*¹²³⁴-⁹]+$/, "");
}

/** `sections` holds the subheading of each item, or is empty when there are none. */
function parseIngredientStrings(items: string[], sections: string[]): DraftIngredient[] {
  return items
    .map((raw, index) => ({
      text: normalizeFractionChars(sanitize(raw)),
      section: sections[index] ?? "",
    }))
    .filter(({ text }) => Boolean(text))
    .map(({ text, section }) => {
      const match = text.match(INGREDIENT_PATTERN);
      if (!match || !match[3]) {
        return { name: cleanIngredientName(text), qty: "1", unit: "", section };
      }

      let rest = match[3];
      if (match[2]) {
        rest = rest.replace(ALT_MEASURE_PATTERN, "");
      }
      rest = rest.replace(/^of\s+/i, "");

      return {
        qty: parseQuantity(match[1]),
        unit: match[2] ? match[2].replace(/\.$/, "") : "",
        name: cleanIngredientName(rest),
        section,
      };
    });
}

/** "1½" → "1 1/2", "⅔" → "2/3" */
function normalizeFractionChars(value: string) {
  return value
    .replace(/⁄/g, "/")
    .replace(/(\d?)\s*([½⅓⅔¼¾⅕⅛⅜⅝⅞])/g, (_, whole: string, frac: string) =>
      whole ? `${whole} ${UNICODE_FRACTIONS[frac]}` : UNICODE_FRACTIONS[frac],
    );
}

/** "2/3" → "0.67", "1 1/2" → "1.5" */
function parseQuantity(value: string) {
  const total = value
    .trim()
    .split(/\s+/)
    .reduce((sum, part) => {
      const [top, bottom] = part.split("/").map(Number);
      return sum + (bottom ? top / bottom : top);
    }, 0);

  return Number.isFinite(total) ? String(Number(total.toFixed(2))) : value;
}

/**
 * Tidies the brackets WP Recipe Maker leaves in ingredient names:
 * "milk (, warmed (low or full fat))" → "milk, warmed (low or full fat)"
 * "panko breadcrumbs ((Note 1))"      → "panko breadcrumbs"
 */
function cleanIngredientName(value: string) {
  let name = value
    .replace(/\(\s*(?:see\s+)?notes?\s*\d+[^()]*\)/gi, "")
    .replace(/\b(?:see\s+)?notes?\s*\d+\b/gi, "");

  let previous;
  do {
    previous = name;
    name = unwrapRedundantParens(name.replace(/\(\s*\)/g, ""));
  } while (name !== previous);

  return sanitize(
    name
      .replace(/\s+,/g, ",")
      .replace(/,(\s*,)+/g, ",")
      .replace(/^[\s,]+|[\s,]+$/g, ""),
  );
}

/** Replaces one "((x))" with "(x)", or one "(, x)" with ", x". */
function unwrapRedundantParens(value: string) {
  for (let open = value.indexOf("("); open !== -1; open = value.indexOf("(", open + 1)) {
    const close = findClosingParen(value, open);
    if (close === -1) return value;

    const inner = value.slice(open + 1, close).trim();
    const before = value.slice(0, open);
    const after = value.slice(close + 1);

    if (inner.startsWith("(") && findClosingParen(inner, 0) === inner.length - 1) {
      return `${before}${inner}${after}`;
    }
    if (inner.startsWith(",")) {
      return `${before.trimEnd()}, ${inner.slice(1).trim()}${after}`;
    }
  }
  return value;
}

function findClosingParen(value: string, open: number) {
  let depth = 0;
  for (let i = open; i < value.length; i++) {
    if (value[i] === "(") depth++;
    if (value[i] === ")" && --depth === 0) return i;
  }
  return -1;
}

function parseJsonLdInstructions(value: unknown): string[] {
  if (!value) return [];

  if (typeof value === "string") return [value];

  if (Array.isArray(value)) {
    return value.flatMap((item) => parseJsonLdInstructions(item));
  }

  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;

    if (typeof obj.text === "string") {
      return [obj.text];
    }

    if (Array.isArray(obj.itemListElement)) {
      return obj.itemListElement.flatMap((item) => parseJsonLdInstructions(item));
    }
  }

  return [];
}

function extractSourceName(
  recipe: Record<string, unknown>,
  nodesById: NodeIndex,
  siteName: string,
) {
  return (
    extractName(recipe.publisher, nodesById) ||
    siteName ||
    extractName(recipe.author, nodesById) ||
    "Imported from URL"
  );
}

function extractName(value: unknown, nodesById: NodeIndex): string {
  if (!value) return "";

  if (typeof value === "string") return sanitize(value);

  if (Array.isArray(value)) {
    for (const entry of value) {
      const name = extractName(entry, nodesById);
      if (name) return name;
    }
    return "";
  }

  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    if (typeof obj.name === "string") {
      return sanitize(obj.name);
    }
    // A reference such as { "@id": "#/schema/person/123" }: look the node up.
    const target = typeof obj["@id"] === "string" ? nodesById.get(obj["@id"]) : undefined;
    if (target && typeof target.name === "string") {
      return sanitize(target.name);
    }
  }

  return "";
}

function extractImage(value: unknown): string {
  if (!value) return "";

  if (typeof value === "string") return sanitize(value);

  if (Array.isArray(value)) {
    for (const entry of value) {
      const image = extractImage(entry);
      if (image) return image;
    }
    return "";
  }

  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    if (typeof obj.url === "string") return sanitize(obj.url);
  }

  return "";
}

function extractServings(value: unknown): string {
  if (typeof value === "number") {
    return normalizeServings(String(value));
  }

  if (typeof value === "string") {
    return normalizeServings(value);
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      const servings = extractServings(item);
      if (servings) return servings;
    }
  }

  return "4";
}

function normalizeServings(value: string) {
  const match = value.match(/\d+/);
  if (!match) return "4";

  const parsed = Number.parseInt(match[0], 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return "4";
  }

  return String(parsed);
}

function toSingleString(value: unknown): string {
  if (typeof value === "string") return sanitize(value);

  if (Array.isArray(value)) {
    for (const item of value) {
      if (typeof item === "string" && item.trim()) {
        return sanitize(item);
      }
    }
  }

  return "";
}

function toStringArray(value: unknown): string[] {
  if (!value) return [];

  if (typeof value === "string") return [value];

  if (Array.isArray(value)) {
    return value
      .map((item) => (typeof item === "string" ? item : ""))
      .filter((item) => item.trim().length > 0);
  }

  return [];
}

/** Total time, or prep + cook when the total is missing, as "45 min" or "1h 10m". */
function normalizeDuration(total: string, prep: string, cook: string): string {
  const totalMinutes = isoDurationToMinutes(total);
  if (totalMinutes) return formatMinutes(totalMinutes);

  const summed = (isoDurationToMinutes(prep) ?? 0) + (isoDurationToMinutes(cook) ?? 0);
  if (summed > 0) return formatMinutes(summed);

  // Not an ISO duration (some sites write "1 hour"): keep their text.
  return isoDurationToMinutes(total) === null ? total : "";
}

/** "PT1H10M" → 70. Returns null for anything that isn't an ISO 8601 duration. */
function isoDurationToMinutes(value: string): number | null {
  const match = value
    .trim()
    .match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+(?:\.\d+)?S)?)?$/i);
  if (!match) return null;

  const [, days = "0", hours = "0", minutes = "0"] = match;
  return Number(days) * 1440 + Number(hours) * 60 + Number(minutes);
}

function formatMinutes(total: number) {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (!hours) return `${minutes} min`;
  if (!minutes) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  deg: "°",
  times: "×",
  frac12: "½",
  frac14: "¼",
  frac34: "¾",
  sup1: "¹",
  sup2: "²",
  sup3: "³",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  prime: "′",
  Prime: "″",
};

/** "I&#039;ve" → "I've", "9&quot;" → '9"' */
function decodeEntities(value: string) {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (entity, code: string) => {
    if (code.startsWith("#")) {
      const point =
        code[1].toLowerCase() === "x"
          ? Number.parseInt(code.slice(2), 16)
          : Number.parseInt(code.slice(1), 10);
      return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : entity;
    }
    return NAMED_ENTITIES[code] ?? NAMED_ENTITIES[code.toLowerCase()] ?? entity;
  });
}

/** Text with any HTML tags and entities removed, on one line. */
function sanitize(value: string) {
  return decodeEntities(value.replace(/<\/?[a-z][^>]*>/gi, " "))
    .replace(/\s+/g, " ")
    .trim();
}

/** Like sanitize, but keeps line breaks; a run of empty lines becomes one. */
function sanitizeMultiline(value: string) {
  return value
    .replace(/<br\s*\/?\s*>/gi, "\n")
    .split("\n")
    .map(sanitize)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function extractMetaContent(html: string, attr: "name" | "property", value: string) {
  const escaped = escapeRegex(value);
  const expression = new RegExp(
    `<meta[^>]*${attr}=["']${escaped}["'][^>]*content=["']([^"']+)["'][^>]*>`,
    "i",
  );
  const reverseExpression = new RegExp(
    `<meta[^>]*content=["']([^"']+)["'][^>]*${attr}=["']${escaped}["'][^>]*>`,
    "i",
  );

  const direct = html.match(expression)?.[1];
  if (direct) return sanitize(direct);

  const reverse = html.match(reverseExpression)?.[1];
  if (reverse) return sanitize(reverse);

  return "";
}

function extractTagContent(html: string, tag: string) {
  const expression = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i");
  const match = html.match(expression);
  if (!match) return "";
  return sanitize(match[1]);
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
