/** A length of time mentioned in a step, such as "simmer for 20 minutes". */
export type StepDuration = { label: string; seconds: number };

const FRACTIONS: Record<string, number> = {
  "½": 1 / 2,
  "¼": 1 / 4,
  "¾": 3 / 4,
  "⅓": 1 / 3,
  "⅔": 2 / 3,
};

const NUMBER_WORDS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  twelve: 12,
  fifteen: 15,
  twenty: 20,
  thirty: 30,
  forty: 40,
  "forty-five": 45,
  sixty: 60,
};

const WORDS = Object.keys(NUMBER_WORDS)
  .sort((a, b) => b.length - a.length)
  .join("|");
// "1 1/2", "1½", "1.5", "1/2", "½" or a number word.
const NUMBER = `(?:\\d+\\s+\\d\\/\\d|\\d\\/\\d|\\d+(?:\\.\\d+)?\\s*[½¼¾⅓⅔]|\\d+(?:\\.\\d+)?|[½¼¾⅓⅔]|(?:${WORDS})(?![a-z]))`;
const UNIT = "(?:hours?|hrs?|h|minutes?|mins?|seconds?|secs?)(?![a-z])";
const MINOR_UNIT = "(?:minutes?|mins?|m|seconds?|secs?)(?![a-z])";
const AMOUNT = `(${NUMBER})[\\s-]*(${UNIT})(?:\\s+(and a half)|\\s*(?:and\\s+)?(${NUMBER})[\\s-]*(${MINOR_UNIT}))?`;

const DURATION = new RegExp(
  // The first number of a range can leave its unit to the second: "10 to 12 minutes".
  `(?<![\\w.,/½¼¾⅓⅔])(?:half an? hour(?![a-z])|(?:(${NUMBER})\\s*(?:-|–|—|to|or)\\s*)?${AMOUNT}(?:\\s*(?:-|–|—|to|or)\\s*${AMOUNT})?)`,
  "gi",
);

const MAX_SECONDS = 24 * 60 * 60;

function toNumber(text: string): number {
  const value = text.trim().toLowerCase();
  if (value in NUMBER_WORDS) return NUMBER_WORDS[value];
  let total = 0;
  for (const part of value.match(/\d+\/\d+|\d+(?:\.\d+)?|[½¼¾⅓⅔]/g) ?? []) {
    if (part in FRACTIONS) total += FRACTIONS[part];
    else if (part.includes("/")) {
      const [top, bottom] = part.split("/").map(Number);
      total += top / bottom;
    } else total += Number(part);
  }
  return total;
}

function unitSeconds(unit: string): number {
  const first = unit[0].toLowerCase();
  return first === "h" ? 3600 : first === "m" ? 60 : 1;
}

/** Seconds in one AMOUNT match: number, unit, "and a half", second number, second unit. */
function amountSeconds([number, unit, half, minor, minorUnit]: (string | undefined)[]): number {
  if (!number || !unit) return 0;
  const size = unitSeconds(unit);
  let total = toNumber(number) * size;
  if (half) total += size / 2;
  if (minor && minorUnit) total += toNumber(minor) * unitSeconds(minorUnit);
  return Math.round(total);
}

/** "20 min", "1 hr 30 min", "45 sec". */
export function formatDuration(seconds: number): string {
  const parts = [
    [Math.floor(seconds / 3600), "hr"],
    [Math.floor((seconds % 3600) / 60), "min"],
    [seconds % 60, "sec"],
  ] as const;
  return parts
    .filter(([value]) => value > 0)
    .map(([value, unit]) => `${value} ${unit}`)
    .join(" ");
}

function formatRange(low: number, high: number): string {
  const from = formatDuration(low);
  if (high <= low) return from;
  const to = formatDuration(high);
  const [value, unit, ...rest] = from.split(" ");
  // "10–12 min" when both sides are a single number of the same unit.
  if (rest.length === 0 && new RegExp(`^\\d+ ${unit}$`).test(to)) return `${value}–${to}`;
  return `${from} – ${to}`;
}

/**
 * The times written in a step, in order and without repeats. A range counts
 * down its shorter time, so the food gets checked early rather than late.
 */
export function findDurations(text: string): StepDuration[] {
  const found: StepDuration[] = [];
  for (const match of text.matchAll(DURATION)) {
    // "Stir every 5 minutes" is a rhythm, not something to time once.
    if (/\bevery\s+$/i.test(text.slice(0, match.index))) continue;

    let low: number;
    let high: number;
    if (/^half/i.test(match[0])) {
      low = high = 1800;
    } else {
      const amount = amountSeconds(match.slice(2, 7));
      const end = amountSeconds(match.slice(7, 12));
      low = match[1] ? Math.round(toNumber(match[1]) * unitSeconds(match[3])) : amount;
      high = Math.max(amount, end);
    }
    if (low <= 0 || low > MAX_SECONDS || found.some(({ seconds }) => seconds === low)) continue;
    found.push({ label: formatRange(low, high), seconds: low });
  }
  return found;
}
