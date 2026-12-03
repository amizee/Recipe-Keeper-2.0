import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

type ParseMethod = "json-ld" | "microdata" | "html-fallback" | "unknown";

type DraftIngredient = {
  name: string;
  qty: string;
  unit: string;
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

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }

  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  try {
    const body = await req.json();
    const rawUrl = String(body?.url ?? "").trim();
    if (!rawUrl) {
      return json({ error: "URL is required." }, 400);
    }

    const recipeUrl = validateHttpUrl(rawUrl);

    const html = await fetchRecipeHtml(recipeUrl);
    const parsed = parseRecipeFromHtml(html, recipeUrl);

    return json(parsed, 200);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected failure";
    return json({ error: message }, 400);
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
    throw new Error("Invalid URL format.");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Only http and https URLs are supported.");
  }

  return url.toString();
}

async function fetchRecipeHtml(url: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);

  try {
    const response = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; HeirloomImporter/1.0; +https://supabase.com)",
        Accept: "text/html,application/xhtml+xml",
      },
    });

    if (!response.ok) {
      throw new Error(`Remote site returned HTTP ${response.status}.`);
    }

    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("text/html")) {
      throw new Error("URL did not return an HTML document.");
    }

    const contentLength = Number.parseInt(response.headers.get("content-length") || "0", 10);
    if (Number.isFinite(contentLength) && contentLength > MAX_HTML_BYTES) {
      throw new Error("Document is too large to import.");
    }

    const html = await response.text();
    if (new TextEncoder().encode(html).byteLength > MAX_HTML_BYTES) {
      throw new Error("Document exceeded maximum import size.");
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

  for (const block of blocks) {
    try {
      const data = JSON.parse(block.trim());
      collectJsonLdRecipes(data, candidates);
    } catch {
      // Ignore malformed JSON-LD blocks and continue.
    }
  }

  if (candidates.length === 0) {
    return null;
  }

  const recipe = candidates[0];
  const ingredients = parseIngredientStrings(toStringArray(recipe.recipeIngredient));

  return {
    title: toSingleString(recipe.name),
    subtitle: toSingleString(recipe.description),
    source: extractSourceName(recipe),
    imageUrl: extractImage(recipe.image),
    time: normalizeIsoDuration(
      toSingleString(recipe.totalTime) ||
        mergeDurations(toSingleString(recipe.prepTime), toSingleString(recipe.cookTime)),
    ),
    baseServings: extractServings(recipe.recipeYield),
    category: toSingleString(recipe.recipeCategory),
    note: "",
    ingredients,
    steps: parseJsonLdInstructions(recipe.recipeInstructions),
    warnings: [],
  };
}

function collectJsonLdRecipes(input: unknown, recipes: Record<string, unknown>[]) {
  if (!input) return;

  if (Array.isArray(input)) {
    for (const item of input) {
      collectJsonLdRecipes(item, recipes);
    }
    return;
  }

  if (typeof input !== "object") return;

  const obj = input as Record<string, unknown>;
  const type = String(obj["@type"] ?? "").toLowerCase();
  if (type.includes("recipe")) {
    recipes.push(obj);
  }

  if (Array.isArray(obj["@graph"])) {
    collectJsonLdRecipes(obj["@graph"], recipes);
  }

  if (obj.mainEntity) {
    collectJsonLdRecipes(obj.mainEntity, recipes);
  }
}

function parseFromMicrodata(html: string) {
  const ingredientValues = Array.from(
    html.matchAll(/itemprop=["']recipeIngredient["'][^>]*>([\s\S]*?)<\//gi),
  ).map((match) => stripHtml(match[1]));

  const stepValues = Array.from(
    html.matchAll(/itemprop=["'](?:recipeInstructions|text)["'][^>]*>([\s\S]*?)<\//gi),
  )
    .map((match) => stripHtml(match[1]))
    .filter(Boolean);

  if (ingredientValues.length === 0 && stepValues.length === 0) {
    return null;
  }

  return {
    title:
      extractMetaContent(html, "property", "og:title") || extractTagContent(html, "title") || "",
    subtitle: extractMetaContent(html, "name", "description"),
    source: "Imported from URL",
    imageUrl: extractMetaContent(html, "property", "og:image"),
    time: "",
    baseServings: "4",
    category: "",
    note: "",
    ingredients: parseIngredientStrings(ingredientValues),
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
  const note = sanitize(input.note);

  const ingredients = input.ingredients
    .map((item) => ({
      name: sanitize(item.name),
      qty: sanitize(item.qty),
      unit: sanitize(item.unit),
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

function parseIngredientStrings(items: string[]) {
  return items
    .map((raw) => sanitize(raw))
    .filter(Boolean)
    .map((text) => {
      const match = text.match(/^([0-9]+(?:\.[0-9]+)?(?:\/[0-9]+)?)\s*([a-zA-Z]+)?\s+(.+)$/);
      if (!match) {
        return { name: text, qty: "1", unit: "" };
      }

      return {
        qty: normalizeFraction(match[1]),
        unit: sanitize(match[2] || ""),
        name: sanitize(match[3]),
      };
    });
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

function extractSourceName(recipe: Record<string, unknown>) {
  const publisher = recipe.publisher;
  const author = recipe.author;

  const publisherName = extractName(publisher);
  if (publisherName) return publisherName;

  const authorName = extractName(author);
  if (authorName) return authorName;

  return "Imported from URL";
}

function extractName(value: unknown): string {
  if (!value) return "";

  if (typeof value === "string") return sanitize(value);

  if (Array.isArray(value)) {
    for (const entry of value) {
      const name = extractName(entry);
      if (name) return name;
    }
    return "";
  }

  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    if (typeof obj.name === "string") {
      return sanitize(obj.name);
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

function normalizeIsoDuration(value: string): string {
  const input = value.trim();
  if (!input.startsWith("P")) return input;

  const match = input.match(/P(?:\d+D)?T?(?:(\d+)H)?(?:(\d+)M)?/i);
  if (!match) return input;

  const hours = Number.parseInt(match[1] || "0", 10);
  const minutes = Number.parseInt(match[2] || "0", 10);

  if (!hours && !minutes) return input;

  if (hours && minutes) return `${hours}h ${minutes}m`;
  if (hours) return `${hours}h`;
  return `${minutes} min`;
}

function mergeDurations(prep: string, cook: string): string {
  if (!prep && !cook) return "";
  if (!prep) return cook;
  if (!cook) return prep;
  return `${prep} + ${cook}`;
}

function sanitize(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function stripHtml(value: string) {
  return sanitize(
    value
      .replace(/<br\s*\/?\s*>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'"),
  );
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
  return stripHtml(match[1]);
}

function normalizeFraction(value: string) {
  if (!value.includes("/")) return value;

  const [left, right] = value.split("/");
  const numerator = Number.parseFloat(left);
  const denominator = Number.parseFloat(right);
  if (!numerator || !denominator) {
    return value;
  }

  return (numerator / denominator).toFixed(2).replace(/\.00$/, "");
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
