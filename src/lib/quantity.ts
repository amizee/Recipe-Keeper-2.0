const FRACTIONS: [value: number, text: string][] = [
  [1 / 8, "1/8"],
  [1 / 6, "1/6"],
  [1 / 4, "1/4"],
  [1 / 3, "1/3"],
  [3 / 8, "3/8"],
  [1 / 2, "1/2"],
  [5 / 8, "5/8"],
  [2 / 3, "2/3"],
  [3 / 4, "3/4"],
  [5 / 6, "5/6"],
  [7 / 8, "7/8"],
];

/** Close enough that a fraction rounded to two decimals, such as 0.33 or 0.13, is recognised. */
const TOLERANCE = 0.0051;

// Metric amounts are read off a scale or jug, so "62.5 g" is clearer than "62 1/2 g".
const METRIC_UNIT =
  /^(?:mg|g|gr|kg|ml|cl|dl|l|mm|cm|(?:milli|kilo)?grams?|(?:milli|centi|deci)?lit(?:re|er)s?|kgs|mls)\.?$/i;

/**
 * Reads a typed quantity: "2", "1.5", "1/3", "1 1/2", "½" or "1½".
 * NaN when it's anything else, so a misread amount is never saved.
 */
export function parseQuantity(text: string): number {
  const plain = text
    // A space first, so "1½" becomes "1 1/2" and not "11/2".
    .replace(/[\u00bc-\u00be\u2150-\u215e]/g, " $&")
    .normalize("NFKD")
    .replace(/\u2044/g, "/")
    .trim();

  if (/^(?:\d+\.?\d*|\.\d+)$/.test(plain)) return Number(plain);

  const match = plain.match(/^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/);
  if (!match || Number(match[3]) === 0) return Number.NaN;
  const value = Number(match[1] ?? 0) + Number(match[2]) / Number(match[3]);
  return Number(value.toFixed(4));
}

/** The whole number and common fraction this amount stands for, or null if it isn't one. */
function toFraction(value: number, unit: string) {
  if (METRIC_UNIT.test(unit.trim())) return null;
  const whole = Math.floor(value);
  const match = FRACTIONS.map(([fraction, text]) => ({
    fraction,
    text,
    distance: Math.abs(value - whole - fraction),
  })).sort((a, b) => a.distance - b.distance)[0];
  if (match.distance > TOLERANCE) return null;
  return { value: whole + match.fraction, text: whole ? `${whole} ${match.text}` : match.text };
}

/** An ingredient's amount to show, scaled: 0.33 cup → "1/3", 1.5 tsp → "1 1/2", 62.5 g → "62.5". */
export function formatQuantity(qty: number, unit: string, scale = 1): string {
  // Scale the exact fraction, so three times 0.33 is 1 rather than 0.99.
  const scaled = (toFraction(qty, unit)?.value ?? qty) * scale;
  const rounded = Number(scaled.toFixed(2));
  if (Number.isInteger(rounded)) return String(rounded);
  return toFraction(scaled, unit)?.text ?? String(rounded);
}

/** An amount for the quantity box: a common fraction as "1/3", anything else unchanged. */
export function toEditableQuantity(qty: string | number, unit: string): string {
  const text = String(qty).trim();
  const value = parseQuantity(text);
  return (Number.isFinite(value) && toFraction(value, unit)?.text) || text;
}
