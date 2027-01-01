import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import type { createWorker as CreateWorker, OEM, Page as RecognizedPage, PSM } from "tesseract.js";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import { fixScannedFractions, joinPages, readPageLines, type TextItem } from "@/lib/pdf-layout";

const MAX_FILE_BYTES = 25 * 1024 * 1024;
/** Pages longer than this on their longest side aren't read any better, only slower. */
const SCAN_SIDE = 3000;
/** A page with fewer letters than this holds a picture, perhaps with a page number. */
const MIN_PAGE_TEXT = 30;

/**
 * How to read a PDF: from its selectable text, or by recognising the letters in
 * a picture of each page.
 */
export type PdfMethod = "text" | "scan";

/** The most pages to read at once. Recognising text takes seconds a page. */
export const MAX_PAGES: Record<PdfMethod, number> = { text: 50, scan: 10 };

export type PdfInfo = {
  pageCount: number;
  /** Numbers of the pages with selectable text, from 1. */
  textPages: number[];
};

/** Opens the PDF for `read`, then closes it. The file is only read on this device. */
async function withPdf<Result>(
  file: File,
  read: (pdf: PDFDocumentProxy) => Promise<Result>,
): Promise<Result> {
  if (file.size > MAX_FILE_BYTES) throw new Error("That PDF is larger than 25 MB.");
  const data = new Uint8Array(await file.arrayBuffer());

  // Large, and needs a browser, so it's only loaded when a PDF is opened.
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const task = pdfjs.getDocument({
    data,
    // Decoders for the image formats scanners use.
    wasmUrl: `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjs.version}/wasm/`,
  });
  try {
    let pdf: PDFDocumentProxy;
    try {
      pdf = await task.promise;
    } catch (error) {
      console.error("Couldn't open the PDF", error);
      const name = error instanceof Error ? error.name : "";
      if (name === "PasswordException") {
        throw new Error("That PDF is protected by a password. Save a copy without one first.");
      }
      if (name === "InvalidPDFException") {
        throw new Error("That file isn't a PDF, or it's damaged.");
      }
      throw new Error("That PDF couldn't be opened.");
    }
    return await read(pdf);
  } finally {
    await task.destroy();
  }
}

async function getTextItems(page: PDFPageProxy): Promise<TextItem[]> {
  const top = page.getViewport({ scale: 1 }).height;
  const { items } = await page.getTextContent();
  return items.flatMap((item) => {
    if (!("str" in item) || !item.str.trim()) return [];
    const [, slant, , scaleY, x, y] = item.transform as number[];
    // Text running up the side of the page isn't part of the recipe.
    if (Math.abs(slant) > Math.abs(scaleY)) return [];
    const height = item.height || Math.abs(scaleY);
    return [{ text: item.str, x, y: top - y, width: item.width, height }];
  });
}

/** The number of pages, and which of them have text that can be selected. */
export function inspectPdf(file: File): Promise<PdfInfo> {
  return withPdf(file, async (pdf) => {
    const textPages: number[] = [];
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const letters = (await getTextItems(page)).map((item) => item.text.trim()).join("");
      if (letters.length >= MIN_PAGE_TEXT) textPages.push(number);
      page.cleanup();
    }
    return { pageCount: pdf.numPages, textPages };
  });
}

type ReadOptions = {
  method: PdfMethod;
  /** The first and last page to read, from 1. */
  from: number;
  to: number;
  /** Called with a short description of what's happening. */
  onProgress: (message: string) => void;
  signal: AbortSignal;
};

/** The text of some of the PDF's pages. */
export async function readPdf(file: File, options: ReadOptions): Promise<string> {
  const text = await withPdf(file, (pdf) =>
    options.method === "scan" ? scanPages(pdf, options) : extractPages(pdf, options),
  );
  if (!text) {
    throw new Error(
      options.method === "scan"
        ? "No readable text was found on those pages."
        : "Those pages have no selectable text. Try scanning them instead.",
    );
  }
  return text;
}

async function extractPages(
  pdf: PDFDocumentProxy,
  { from, to, onProgress, signal }: ReadOptions,
): Promise<string> {
  const pages: string[][] = [];
  for (let number = from; number <= to; number++) {
    signal.throwIfAborted();
    onProgress(pageProgress(number, from, to));
    pages.push(readPageLines(await getTextItems(await pdf.getPage(number))));
  }
  return joinPages(pages);
}

async function scanPages(
  pdf: PDFDocumentProxy,
  { from, to, onProgress, signal }: ReadOptions,
): Promise<string> {
  const cancelled = new Promise<never>((_, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  });
  // Cancelling between two waits below is noticed at the next one.
  cancelled.catch(() => {});
  signal.throwIfAborted();

  onProgress("Getting the text reader ready");
  const tesseract = await Promise.race([loadTesseract(), cancelled]);
  const { ready, stop } = startRecognizer(
    tesseract.createWorker,
    tesseract.OEM.LSTM_ONLY,
    tesseract.PSM.AUTO,
  );
  try {
    const recognizer = await Promise.race([ready, cancelled]);
    const pages: string[][] = [];
    for (let number = from; number <= to; number++) {
      signal.throwIfAborted();
      onProgress(pageProgress(number, from, to));
      const canvas = await drawPage(await pdf.getPage(number));
      const { data } = await Promise.race([
        recognizer.recognize(canvas, {}, { blocks: true }),
        cancelled,
      ]);
      // Frees the picture's memory now; phones have little to spare.
      canvas.width = 0;
      canvas.height = 0;
      pages.push(readPageLines(getWords(data)).map(fixScannedFractions));
    }
    return joinPages(pages);
  } finally {
    stop();
  }
}

async function loadTesseract() {
  try {
    return await import("tesseract.js");
  } catch (error) {
    throw recognizerError(error);
  }
}

/** Starts the recogniser. `stop` ends it at any time, even if it never gets ready. */
function startRecognizer(createWorker: typeof CreateWorker, oem: OEM, pageMode: PSM) {
  // If the language data can't be loaded, createWorker never settles. Only the
  // errorHandler hears of it, and the worker thread is left running out of reach.
  // So failures are passed on from there, and the thread is caught as it's made,
  // which createWorker does before it returns.
  let fail: (error: unknown) => void = () => {};
  const failed = new Promise<never>((_, reject) => (fail = reject));
  let thread: Worker | undefined;

  const start = async () => {
    const NativeWorker = globalThis.Worker;
    globalThis.Worker = new Proxy(NativeWorker, {
      construct: (Target, args: ConstructorParameters<typeof Worker>) =>
        (thread = new Target(...args)),
    });
    let creating: ReturnType<typeof createWorker>;
    try {
      creating = createWorker("eng", oem, { errorHandler: fail });
    } finally {
      globalThis.Worker = NativeWorker;
    }
    const recognizer = await creating;
    await recognizer.setParameters({ tessedit_pageseg_mode: pageMode });
    return recognizer;
  };

  const ready = Promise.race([start(), failed]).catch((error) => {
    throw recognizerError(error);
  });
  return { ready, stop: () => thread?.terminate() };
}

function recognizerError(error: unknown) {
  console.error("Couldn't start text recognition", error);
  return new Error("The text reader couldn't be downloaded. Check your connection and try again.");
}

/**
 * The recognised words with their positions. Their lines aren't used as they are,
 * since the recogniser often reads straight across two columns.
 */
function getWords({ blocks }: RecognizedPage): TextItem[] {
  return (blocks ?? [])
    .flatMap((block) => block.paragraphs)
    .flatMap((paragraph) => paragraph.lines)
    .flatMap(({ words, baseline, bbox }) => {
      // Pages are rarely scanned perfectly straight, so the baseline may slope.
      const slope = (baseline.y1 - baseline.y0) / (baseline.x1 - baseline.x0 || 1);
      return words.map((word) => ({
        text: word.text,
        x: word.bbox.x0,
        y: baseline.y0 + slope * (word.bbox.x0 - baseline.x0),
        width: word.bbox.x1 - word.bbox.x0,
        height: (bbox.y1 - bbox.y0) * 0.8,
      }));
    });
}

async function drawPage(page: PDFPageProxy): Promise<HTMLCanvasElement> {
  const { width, height } = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: SCAN_SIDE / Math.max(width, height) });
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  await page.render({ canvas, viewport }).promise;
  page.cleanup();
  return canvas;
}

function pageProgress(number: number, from: number, to: number) {
  return from === to ? "Reading the page" : `Reading page ${number - from + 1} of ${to - from + 1}`;
}
