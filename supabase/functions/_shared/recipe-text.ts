/**
 * Rules for reading recipe text, shared by the import-recipe-url Edge Function and
 * the web app. Plain TypeScript only: it has to run in both Deno and the browser.
 */

export type DraftIngredient = {
  name: string;
  qty: string;
  unit: string;
  /** The subheading it's listed under, or "" for none. */
  section: string;
};

export type DraftStep = {
  content: string;
  /** The subheading it's listed under, or "" for none. */
  section: string;
};

/** "Total Time: 1 hr, 15 min" → "1h 15m", or prep + cook time when there's no total. */
export function findPageTime(text: string) {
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
export function findPageServings(text: string) {
  const match =
    text.match(/^(?:serves|servings)\s*:?\s*(\d+)\b(?!\s*(?:g|oz|ml|cups?)\b)/im) ??
    text.match(/^(\d+)(?:\s*(?:-|–|to)\s*\d+)?\s+(?:servings?|people|portions)$/im) ??
    text.match(/^(?:yields?|makes)\s*:?\s*([^\n]*\d[^\n]*)/im);
  return match ? normalizeServings(match[1]) : "";
}

export const INGREDIENTS_HEADING = /^ingredients(?: list)?$/i;
export const METHOD_HEADING =
  /^(?:(?:(?:cooking|preparation|recipe) )?(?:instructions|directions|method|steps)|preparation)$/i;
export const NOTES_HEADING = /^(?:(?:recipe|chef'?s|cook'?s) )?notes?$/i;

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

export const QTY = String.raw`\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?`;
export const UNIT = String.raw`(?:${UNITS})\.?(?![a-z])`;

// "2 1/2 cups flour", "250g macaroni", "2-3 cloves garlic", "1 (12-ounce) can milk".
// Groups: 1 quantity, 2 a size in brackets before the unit, 3 unit, 4 the rest.
export const INGREDIENT_PATTERN = new RegExp(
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

/** Headings that name the whole list, or just number a step, rather than a part of the recipe. */
export const GENERIC_LIST_HEADING =
  /^(?:ingredients|(?:(?:cooking|preparation|recipe) )?(?:instructions|directions|method|steps)|preparation|step\s*\d+)$/i;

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
export function toMatchKey(value: string) {
  let key = sanitize(value).normalize("NFKD").toLowerCase();
  for (const [pattern, unit] of UNIT_SPELLINGS) key = key.replace(pattern, unit);
  return key.replace(/[^\p{L}\p{N}]/gu, "");
}

/** "Graham Cracker Crust¹:" → "Graham Cracker Crust" */
export function cleanHeading(value: string) {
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
export function splitInlineHeadings(values: string[]): {
  items: string[];
  sections: string[] | null;
} {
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
export function parseIngredientStrings(items: string[], sections: string[]): DraftIngredient[] {
  return items
    .map((raw, index) => ({
      text: normalizeNumberCommas(normalizeFractionChars(sanitize(raw))),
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
export function normalizeFractionChars(value: string) {
  return value
    .replace(/⁄/g, "/")
    .replace(/(\d?)\s*([½⅓⅔¼¾⅕⅛⅜⅝⅞])/g, (_, whole: string, frac: string) =>
      whole ? `${whole} ${UNICODE_FRACTIONS[frac]}` : UNICODE_FRACTIONS[frac],
    );
}

/**
 * Commas in the amounts of an ingredient: "1,000 g" → "1000 g", "1,5 kg" → "1.5 kg".
 * Three digits after the comma are thousands, unless it starts with 0: "0,125 l".
 */
function normalizeNumberCommas(value: string) {
  return value
    .replace(/(?<![\d.,])[1-9]\d{0,2}(?:,\d{3})+(?![\d,])/g, (number) => number.replace(/,/g, ""))
    .replace(/(?<![\d.,])(\d+),(\d{1,3})(?![\d,])/g, "$1.$2");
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

/** Like isInlineHeading, but a line ending as a sentence, "BAKE UNTIL GOLDEN.", is a step. */
export function isStepHeading(line: string) {
  return isInlineHeading(line) && !/[.!]$/.test(sanitize(line));
}

/** Tidies a step subheading, or gives "" when it's only "Method", "Step 1" or the recipe's title. */
export function cleanStepSection(value: string, title: string) {
  const name = cleanHeading(value);
  if (GENERIC_LIST_HEADING.test(name) || toMatchKey(name) === toMatchKey(title)) return "";
  // "FOR THE SAUCE" → "For The Sauce"
  return name === name.toUpperCase() ? capitalizeWords(name.toLowerCase()) : name;
}

/**
 * The number of servings in a yield. Prefers the number next to "servings",
 * so "1 double-crust pie, 8 serving(s)" gives 8, not 1.
 */
export function normalizeServings(value: string) {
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

export function formatMinutes(total: number) {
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
export function sanitize(value: string) {
  return decodeEntities(value.replace(/<\/?[a-z][^>]*>/gi, " "))
    .replace(/\s+/g, " ")
    .trim();
}

/** Like sanitize, but keeps line breaks; a run of empty lines becomes one. */
export function sanitizeMultiline(value: string) {
  return value
    .replace(/<br\s*\/?\s*>/gi, "\n")
    .split("\n")
    .map(sanitize)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
