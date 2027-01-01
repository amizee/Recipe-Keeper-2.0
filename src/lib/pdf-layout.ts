/** A piece of text on a page. `x` and `y` are its left edge and baseline, with y going down. */
export type TextItem = { text: string; x: number; y: number; width: number; height: number };

type PageLine = { items: TextItem[]; y: number; height: number };

/** A space between pieces of text this many times their height or more may separate columns. */
const COLUMN_GAP = 1.2;
/** Each column must have at least this many lines. */
const MIN_COLUMN_LINES = 3;
/** Columns of amounts ("200 g") or step numbers belong with the text beside them. */
const SHORT_TEXT = 10;

/**
 * The lines of a page in reading order, with an empty line at each larger gap.
 * Columns are read one after the other rather than across.
 */
export function readPageLines(items: TextItem[]): string[] {
  const lines = groupIntoLines(items.filter((item) => item.text.trim()));
  if (lines.length === 0) return [];

  const split = findColumns(lines);
  if (!split) return toText(lines);

  const middle = lines.slice(split.start, split.end).flatMap((line) => line.items);
  const parts = [
    lines.slice(0, split.start).flatMap((line) => line.items),
    middle.filter((item) => item.x < split.x),
    middle.filter((item) => item.x >= split.x),
    lines.slice(split.end).flatMap((line) => line.items),
  ];
  return parts
    .map(readPageLines)
    .filter((part) => part.length > 0)
    .flatMap((part, index) => (index > 0 ? ["", ...part] : part));
}

function groupIntoLines(items: TextItem[]): PageLine[] {
  const lines: PageLine[] = [];
  for (const item of [...items].sort((a, b) => a.y - b.y)) {
    const line = lines[lines.length - 1];
    if (line && item.y - line.y <= Math.max(line.height, item.height) * 0.45) {
      line.items.push(item);
      line.height = Math.max(line.height, item.height);
    } else {
      lines.push({ items: [item], y: item.y, height: item.height });
    }
  }
  for (const line of lines) line.items.sort((a, b) => a.x - b.x);
  return lines;
}

type Gap = { from: number; to: number };

/** The parts of the page's width that a line leaves empty. */
function emptySpaces(line: PageLine): Gap[] {
  const gaps: Gap[] = [];
  let from = -Infinity;
  for (const item of line.items) {
    if (item.x > from) gaps.push({ from, to: item.x });
    from = Math.max(from, item.x + item.width);
  }
  gaps.push({ from, to: Infinity });
  return gaps;
}

/**
 * The stretch of lines with an empty strip running down it and text on both
 * sides, and where that strip is. Null when the page has one column.
 */
function findColumns(lines: PageLine[]): { start: number; end: number; x: number } | null {
  const spaces = lines.map(emptySpaces);
  let best: { start: number; end: number; x: number; score: number } | null = null;

  for (let start = 0; start < lines.length; start++) {
    let strips: Gap[] = [{ from: -Infinity, to: Infinity }];
    for (let end = start; end < lines.length; end++) {
      const minWidth = lines[end].height * COLUMN_GAP;
      strips = strips.flatMap((strip) =>
        spaces[end]
          .map((gap) => ({ from: Math.max(strip.from, gap.from), to: Math.min(strip.to, gap.to) }))
          .filter((gap) => gap.to - gap.from >= minWidth),
      );
      if (strips.length === 0) break;

      for (const { from, to } of strips) {
        if (!Number.isFinite(from) || !Number.isFinite(to)) continue;
        const covered = lines.slice(start, end + 1);
        const x = to;
        const left = sideTexts(covered, (item) => item.x < x);
        const right = sideTexts(covered, (item) => item.x >= x);
        const score = Math.min(left.length, right.length);
        if (score < MIN_COLUMN_LINES || (best && score <= best.score)) {
          // The same columns, reaching further down.
          const isLonger = best && score === best.score && start === best.start;
          if (!best || !isLonger || end + 1 <= best.end || x !== best.x) continue;
        }
        if (isShort(left) || isShort(right)) continue;
        best = { start, end: end + 1, x, score };
      }
    }
  }
  return best;
}

/** The text each line has on one side, for the lines that have any. */
function sideTexts(lines: PageLine[], isOnSide: (item: TextItem) => boolean) {
  return lines
    .map((line) => joinItems(line.items.filter(isOnSide)))
    .filter((text) => text.length > 0);
}

function isShort(texts: string[]) {
  const lengths = texts.map((text) => text.length).sort((a, b) => a - b);
  return lengths[Math.floor(lengths.length / 2)] <= SHORT_TEXT;
}

function joinItems(items: TextItem[]) {
  let text = "";
  let end = 0;
  for (const item of items) {
    // Words can be split into several pieces, so only a visible gap is a space.
    if (text && item.x - end > item.height * 0.15) text += " ";
    text += item.text;
    end = item.x + item.width;
  }
  return text.replace(/\s+/g, " ").trim();
}

function toText(lines: PageLine[]): string[] {
  const gaps = lines.slice(1).map((line, index) => line.y - lines[index].y);
  const usual = [...gaps].sort((a, b) => a - b)[Math.floor((gaps.length - 1) / 2)] ?? 0;
  return lines.flatMap((line, index) => {
    const gap = index > 0 ? gaps[index - 1] : 0;
    const isParagraph = gap > usual * 1.3 && gap > line.height * 1.4;
    return isParagraph ? ["", joinItems(line.items)] : [joinItems(line.items)];
  });
}

/**
 * Repairs the ways "½", "⅓" and "¼" are commonly misread in a scan, at the start
 * of an ingredient: "1 Y2 cups" → "1 1/2 cups". Anything less clear is left alone.
 */
export function fixScannedFractions(line: string): string {
  return line
    .replace(
      /^(\D\s+)?(\d+\s*)?[YV]([234])(?=\s)/,
      (_, bullet = "", whole = "", bottom) =>
        `${bullet}${whole ? `${whole.trim()} ` : ""}1/${bottom}`,
    )
    .replace(/^(\D\s+)?(\d+)%(?=\s+(?:cups?|tbsps?|tsps?|tablespoons?|teaspoons?)\b)/i, "$1$2 1/2");
}

const PAGE_NUMBER = /^(?:page\s*)?\d{1,4}(?:\s*(?:of|\/)\s*\d{1,4})?$/i;
/** What browsers print around a page: the address and the date. */
const PRINTED_ADDRESS = /^(?:(?:https?|file):\/\/|www\.)\S+(?:\s+\d+\s*\/\s*\d+)?$/i;
const PRINTED_DATE = /^\d{1,4}[/.-]\d{1,2}[/.-]\d{2,4},?\s+\d{1,2}[:.]\d{2}\b/;
/** How many lines at the top and bottom of a page may be a header or footer. */
const EDGE_LINES = 2;

/** Joins the pages' lines, without page numbers and repeated headers and footers. */
export function joinPages(pages: string[][]): string {
  const isEdge = (page: string[], index: number) => {
    const filled = page.flatMap((line, i) => (line ? [i] : []));
    return filled.slice(0, EDGE_LINES).includes(index) || filled.slice(-EDGE_LINES).includes(index);
  };
  const toKey = (line: string) => line.toLowerCase().replace(/\d+/g, "#");

  const seen = new Map<string, number>();
  for (const page of pages) {
    const keys = new Set(page.filter((line, i) => line && isEdge(page, i)).map(toKey));
    for (const key of keys) seen.set(key, (seen.get(key) ?? 0) + 1);
  }

  return pages
    .map((page) =>
      page
        .filter((line, index) => {
          if (!line) return true;
          if (PRINTED_ADDRESS.test(line)) return false;
          if (!isEdge(page, index)) return true;
          const isRepeated =
            pages.length > 1 && (seen.get(toKey(line)) ?? 0) > Math.max(1, pages.length / 2);
          return !isRepeated && !PAGE_NUMBER.test(line) && !PRINTED_DATE.test(line);
        })
        .join("\n")
        .trim(),
    )
    .filter(Boolean)
    .join("\n");
}
