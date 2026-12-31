import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

type ParseMethod = "json-ld" | "microdata" | "html-fallback" | "unknown";

type DraftIngredient = {
  name: string;
  qty: string;
  unit: string;
  /** The subheading it's listed under, or "" for none. */
  section: string;
};

type DraftStep = {
  content: string;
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
  steps: DraftStep[];
};

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// Some big recipe sites (e.g. Bon Appétit) serve pages over 1.5 MB.
const MAX_HTML_BYTES = 3_000_000;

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
    return normalizeDraft(fillFromPage(jsonLdResult, html), sourceUrl, "json-ld");
  }

  const microdataResult = parseFromMicrodata(html);
  if (microdataResult) {
    return normalizeDraft(fillFromPage(microdataResult, html), sourceUrl, "microdata");
  }

  const fallbackResult = parseFromMetaFallback(html);
  return normalizeDraft(fillFromPage(fallbackResult, html), sourceUrl, "html-fallback");
}

type ParsedRecipe = Omit<DraftResponse, "sourceUrl" | "extractionMethod">;

/** Fills in whatever the recipe data leaves out from what the page itself shows. */
function fillFromPage(draft: ParsedRecipe, html: string): ParsedRecipe {
  const filled = {
    ...draft,
    title: draft.title || findPageTitle(html),
    subtitle:
      draft.subtitle ||
      extractMetaContent(html, "name", "description") ||
      extractMetaContent(html, "property", "og:description"),
    imageUrl:
      draft.imageUrl ||
      extractMetaContent(html, "property", "og:image") ||
      extractMetaContent(html, "name", "twitter:image"),
  };
  if (!filled.time || !filled.baseServings) {
    const text = visibleText(html);
    filled.time ||= findPageTime(text);
    filled.baseServings ||= findPageServings(text);
  }
  return fillFromPageLists(filled, html);
}

/**
 * The page's main heading, when it has just one; otherwise its title for sharing,
 * which on some sites is a tagline rather than the recipe's name.
 */
function findPageTitle(html: string) {
  const mainHeadings = html.match(/<h1\b/gi) ?? [];
  return (
    (mainHeadings.length === 1 && extractTagContent(html, "h1")) ||
    stripSiteSuffix(extractMetaContent(html, "property", "og:title")) ||
    stripSiteSuffix(extractTagContent(html, "title"))
  );
}

/** The page's text with each block on its own line, without scripts and styles. */
function visibleText(html: string) {
  return html
    .replace(/<(script|style|svg|head)\b[\s\S]*?<\/\1>|<!--[\s\S]*?-->/gi, "")
    .replace(/\s+/g, " ")
    .replace(
      /<br\b[^>]*>|<\/?(?:p|div|li|ul|ol|h[1-6]|t[dhr]|d[ldt]|section|article)\b[^>]*>/gi,
      "\n",
    )
    .split("\n")
    .map((line) => normalizeFractionChars(sanitize(line)))
    .filter(Boolean)
    .join("\n");
}

/** "Total Time: 1 hr, 15 min" → "1h 15m", or prep + cook time when there's no total. */
function findPageTime(text: string) {
  const total = findLabelledMinutes(text, "total(?: time)?|ready in");
  const minutes =
    total ||
    findLabelledMinutes(text, "prep(?:aration)?(?: time)?") +
      findLabelledMinutes(text, "cook(?:ing)?(?: time)?");
  return minutes ? formatMinutes(minutes) : "";
}

/** Minutes in the first duration right after one of these labels at the start of a line, or 0. */
function findLabelledMinutes(text: string, labels: string) {
  const amount = (units: string) =>
    String.raw`(?:(\d+ \d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)\s*(?:${units})\b\.?)`;
  const pattern = new RegExp(
    String.raw`^(?:${labels})\s*:?\s*(?=\d)${amount("hours?|hrs?|h")}?[\s,]*(?:and\s+)?${amount("minutes?|mins?|m")}?`,
    "gim",
  );
  for (const [, hours, minutes] of text.matchAll(pattern)) {
    const total = Number(parseQuantity(hours ?? "0")) * 60 + Number(parseQuantity(minutes ?? "0"));
    if (total > 0) return Math.round(total);
  }
  return 0;
}

/** The number in a line such as "Serves 4", "Yield: 12 cookies" or "6 servings", or "". */
function findPageServings(text: string) {
  const match =
    text.match(/^(?:serves|servings)\s*:?\s*(\d+)\b(?!\s*(?:g|oz|ml|cups?)\b)/im) ??
    text.match(/^(\d+)(?:\s*(?:-|–|to)\s*\d+)?\s+(?:servings?|people|portions)$/im) ??
    text.match(/^(?:yields?|makes)\s*:?\s*([^\n]*\d[^\n]*)/im);
  return match ? normalizeServings(match[1]) : "";
}

const INGREDIENTS_HEADING = /^ingredients(?: list)?$/i;
const METHOD_HEADING =
  /^(?:(?:(?:cooking|preparation|recipe) )?(?:instructions|directions|method|steps)|preparation)$/i;
const NOTES_HEADING = /^(?:(?:recipe|chef'?s|cook'?s) )?notes?$/i;

/**
 * Fills in ingredients or steps the recipe data leaves out, from the lists the
 * page shows under its "Ingredients" and "Directions" headings. Some sites
 * (Joshua Weissman) only put the title, photo and times in their data.
 */
function fillFromPageLists(draft: ParsedRecipe, html: string): ParsedRecipe {
  if (draft.ingredients.length > 0 && draft.steps.length > 0) return draft;

  const body = html.replace(/<(script|style)\b[\s\S]*?<\/\1>|<!--[\s\S]*?-->/gi, "");
  const filled = { ...draft };
  const notes: string[] = [];
  /** The list under a heading; items in a "Notes" part go to the recipe's note instead. */
  const readList = (heading: RegExp) => {
    const items = findListUnderHeading(body, heading);
    notes.push(...items.filter((i) => NOTES_HEADING.test(i.section)).map((i) => i.text));
    return items.filter((i) => !NOTES_HEADING.test(i.section));
  };

  if (draft.ingredients.length === 0) {
    const items = readList(INGREDIENTS_HEADING);
    filled.ingredients = parseIngredientStrings(
      items.map((item) => item.text),
      items.map((item) => item.section),
    );
  }
  if (draft.steps.length === 0) {
    filled.steps = readList(METHOD_HEADING).map(({ text, section }) => ({
      content: text,
      section: cleanStepSection(section, draft.title),
    }));
  }
  if (!draft.note) {
    filled.note = notes.length > 1 ? notes.map((note) => `- ${note}`).join("\n") : notes.join("");
  }
  return filled;
}

/** The list items under the first matching heading that has any, each with its subheading. */
function findListUnderHeading(body: string, wanted: RegExp): { text: string; section: string }[] {
  for (const match of body.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi)) {
    if (!wanted.test(cleanHeading(match[2]))) continue;

    const items: { text: string; section: string }[] = [];
    let section = "";
    const content = contentAfterHeading(
      body,
      (match.index ?? 0) + match[0].length,
      Number(match[1]),
    );
    for (const { groups } of content.matchAll(LIST_TOKEN_PATTERN)) {
      const item = groups?.item ?? groups?.paragraphItem;
      if (item === undefined) {
        section = cleanHeading(groups?.heading ?? groups?.group ?? groups?.listTitle ?? "");
      } else if (sanitize(item)) {
        items.push({ text: sanitize(item), section });
      }
    }
    if (items.length > 0) return items;
  }
  return [];
}

/**
 * The HTML a heading covers: up to the next heading of its level or above, and
 * no further than the end of the box it's in, so menus and comments further down
 * aren't read. A heading alone in its own box covers what follows that box.
 */
function contentAfterHeading(body: string, start: number, level: number) {
  const nextHeading = body.slice(start).search(new RegExp(`<h[1-${level}]\\b`, "i"));
  const content = nextHeading === -1 ? body.slice(start) : body.slice(start, start + nextHeading);

  let depth = 0;
  for (const tag of content.matchAll(/<(\/?)(?:div|section|article|aside|main)\b[^>]*>/gi)) {
    depth += tag[1] ? -1 : 1;
    // Closing a box the heading is in: stop there once a list has been passed.
    if (tag[1] && depth < 0) {
      const covered = content.slice(0, tag.index);
      if (/<li\b/i.test(covered)) return covered;
      depth = 0;
    }
  }
  return content;
}

function parseFromJsonLd(html: string) {
  // The quotes around the type are optional: some sites (e.g. Yoast SEO's minified output) leave them out.
  const blocks = Array.from(
    html.matchAll(/<script[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi),
  ).map((match) => match[1]);

  const candidates: Record<string, unknown>[] = [];
  // Nodes that other nodes point at with { "@id": ... } (e.g. the recipe's author).
  const nodesById: NodeIndex = new Map();

  for (const block of blocks) {
    const data = parseJsonLenient(block.trim());
    // Malformed blocks are skipped; another may still hold the recipe.
    if (data !== undefined) collectJsonLdRecipes(data, candidates, nodesById);
  }

  if (candidates.length === 0) {
    return null;
  }

  const recipe = candidates[0];
  const title = toSingleString(recipe.name) || findPageTitle(html);
  const { items: ingredientValues, sections: inlineSections } = splitInlineHeadings(
    toStringArray(recipe.recipeIngredient),
  );
  const ingredients = parseIngredientStrings(
    ingredientValues,
    inlineSections ?? findListSections(html, ingredientValues, title),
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
    steps: resolveStepSections(parseJsonLdInstructions(recipe.recipeInstructions), html, title),
    warnings: [],
  };
}

/**
 * JSON.parse, but also accepts raw line breaks and tabs inside strings, which
 * some sites leave in their recipe data (strict JSON requires "\\n"). Outside
 * strings they're just whitespace, so swapping them for spaces is safe.
 * Returns undefined when the text can't be read either way.
 */
function parseJsonLenient(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    try {
      // Raw control characters (e.g. a literal newline inside a string) are
      // invalid JSON, and some sites emit them; matching them is the point here.
      // eslint-disable-next-line no-control-regex
      return JSON.parse(text.replace(/[\u0000-\u001f]+/g, " "));
    } catch {
      return undefined;
    }
  }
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

/**
 * Recipes marked up with itemprop attributes instead of JSON-LD, such as
 * Smitten Kitchen (Jetpack's recipe block) and Nigella's community recipes.
 */
function parseFromMicrodata(html: string) {
  const { items: ingredientValues, sections: inlineSections } = splitInlineHeadings(
    elementsInner(html, itempropOpenTag("recipeIngredient")).map(sanitize),
  );

  // The instructions are one element holding every step, or one element per step.
  // Jetpack's recipe block leaves the itemprop off, so its class is the fallback.
  let instructionBlocks = elementsInner(html, itempropOpenTag("recipeInstructions"));
  if (instructionBlocks.length === 0) {
    instructionBlocks = elementsInner(html, classOpenTag("jetpack-recipe-directions"));
  }
  const stepLines = instructionBlocks.flatMap(splitIntoLines);

  if (ingredientValues.length === 0 && stepLines.length === 0) {
    return null;
  }

  const title = firstItemprop(html, "name") || findPageTitle(html);

  return {
    title,
    subtitle: firstItemprop(html, "description") || extractMetaContent(html, "name", "description"),
    source:
      extractMetaContent(html, "property", "og:site_name") ||
      firstItemprop(html, "author") ||
      "Imported from URL",
    imageUrl:
      itempropAttribute(html, "image", "src|content") ||
      extractMetaContent(html, "property", "og:image"),
    time: normalizeDuration(
      itempropAttribute(html, "totalTime", "datetime|content"),
      itempropAttribute(html, "prepTime", "datetime|content"),
      itempropAttribute(html, "cookTime", "datetime|content"),
    ),
    baseServings: extractServings(firstItemprop(html, "recipeYield")),
    category: firstItemprop(html, "recipeCategory"),
    note: "",
    ingredients: parseIngredientStrings(
      ingredientValues,
      inlineSections ?? findListSections(html, ingredientValues, title),
    ),
    steps: resolveMicrodataSteps(stepLines, html, title),
    warnings: [],
  };
}

/** Matches the opening tag of an element with this itemprop; group 1 is the tag name. */
function itempropOpenTag(prop: string) {
  return new RegExp(String.raw`<([a-z][a-z0-9]*)\b[^>]*\bitemprop=["']${prop}["'][^>]*>`, "gi");
}

/** Matches the opening tag of an element with this class; group 1 is the tag name. */
function classOpenTag(className: string) {
  return new RegExp(
    String.raw`<([a-z][a-z0-9]*)\b[^>]*\bclass=["'][^"']*\b${className}\b[^"']*["'][^>]*>`,
    "gi",
  );
}

// Elements that never have a closing tag.
const VOID_TAGS = new Set(["meta", "img", "link", "br", "hr", "input", "source"]);

/**
 * The inner HTML of every element whose opening tag `openTag` matches (group 1
 * must be the tag name), up to its own closing tag, so nested tags of the same
 * name don't cut it short. Void elements such as <meta> give "".
 */
function elementsInner(html: string, openTag: RegExp): string[] {
  const results: string[] = [];
  for (const match of html.matchAll(openTag)) {
    const tag = match[1].toLowerCase();
    const start = (match.index ?? 0) + match[0].length;
    if (VOID_TAGS.has(tag) || match[0].endsWith("/>")) {
      results.push("");
      continue;
    }
    const tags = new RegExp(String.raw`<(\/?)${tag}\b[^>]*>`, "gi");
    tags.lastIndex = start;
    let depth = 1;
    let end = html.length;
    for (let next = tags.exec(html); next; next = tags.exec(html)) {
      depth += next[1] ? -1 : 1;
      if (depth === 0) {
        end = next.index;
        break;
      }
    }
    results.push(html.slice(start, end));
  }
  return results;
}

/** The text of the first element with this itemprop, or "". */
function firstItemprop(html: string, prop: string) {
  return sanitize(elementsInner(html, itempropOpenTag(prop))[0] ?? "");
}

/** An attribute (e.g. "datetime|content") of the first element with this itemprop, or "". */
function itempropAttribute(html: string, prop: string, attributes: string) {
  const openTag = html.match(itempropOpenTag(prop))?.[0] ?? "";
  const value = openTag.match(new RegExp(String.raw`\b(?:${attributes})=["']([^"']+)["']`, "i"));
  return value ? sanitize(value[1]) : "";
}

type StepLine = { text: string; isHeading: boolean };

/** One line per paragraph, list item, heading or line break, without empty ones. */
function splitIntoLines(innerHtml: string): StepLine[] {
  // Splitting on a pattern with a group keeps the headings, at the odd positions.
  return innerHtml
    .split(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/i)
    .flatMap((part, index) => {
      if (index % 2 === 1) return [{ text: sanitize(part), isHeading: true }];
      return part
        .replace(/<br\s*\/?\s*>|<\/(?:p|li|div)>/gi, "\n")
        .split("\n")
        .map(sanitize)
        .map((text) => ({ text, isHeading: isStepHeading(text) }));
    })
    .filter((line) => line.text);
}

/** "Double Chocolate Layer Cake | Community Recipes | Nigella" → "Double Chocolate Layer Cake" */
function stripSiteSuffix(title: string) {
  return title.split(/\s+[|–—]\s+/)[0].trim();
}

function parseFromMetaFallback(html: string) {
  return {
    title: findPageTitle(html),
    subtitle: extractMetaContent(html, "name", "description"),
    source:
      extractMetaContent(html, "property", "og:site_name") ||
      extractMetaContent(html, "name", "author") ||
      "Imported from URL",
    imageUrl: extractMetaContent(html, "property", "og:image"),
    time: "",
    baseServings: "",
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
    steps: DraftStep[];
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

  const steps = input.steps
    .map((step) => ({ content: sanitize(step.content), section: sanitize(step.section) }))
    .filter((step) => step.content.length > 0);

  if (!title) warnings.push("Title could not be detected.");
  if (ingredients.length === 0) warnings.push("No ingredients were detected.");
  if (steps.length === 0) warnings.push("No preparation steps were detected.");
  if (!input.baseServings) warnings.push("Servings could not be detected, so 4 was used.");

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
  // "1/2 c. sugar". Last, so "cans" and "cups" are tried first.
  "c",
].join("|");

const QTY = String.raw`\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?`;
const UNIT = String.raw`(?:${UNITS})\.?(?![a-z])`;

// "2 1/2 cups flour", "250g macaroni", "2-3 cloves garlic", "1 (12-ounce) can milk".
// Groups: 1 quantity, 2 a size in brackets before the unit, 3 unit, 4 the rest.
const INGREDIENT_PATTERN = new RegExp(
  String.raw`^(${QTY})(?:\s*(?:-|–|to)\s*(?:${QTY}))?\s*(\([^()]*\))?\s*(${UNIT})?\s*(.*)$`,
  "i",
);
// "1 x 400g tin of tomatoes": the "x 400g" is the size of each.
const TIMES_SIZE_PATTERN = new RegExp(
  String.raw`^(${QTY})\s*[x×]\s*(\d+(?:[.,]\d+)?\s*(?:${UNITS})\.?)\s+`,
  "i",
);
// Amount written after the name, as GialloZafferano does: "Mascarpone cheese 2.2 lbs", "Eggs 8".
const TRAILING_AMOUNT_PATTERN = new RegExp(
  String.raw`^(.*?[^\d\s/])\s+(${QTY})\s*(${UNIT})?$`,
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

// One piece of the page's ingredient or step list, in the order tried:
// - a group name marked by its class, in any tag: WP Recipe Maker's
//   "wprm-recipe-ingredient-group-name" (or "-instruction-"), Dotdash Meredith's
//   "…structured-ingredients__list-heading" (Simply Recipes, Allrecipes, Serious Eats)
// - a heading tag
// - a short paragraph right before a list, used as its title (King Arthur: <p>Dough</p><ul>)
// - an ingredient written as a paragraph instead of a list item (Food Network)
// - a list item's own text
const LIST_TOKEN_PATTERN = new RegExp(
  [
    String.raw`<(?<groupTag>[a-z][a-z0-9]*)\b[^>]*\bclass=["'][^"']*\b[\w-]*(?:ingredient|instruction|direction)[\w-]*(?:group-name|heading|header|subhead)[\w-]*[^>]*>(?<group>[\s\S]*?)<\/\k<groupTag>>`,
    String.raw`<(?<tag>h[2-6])\b[^>]*>(?<heading>[\s\S]*?)<\/\k<tag>>`,
    String.raw`<(?<listTitleTag>p)\b[^>]*>(?<listTitle>(?:(?!<\/?p\b)[^]){1,120}?)<\/p>\s*(?=<(?:ul|ol)\b)`,
    String.raw`<p\b[^>]*\bclass=["'][^"']*\bingredient[^"']*["'][^>]*>(?<paragraphItem>[\s\S]*?)<\/p>`,
    String.raw`<li\b[^>]*>(?<item>(?:(?!<\/?(?:li|h[2-6])\b)[\s\S])*)`,
  ].join("|"),
  "gi",
);

type Heading = { text: string; tag: string };

/** Headings that name the whole list, or just number a step, rather than a part of the recipe. */
const GENERIC_LIST_HEADING =
  /^(?:ingredients|(?:(?:cooking|preparation|recipe) )?(?:instructions|directions|method|steps)|preparation|step\s*\d+)$/i;

/**
 * The subheading each ingredient or step is listed under on the page, such as "For
 * the topping". Recipe data leaves these out, so they're read from the page's own list.
 * Returns [] when there are none, or when the list can't be matched with certainty.
 */
function findListSections(html: string, items: string[], title: string): string[] {
  const wanted = items.map(toMatchKey);
  if (wanted.length === 0 || wanted.includes("")) return [];

  // Every list item on the page, with the latest heading before it.
  const listed: { key: string; heading: Heading }[] = [];
  let heading: Heading = { text: "", tag: "" };
  const body = html.replace(/<(script|style)\b[\s\S]*?<\/\1>|<!--[\s\S]*?-->/gi, "");
  for (const { groups } of body.matchAll(LIST_TOKEN_PATTERN)) {
    const item = groups?.item ?? groups?.paragraphItem;
    if (item !== undefined) {
      listed.push({ key: toMatchKey(item), heading });
    } else {
      heading = {
        text: cleanHeading(groups?.heading ?? groups?.group ?? groups?.listTitle ?? ""),
        tag: (groups?.tag ?? groups?.groupTag ?? groups?.listTitleTag ?? "").toLowerCase(),
      };
    }
  }

  // Find all the items in order, preferring where they sit closest together:
  // an earlier list elsewhere on the page may mention one of them too.
  let best: { span: number; headings: Heading[] } | null = null;
  for (let start = 0; start < listed.length; start++) {
    if (!isSameItem(listed[start].key, wanted[0])) continue;

    const headings: Heading[] = [];
    let end = start;
    for (; end < listed.length && headings.length < wanted.length; end++) {
      if (isSameItem(listed[end].key, wanted[headings.length])) {
        headings.push(listed[end].heading);
      }
    }
    if (headings.length < wanted.length) break;
    if (!best || end - start < best.span) best = { span: end - start, headings };
  }
  const headings = best?.headings ?? findLooselyMatchingRun(listed, wanted);
  if (!headings) return [];

  // The first heading may belong to the page rather than the list, such as
  // "Ingredients" or a "Nutrition" tab. A real subheading uses the same tag as the rest.
  const first = headings[0];
  const next = headings.find((other) => other !== first);
  const isPageHeading =
    first.tag !== next?.tag ||
    GENERIC_LIST_HEADING.test(first.text) ||
    toMatchKey(first.text) === toMatchKey(title);
  const sections = headings.map((h) => (isPageHeading && h === first ? "" : h.text));

  return new Set(sections).size > 1 ? sections : [];
}

/** Share of ingredients that must line up for findLooselyMatchingRun to trust a run. */
const LOOSE_MATCH_SHARE = 0.7;

/**
 * Fallback for when not every ingredient can be found: some sites word a few
 * differently on the page than in their recipe data ("finely grated carrots" vs
 * "carrots, finely grated"). Looks for a run of consecutive page items exactly as
 * long as the ingredient list in which most of them line up one-to-one, and
 * returns their headings. Null when no run is convincing enough.
 */
function findLooselyMatchingRun(
  listed: { key: string; heading: Heading }[],
  wanted: string[],
): Heading[] | null {
  const needed = Math.ceil(wanted.length * LOOSE_MATCH_SHARE);
  if (wanted.length < 3) return null;

  let best: { start: number; hits: number } | null = null;
  for (let start = 0; start + wanted.length <= listed.length; start++) {
    let hits = 0;
    for (let i = 0; i < wanted.length; i++) {
      if (isSameItem(listed[start + i].key, wanted[i])) hits++;
    }
    if (hits >= needed && (!best || hits > best.hits)) best = { start, hits };
  }
  return best
    ? listed.slice(best.start, best.start + wanted.length).map((entry) => entry.heading)
    : null;
}

/**
 * Whether an item on the page is this ingredient or step from the recipe data. The page
 * may add a note the data leaves out, such as "8 oz chashu (see how to make it)",
 * so it only has to start with the data's text. Very short keys must match
 * exactly, so "salt" doesn't match "salted butter".
 */
function isSameItem(pageKey: string, dataKey: string) {
  return pageKey === dataKey || (dataKey.length >= 8 && pageKey.startsWith(dataKey));
}

// Spellings of a unit that a site may use in its recipe data and on the page
// interchangeably, such as "1 Tbsp" in the data and "1 tablespoon" in the list.
const UNIT_SPELLINGS: [RegExp, string][] = [
  [/\b(?:tablespoons?|tbsps?|tbls?|tbs)\b/g, "tbsp"],
  [/\b(?:teaspoons?|tsps?)\b/g, "tsp"],
  [/\b(?:ounces?|ozs?)\b/g, "oz"],
  [/\b(?:pounds?|lbs?)\b/g, "lb"],
  [/\b(?:kilograms?|kgs?)\b/g, "kg"],
  [/\b(?:grams?|gr)\b/g, "g"],
  [/\b(?:millilit(?:re|er)s?|mls?)\b/g, "ml"],
  [/\b(?:lit(?:re|er)s?)\b/g, "l"],
  [/\b(?:cups?)\b/g, "cup"],
];

/**
 * Letters and digits only, so checkboxes, brackets and "½" vs "1/2" don't
 * matter, with each unit spelled one way.
 */
function toMatchKey(value: string) {
  let key = sanitize(value).normalize("NFKD").toLowerCase();
  for (const [pattern, unit] of UNIT_SPELLINGS) key = key.replace(pattern, unit);
  return key.replace(/[^\p{L}\p{N}]/gu, "");
}

/** "Graham Cracker Crust¹:" → "Graham Cracker Crust" */
function cleanHeading(value: string) {
  return sanitize(value).replace(/[\s:*¹²³⁴-⁹]+$/, "");
}

/**
 * Whether a line in the ingredient list is really a group name, as some sites
 * (Taste of Home, Jamie Oliver) write them into the recipe data: "FROSTING:" or
 * "TIKKA MASALA PASTE". It has no numbers, and ends with a colon or is two or
 * more words in capitals.
 */
function isInlineHeading(line: string) {
  const text = sanitize(line);
  if (!text || text.length > 50 || /\d/.test(text)) return false;
  if (text.endsWith(":")) return true;
  const letters = text.replace(/[^\p{L}]/gu, "");
  const isCapitals =
    letters.length >= 3 && letters === letters.toUpperCase() && letters !== letters.toLowerCase();
  return isCapitals && text.split(/\s+/).length >= 2;
}

/**
 * Takes group names written into the ingredient list out of it. `sections` is
 * each remaining item's group name, or null when the list has none, so the
 * page's own subheadings can be looked for instead.
 */
function splitInlineHeadings(values: string[]): { items: string[]; sections: string[] | null } {
  if (!values.some(isInlineHeading)) return { items: values, sections: null };

  const items: string[] = [];
  const sections: string[] = [];
  let current = "";
  for (const value of values) {
    if (isInlineHeading(value)) {
      const name = cleanHeading(value);
      // "TIKKA MASALA PASTE" → "Tikka Masala Paste"
      current = name === name.toUpperCase() ? capitalizeWords(name.toLowerCase()) : name;
    } else {
      items.push(value);
      sections.push(current);
    }
  }
  return { items, sections };
}

/** "for the topping" → "For The Topping" */
function capitalizeWords(value: string) {
  return value.replace(
    /(^|[\s(/-])(\p{L})/gu,
    (_, before: string, letter: string) => before + letter.toLocaleUpperCase(),
  );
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
      const match = text.replace(TIMES_SIZE_PATTERN, "$1 ($2) ").match(INGREDIENT_PATTERN);
      if (!match || !match[4]) {
        const trailing = text.match(TRAILING_AMOUNT_PATTERN);
        if (trailing) {
          return {
            name: cleanIngredientName(trailing[1]),
            qty: parseQuantity(trailing[2]),
            unit: trailing[3] ? trailing[3].replace(/\.$/, "") : "",
            section,
          };
        }
        return { name: cleanIngredientName(text), qty: "1", unit: "", section };
      }

      const [, qty, size = "", unitMatch = "", restMatch] = match;
      let unit = unitMatch.replace(/\.$/, "");
      let rest = unit ? restMatch.replace(ALT_MEASURE_PATTERN, "") : restMatch;
      rest = rest.replace(/^of\s+/i, "");
      // A size before the unit goes after the name: "evaporated milk (12-ounce)".
      if (size) rest = `${rest} ${size}`;
      // "2 cloves (optional)": the unit word was the ingredient itself.
      if (
        unit &&
        !cleanIngredientName(rest)
          .replace(/\([^()]*\)/g, "")
          .trim()
      ) {
        rest = `${unit} ${rest}`;
        unit = "";
      }

      return { qty: parseQuantity(qty), unit, name: cleanIngredientName(rest), section };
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

/** The steps in the recipe data, each with the name of the HowToSection it's in, if any. */
function parseJsonLdInstructions(value: unknown, section = ""): DraftStep[] {
  if (!value) return [];

  if (typeof value === "string") return [{ content: value, section }];

  if (Array.isArray(value)) {
    return value.flatMap((item) => parseJsonLdInstructions(item, section));
  }

  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;

    const isSection = String(obj["@type"] ?? "")
      .toLowerCase()
      .includes("howtosection");
    if (isSection && obj.itemListElement) {
      return parseJsonLdInstructions(obj.itemListElement, toSingleString(obj.name) || section);
    }

    if (typeof obj.text === "string") {
      return [{ content: obj.text, section }];
    }

    if (Array.isArray(obj.itemListElement)) {
      return parseJsonLdInstructions(obj.itemListElement, section);
    }
  }

  return [];
}

/**
 * Settles which subheading each JSON-LD step belongs to: the recipe data's own
 * sections, else group names written in as steps, else the page's subheadings.
 */
function resolveStepSections(parsed: DraftStep[], html: string, title: string): DraftStep[] {
  const steps = parsed.filter((step) => sanitize(step.content));

  if (steps.some((step) => step.section)) {
    const named = steps.map((step) => ({
      ...step,
      section: cleanStepSection(step.section, title),
    }));
    // One section around every step only repeats that these are the steps.
    return new Set(named.map((step) => step.section)).size > 1
      ? named
      : named.map((step) => ({ ...step, section: "" }));
  }

  const lines = steps.map(({ content }) => ({ text: content, isHeading: isStepHeading(content) }));
  return groupStepLines(lines, title) ?? addPageSections(steps, html, title);
}

/** The same for microdata, where headings among the steps are already marked. */
function resolveMicrodataSteps(lines: StepLine[], html: string, title: string): DraftStep[] {
  return (
    groupStepLines(lines, title) ??
    addPageSections(
      lines.map((line) => ({ content: line.text, section: "" })),
      html,
      title,
    )
  );
}

function addPageSections(steps: DraftStep[], html: string, title: string): DraftStep[] {
  const sections = findListSections(
    html,
    steps.map((step) => step.content),
    title,
  );
  return steps.map((step, index) => ({
    ...step,
    section: cleanStepSection(sections[index] ?? "", title),
  }));
}

/**
 * Takes the headings out of a list of step lines and puts them on the steps below.
 * A heading with no step right after it is kept as a step, so no text is lost.
 * Null when there are no headings.
 */
function groupStepLines(lines: StepLine[], title: string): DraftStep[] | null {
  const steps: DraftStep[] = [];
  let section = "";
  let hasHeadings = false;
  lines.forEach((line, index) => {
    const next = lines[index + 1];
    if (line.isHeading && next && !next.isHeading) {
      section = cleanStepSection(line.text, title);
      hasHeadings = true;
    } else if (!(line.isHeading && GENERIC_LIST_HEADING.test(cleanHeading(line.text)))) {
      steps.push({ content: line.text, section });
    }
  });
  return hasHeadings ? steps : null;
}

/** Like isInlineHeading, but a line ending as a sentence, "BAKE UNTIL GOLDEN.", is a step. */
function isStepHeading(line: string) {
  return isInlineHeading(line) && !/[.!]$/.test(sanitize(line));
}

/** Tidies a step subheading, or gives "" when it's only "Method", "Step 1" or the recipe's title. */
function cleanStepSection(value: string, title: string) {
  const name = cleanHeading(value);
  if (GENERIC_LIST_HEADING.test(name) || toMatchKey(name) === toMatchKey(title)) return "";
  // "FOR THE SAUCE" → "For The Sauce"
  return name === name.toUpperCase() ? capitalizeWords(name.toLowerCase()) : name;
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

/** The servings in the recipe data, or "" when it doesn't give a number. */
function extractServings(value: unknown): string {
  if (typeof value === "number") return normalizeServings(String(value));
  if (typeof value === "string") return /\d/.test(value) ? normalizeServings(value) : "";

  if (Array.isArray(value)) {
    for (const item of value) {
      const servings = extractServings(item);
      if (servings) return servings;
    }
  }

  return "";
}

/**
 * The number of servings in a yield. Prefers the number next to "servings",
 * so "1 double-crust pie, 8 serving(s)" gives 8, not 1.
 */
function normalizeServings(value: string) {
  const match =
    value.match(/(\d+)\s*(?:servings?|people|portions|persons)\b/i) ??
    value.match(/\bserves:?\s*(\d+)/i) ??
    value.match(/(\d+)/);
  if (!match) return "4";

  const parsed = Number.parseInt(match[1], 10);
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

// An ISO 8601 duration. Besides "PT1H10M" this accepts the long form some sites
// use, with years, months and fractional seconds: "P0Y0M0DT1H25M0.000S" (Food Network).
const ISO_DURATION_PATTERN = new RegExp(
  String.raw`^P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)W)?(?:(\d+)D)?` +
    String.raw`(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:\d+(?:\.\d+)?S)?)?$`,
  "i",
);

/** "PT1H10M" → 70. Returns null for anything that isn't an ISO 8601 duration. */
function isoDurationToMinutes(value: string): number | null {
  const match = value.trim().match(ISO_DURATION_PATTERN);
  if (!match) return null;

  // Years and months are always 0 in recipes, and have no fixed length anyway.
  const [, , , weeks = "0", days = "0", hours = "0", minutes = "0"] = match;
  const total =
    Number(weeks) * 7 * 1440 + Number(days) * 1440 + Number(hours) * 60 + Number(minutes);
  return Math.round(total);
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
  frasl: "⁄",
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
