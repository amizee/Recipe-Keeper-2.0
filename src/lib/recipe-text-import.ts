import {
  cleanHeading,
  cleanStepSection,
  findPageServings,
  findPageTime,
  INGREDIENT_PATTERN,
  INGREDIENTS_HEADING,
  isStepHeading,
  METHOD_HEADING,
  normalizeFractionChars,
  NOTES_HEADING,
  parseIngredientStrings,
  sanitize,
  type DraftIngredient,
  type DraftStep,
} from "@shared/recipe-text";

/** One line of the text, tidied. */
type Line = {
  text: string;
  /** Whether an empty line came before it. */
  afterBlank: boolean;
  /** Whether it began with a bullet or checkbox, now removed. */
  hasBullet: boolean;
};

type Part = "header" | "ingredients" | "steps" | "notes" | "skipped";

export type ParsedRecipeText = {
  title: string;
  subtitle: string;
  source: string;
  time: string;
  baseServings: string;
  note: string;
  ingredients: DraftIngredient[];
  steps: DraftStep[];
  warnings: string[];
};

// Wordings that documents and messages use, besides the ones websites do.
const MORE_INGREDIENTS_HEADINGS = /^(?:(?:what )?you(?:'ll| will)? need|shopping list)$/i;
const MORE_METHOD_HEADINGS =
  /^(?:procedure|process|what to do|(?:method|directions) of preparation|how to (?:make|prepare|cook)(?: (?:it|this|the)\b.{0,40})?)$/i;
const MORE_NOTES_HEADINGS =
  /^(?:(?:recipe |chef'?s |cook'?s )?(?:tips?|notes?)(?: (?:&|and) (?:tips?|notes?))?|variations?|storage)$/i;
/** Parts that hold neither ingredients nor steps. */
const SKIPPED_HEADINGS =
  /^(?:nutrition(?:al)?(?: (?:facts|info|information))?|equipment|comments|reviews|related recipes|you may also like)\b.{0,20}$/i;

const BULLET = /^(?:[•●○◦▪▫■□▢‣∙·☐☑☒✓✔*¢©«»]+|[-–—](?!\s*\d+\s*°))\s*/;
/** Text recognition often reads a round bullet as "e" or "o". */
const MISREAD_BULLET = /^[eo]\s+(?=[\d\p{Lu}])/u;

const DURATION = String.raw`\d[\d\s/.–-]*(?:h(?:ou)?rs?|h|min(?:ute)?s?|m)\b\.?(?:[\s,]*(?:and\s+)?\d+\s*(?:min(?:ute)?s?|m)\b\.?)?`;
const TIME_LABEL = String.raw`(?:prep(?:aration)?|cook(?:ing)?|baking|total|resting|chill(?:ing)?|active|additional|ready in)`;
/** A line that only gives a time or the servings. */
const META_LINE = new RegExp(
  [
    String.raw`^${TIME_LABEL}(?: time)?\s*:\s*(?:${DURATION})?$`,
    String.raw`^${TIME_LABEL} time(?:\s*(?:${DURATION}))?$`,
    String.raw`^(?:serves|servings|yields?|makes)\b\s*:?(?:\s*\D{0,12}\d.{0,30})?$`,
    String.raw`^\d+(?:\s*(?:-|–|to)\s*\d+)?\s+(?:servings?|people|portions)$`,
    String.raw`^(?:difficulty|course|cuisine|calories|category|keywords?)\s*:.*$`,
  ].join("|"),
  "i",
);
/** Also "Cook 20 mins" and "20 mins", which among the steps are part of one. */
const HEADER_META_LINE = new RegExp(
  String.raw`^${TIME_LABEL}(?: time)?\s*:?\s*${DURATION}$|^(?:time\s*:?\s*)?${DURATION}$|^\d+$`,
  "i",
);
/** Where one line gives several: "Prep: 10 min | Cook: 20 min  Serves 4". */
const META_BREAK = new RegExp(
  String.raw`\s*[|•·]\s*|[\s,;]+(?=${TIME_LABEL}(?: time)?\s*:|(?:serves|servings|yields?|makes)\s*:?\s*\d)`,
  "gi",
);
const PAGE_BUTTON =
  /^(?:print(?: recipe)?|save(?: recipe)?|share|pin(?: recipe)?|jump to (?:the )?recipe|rate(?: this recipe)?|https?:\/\/\S+)$/i;
const AUTHOR_LINE = /^(?:(?:recipe )?by|author|source)\s*:?\s+(.{2,40})$/i;

const NUMBERED_STEP = /^(?:step\s*)?(\d{1,2})\s*(?:[.):–-]|$)\s*(?=[^\d\s]|$)/i;
/** The number of an ingredient in a numbered list: "2. 200g flour". */
const LIST_NUMBER = /^\d{1,2}[.)]\s+(?=\S)/;
const STEP_WORD = /^step\s*(\d{1,2})\b\s*[.):–-]?\s*/i;
/** "1 Preheat the oven": only believed when the numbers count up. */
const BARE_NUMBERED_STEP = /^(\d{1,2})\s+(?=\p{Lu})/u;

/** How full a line must be, next to the longest, to have been cut by the page's edge. */
const FULL_LINE_SHARE = 0.7;

/**
 * Reads a recipe from plain text, such as a pasted message or the text of a PDF.
 * `wrapped` says that lines were cut to fit a page, so a sentence may run over
 * several; when it's left out, that's judged from the text.
 */
export function parseRecipeText(
  text: string,
  { wrapped }: { wrapped?: boolean } = {},
): ParsedRecipeText {
  const lines = toLines(text);
  const isWrapped = wrapped ?? looksWrapped(lines);
  const warnings: string[] = [];

  const parts = splitIntoParts(lines);
  if (guessMissingParts(parts)) {
    warnings.push(
      "There were no clear headings, so where the ingredients and steps begin was guessed.",
    );
  }

  const metaText = [
    ...parts.header,
    ...parts.ingredients,
    ...parts.notes,
    ...parts.steps.filter((line) => isStepMeta(line.text)),
  ]
    .flatMap((line) => line.text.split(META_BREAK))
    .join("\n");

  const header = readHeader(parts.header);
  const ingredients = readIngredients(parts.ingredients, header.title, isWrapped);
  const steps = readSteps(parts.steps, header.title, isWrapped);
  const baseServings = findPageServings(metaText);

  if (!header.title) warnings.push("Title could not be detected.");
  if (ingredients.length === 0) warnings.push("No ingredients were detected.");
  if (steps.length === 0) warnings.push("No preparation steps were detected.");
  if (!baseServings) warnings.push("Servings could not be detected, so 4 was used.");

  return {
    ...header,
    time: findPageTime(metaText),
    baseServings,
    note: joinParagraphs(parts.notes, isWrapped).join("\n"),
    ingredients,
    steps,
    warnings,
  };
}

function toLines(text: string): Line[] {
  const lines: Line[] = [];
  let afterBlank = false;
  for (const raw of text.split(/\r\n?|\n|\f/)) {
    const tidy = normalizeFractionChars(sanitize(raw));
    const content = tidy.replace(BULLET, "").replace(MISREAD_BULLET, "").trim();
    if (!content) {
      // A bullet on a line of its own belongs to the next line.
      afterBlank = true;
      continue;
    }
    lines.push({ text: content, afterBlank, hasBullet: content !== tidy });
    afterBlank = false;
  }
  return lines;
}

/** Whether sentences often run on to the next line. */
function looksWrapped(lines: Line[]) {
  const runOns = lines.filter(
    (line, index) =>
      index > 0 &&
      !line.afterBlank &&
      !line.hasBullet &&
      /^\p{Ll}/u.test(line.text) &&
      lines[index - 1].text.length > 40 &&
      !/[.!?:]$/.test(lines[index - 1].text),
  );
  return runOns.length >= 2;
}

/** The part of the recipe a heading begins, with any text on the same line after it. */
function readPartHeading(text: string): { part: Part; rest: string } | null {
  const plain = text.replace(/[‘’]/g, "'");
  const whole = headingPart(cleanHeading(plain));
  if (whole) return { part: whole, rest: "" };

  // "Ingredients (serves 4)" or "Ingredients for 4 people"
  const detail = plain.match(/^ingredients\s*(?:\((.+)\)|for\s+(\d+.*))\s*:?$/i);
  if (detail) return { part: "ingredients", rest: "" };

  // "Method: Heat the oil...", but not "Preparation: 15 min".
  const inline = plain.match(/^([^:]{4,30}):\s+(.+)$/);
  const part = inline && headingPart(cleanHeading(inline[1]));
  if (inline && part && !isMeta(plain)) return { part, rest: inline[2] };
  return null;
}

function headingPart(heading: string): Part | null {
  if (INGREDIENTS_HEADING.test(heading) || MORE_INGREDIENTS_HEADINGS.test(heading)) {
    return "ingredients";
  }
  if (METHOD_HEADING.test(heading) || MORE_METHOD_HEADINGS.test(heading)) return "steps";
  if (NOTES_HEADING.test(heading) || MORE_NOTES_HEADINGS.test(heading)) return "notes";
  if (SKIPPED_HEADINGS.test(heading)) return "skipped";
  return null;
}

function splitIntoParts(lines: Line[]): Record<Part, Line[]> {
  const parts: Record<Part, Line[]> = {
    header: [],
    ingredients: [],
    steps: [],
    notes: [],
    skipped: [],
  };
  let current: Part = "header";
  for (const line of lines) {
    const heading = readPartHeading(line.text);
    if (!heading) {
      parts[current].push(line);
      continue;
    }
    current = heading.part;
    const servings = line.text.match(/^ingredients\W+(?:for|serves|makes)\s+(\d+)/i);
    if (servings) parts.header.push({ ...line, text: `Serves ${servings[1]}` });
    if (heading.rest) {
      const items = current === "ingredients" ? splitInlineList(heading.rest) : [heading.rest];
      parts[current].push(
        ...items.map((text) => ({ text, afterBlank: false, hasBullet: items.length > 1 })),
      );
    }
  }
  return parts;
}

/** "2 eggs, beaten, 1 cup milk" → "2 eggs, beaten" and "1 cup milk" */
function splitInlineList(text: string) {
  const byAmount = text.split(/\s*(?:;|,(?=\s+\d)|(?<!\d),(?=\d))\s*/);
  const items = byAmount.length > 1 ? byAmount : text.split(/\s*,\s*(?![^(]*\))/);
  return items.map((item) => item.trim().replace(/\.$/, "")).filter(Boolean);
}

/**
 * Finds the ingredients or steps by what they look like when a heading for them
 * is missing. Returns whether anything had to be guessed.
 */
function guessMissingParts(parts: Record<Part, Line[]>) {
  let guessed = false;

  if (parts.ingredients.length === 0) {
    const run = findIngredientRun(parts.header);
    if (run) {
      const after = parts.header.slice(run.end);
      parts.ingredients = parts.header.slice(run.start, run.end);
      parts.header = parts.header.slice(0, run.start);
      if (parts.steps.length === 0) parts.steps = after;
      else parts.notes.unshift(...after);
      guessed = true;
    }
  }

  if (parts.steps.length === 0) {
    const start = parts.ingredients.findIndex(
      (line, index) => index > 0 && looksLikeStep(line.text),
    );
    if (start !== -1) {
      parts.steps = parts.ingredients.slice(start);
      parts.ingredients = parts.ingredients.slice(0, start);
      guessed = true;
    }
  }
  return guessed;
}

/** Starts with an amount, such as "2 eggs" or "250g flour", and isn't a numbered step. */
function startsWithAmount(text: string) {
  return (
    text.length <= 120 &&
    Boolean(text.match(INGREDIENT_PATTERN)?.[4]) &&
    !NUMBERED_STEP.test(text) &&
    !isHeaderMeta(text) &&
    !looksLikeStep(text)
  );
}

function looksLikeStep(text: string) {
  return (
    NUMBERED_STEP.test(text) || STEP_WORD.test(text) || (text.length > 40 && /[.!]$/.test(text))
  );
}

/** The longest stretch of ingredients, allowing for ones without an amount in between. */
function findIngredientRun(lines: Line[]): { start: number; end: number } | null {
  let best: { start: number; end: number; count: number } | null = null;
  for (let start = 0; start < lines.length; start++) {
    if (!startsWithAmount(lines[start].text)) continue;
    let count = 0;
    let end = start;
    let others = 0;
    for (let i = start; i < lines.length && others <= 2; i++) {
      if (startsWithAmount(lines[i].text)) {
        count++;
        others = 0;
        end = i + 1;
      } else if (looksLikeStep(lines[i].text) || lines[i].text.length > 60) {
        break;
      } else {
        others++;
      }
    }
    if (!best || count > best.count) best = { start, end, count };
    start = end - 1;
  }
  if (!best || best.count < 2) return null;

  // The last few may have no amount: "Salt and pepper".
  let { start, end } = best;
  while (
    end < lines.length &&
    !lines[end].afterBlank &&
    lines[end].text.length <= 50 &&
    !looksLikeStep(lines[end].text) &&
    !/[.!]$/.test(lines[end].text)
  ) {
    end++;
  }
  // The heading of the first group: "For the dough:".
  if (start > 1 && isSubheading(lines[start - 1].text)) start--;
  return { start, end };
}

function isMeta(text: string) {
  return text.split(META_BREAK).every((piece) => !piece || META_LINE.test(piece));
}

/** Among the steps, a line in lower case is the rest of a sentence: "makes 12 cookies." */
function isStepMeta(text: string) {
  return isMeta(text) && !/^\p{Ll}/u.test(text);
}

function isHeaderMeta(text: string) {
  return text
    .split(META_BREAK)
    .every((piece) => !piece || META_LINE.test(piece) || HEADER_META_LINE.test(piece));
}

function isSubheading(text: string) {
  return (
    isStepHeading(text) ||
    /^(?:For (?:the|a)|FOR THE) [^.,\d]{2,40}:?$/.test(text) ||
    /^To (?:serve|garnish|finish|decorate|assemble):?$/.test(text)
  );
}

function readHeader(lines: Line[]) {
  let title = "";
  let source = "";
  const description: string[] = [];
  for (const { text } of lines) {
    if (isHeaderMeta(text) || PAGE_BUTTON.test(text)) continue;
    const author = title && text.match(AUTHOR_LINE);
    if (author) source ||= author[1];
    else if (!title && text.length <= 120) title = cleanHeading(text);
    else description.push(text);
  }
  return { title, source, subtitle: description.join(" ") };
}

function readIngredients(lines: Line[], title: string, wrapped: boolean): DraftIngredient[] {
  const items: { text: string; section: string }[] = [];
  const content = lines
    .filter((line) => !isHeaderMeta(line.text))
    .map((line) => {
      const text = line.text.replace(LIST_NUMBER, "");
      return text === line.text ? line : { ...line, text, hasBullet: true };
    });
  const isFull = fullLineTest(content, wrapped);
  const mostHaveBullets = content.filter((line) => line.hasBullet).length > content.length / 2;
  const mostFollowBlank = content.filter((line) => line.afterBlank).length > content.length / 2;
  let section = "";
  let joinable = false;

  content.forEach((line, index) => {
    const next = content[index + 1];
    // A group name without a colon: on its own after a gap, right above an amount.
    const isGroupName =
      line.afterBlank &&
      !mostFollowBlank &&
      !line.hasBullet &&
      line.text.length <= 40 &&
      !/[\d,.]/.test(line.text) &&
      Boolean(next && !next.afterBlank && startsWithAmount(next.text));
    if (isSubheading(line.text) || isGroupName) {
      section = cleanStepSection(line.text, title);
      joinable = false;
      return;
    }

    const continues =
      wrapped &&
      joinable &&
      !line.hasBullet &&
      !line.afterBlank &&
      (mostHaveBullets || (/^[\p{Ll}(]/u.test(line.text) && isFull(content[index - 1])));
    if (continues) items[items.length - 1].text += ` ${line.text}`;
    else items.push({ text: line.text, section });
    joinable = true;
  });

  return parseIngredientStrings(
    items.map((item) => item.text),
    items.map((item) => item.section),
  );
}

function readSteps(lines: Line[], title: string, wrapped: boolean): DraftStep[] {
  const content = lines.filter((line) => !isStepMeta(line.text));
  const numbers = readStepNumbers(content);
  const isNumbered = numbers.some((number) => number !== null);
  const hasBullets = content.filter((line) => line.hasBullet).length >= 2;
  const hasGaps = content.some((line, index) => index > 0 && line.afterBlank);
  const isFull = fullLineTest(content, wrapped);

  const steps: DraftStep[] = [];
  let section = "";
  /** Whether the next line may carry on the last step. */
  let open = false;

  content.forEach((line, index) => {
    const number = numbers[index];
    const previous = content[index - 1];
    if (number === null && isSubheading(line.text) && index < content.length - 1) {
      section = cleanStepSection(line.text, title);
      open = false;
      return;
    }

    const text = number === null ? line.text : line.text.slice(number.length).trim();
    let continues = false;
    if (open && number === null) {
      if (isNumbered) continues = true;
      else if (!wrapped) continues = false;
      else if (hasBullets) continues = !line.hasBullet;
      else if (hasGaps) continues = !line.afterBlank;
      else continues = isFull(previous) || !/[.!?]$/.test(previous.text);
    }

    if (continues) {
      const last = steps[steps.length - 1];
      last.content = `${last.content} ${text}`.trim();
    } else {
      steps.push({ content: text, section });
    }
    open = true;
  });
  return steps.filter((step) => step.content);
}

/** The step number at the start of each line, as written, or null where there's none. */
function readStepNumbers(lines: Line[]): (string | null)[] {
  let last = 0;
  return lines.map(({ text }) => {
    const match =
      text.match(STEP_WORD) ?? text.match(NUMBERED_STEP) ?? text.match(BARE_NUMBERED_STEP);
    const number = Number(match?.[1]);
    // Counting up, or starting again under a new subheading. Other numbers are
    // part of a sentence, such as "10 minutes" at the start of a line.
    if (!match || (number !== last + 1 && number !== 1)) return null;
    last = number;
    return match[0];
  });
}

/** Whether a line was probably cut by the edge of the page. */
function fullLineTest(lines: Line[], wrapped: boolean) {
  const longest = Math.max(0, ...lines.map((line) => line.text.length));
  return (line: Line | undefined) =>
    Boolean(wrapped && line && longest > 25 && line.text.length >= longest * FULL_LINE_SHARE);
}

/** Lines as paragraphs, with the ones cut by the page's edge joined again. */
function joinParagraphs(lines: Line[], wrapped: boolean): string[] {
  const isFull = fullLineTest(lines, wrapped);
  const paragraphs: string[] = [];
  lines.forEach((line, index) => {
    if (index > 0 && !line.afterBlank && !line.hasBullet && isFull(lines[index - 1])) {
      paragraphs[paragraphs.length - 1] += ` ${line.text}`;
    } else {
      paragraphs.push(line.hasBullet ? `- ${line.text}` : line.text);
    }
  });
  return paragraphs;
}
