import { useEffect, useRef, useState } from "react";
import { FileText, Loader2, Upload, WandSparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { inspectPdf, MAX_PAGES, readPdf, type PdfInfo, type PdfMethod } from "@/lib/pdf-text";

/** Chooses a PDF, how to read it and which pages, then reads its text. */
export function PdfImport({
  onStart,
  onChooseFile,
  onRead,
  onError,
  onEditText,
}: {
  onStart: () => void;
  /** Another file was chosen, so a recipe read from the last one no longer applies. */
  onChooseFile: () => void;
  onRead: (text: string, method: PdfMethod) => void;
  onError: (error: string) => void;
  /** The user wants to correct the text that was read. */
  onEditText: (text: string) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [info, setInfo] = useState<PdfInfo | null>(null);
  /** The reading method the user picked, or null to go with the suggested one. */
  const [picked, setPicked] = useState<PdfMethod | null>(null);
  const [from, setFrom] = useState("1");
  const [to, setTo] = useState("1");
  const [progress, setProgress] = useState<string | null>(null);
  const [readText, setReadText] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const reading = useRef<AbortController | null>(null);
  /** The file chosen last, so a slower check of an earlier one is ignored. */
  const latestFile = useRef<File | null>(null);

  useEffect(
    () => () => {
      latestFile.current = null;
      reading.current?.abort();
    },
    [],
  );

  const first = Number(from);
  const last = Number(to);
  const isRangeValid =
    info !== null &&
    Number.isInteger(first) &&
    Number.isInteger(last) &&
    first >= 1 &&
    first <= last &&
    last <= info.pageCount;
  const chosenPages = isRangeValid
    ? Array.from({ length: last - first + 1 }, (_, index) => first + index)
    : [];
  const pagesWithoutText = chosenPages.filter((page) => !info?.textPages.includes(page));
  const hasText = chosenPages.length > pagesWithoutText.length;
  const method: PdfMethod = hasText ? (picked ?? "text") : "scan";

  const chooseFile = async (chosen: File) => {
    onStart();
    onChooseFile();
    latestFile.current = chosen;
    setFile(chosen);
    setInfo(null);
    setPicked(null);
    setReadText(null);
    try {
      const result = await inspectPdf(chosen);
      if (latestFile.current !== chosen) return;
      const limit = MAX_PAGES[result.textPages.length > 0 ? "text" : "scan"];
      setInfo(result);
      setFrom("1");
      setTo(String(Math.min(result.pageCount, limit)));
    } catch (error) {
      if (latestFile.current !== chosen) return;
      setFile(null);
      onError(error instanceof Error ? error.message : "That PDF couldn't be opened.");
    }
  };

  const importPdf = async () => {
    if (!file || !info) return;
    onStart();
    if (!isRangeValid) {
      onError(`Choose pages between 1 and ${info.pageCount}.`);
      return;
    }
    if (chosenPages.length > MAX_PAGES[method]) {
      onError(
        method === "scan"
          ? `Up to ${MAX_PAGES.scan} pages can be scanned at a time. Choose just the recipe's pages.`
          : `Up to ${MAX_PAGES.text} pages can be read at a time. Choose just the recipe's pages.`,
      );
      return;
    }

    const controller = new AbortController();
    reading.current = controller;
    setProgress("Opening the PDF");
    try {
      const text = await readPdf(file, {
        method,
        from: first,
        to: last,
        onProgress: (message) => {
          if (!controller.signal.aborted) setProgress(message);
        },
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setReadText(text);
      onRead(text, method);
    } catch (error) {
      if (controller.signal.aborted) return;
      onError(error instanceof Error ? error.message : "That PDF couldn't be read.");
    } finally {
      if (reading.current === controller) {
        reading.current = null;
        setProgress(null);
      }
    }
  };

  const cancel = () => {
    reading.current?.abort();
    reading.current = null;
    setProgress(null);
  };

  const isReading = progress !== null;

  return (
    <div className="space-y-4">
      <input
        ref={fileInput}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        onChange={(event) => {
          const chosen = event.target.files?.[0];
          // Clear it, so choosing the same file again still counts.
          event.target.value = "";
          if (chosen) void chooseFile(chosen);
        }}
      />
      <button
        type="button"
        disabled={isReading}
        onClick={() => fileInput.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setIsDragging(false);
          const dropped = event.dataTransfer.files[0];
          if (dropped) void chooseFile(dropped);
        }}
        className={`w-full rounded-xl border border-dashed px-4 text-sm transition disabled:opacity-60 ${
          isDragging ? "border-accent bg-accent/10" : "border-input hover:bg-muted/60"
        } ${file ? "py-3 flex items-center gap-3 text-left" : "py-8 grid justify-items-center gap-1.5"}`}
      >
        {file ? (
          <>
            <FileText className="size-5 shrink-0 text-accent" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{file.name}</span>
              <span className="block text-xs text-muted-foreground">
                {info
                  ? `${info.pageCount} ${info.pageCount === 1 ? "page" : "pages"}`
                  : "Checking…"}
              </span>
            </span>
            <span className="shrink-0 text-xs text-muted-foreground">Change</span>
          </>
        ) : (
          <>
            <Upload className="size-5 text-muted-foreground" />
            <span className="font-medium">Choose a PDF, or drop it here</span>
            <span className="text-xs text-muted-foreground">
              It's read on your device and isn't uploaded.
            </span>
          </>
        )}
      </button>

      {info && (
        <fieldset disabled={isReading} className="min-w-0 space-y-4">
          <RadioGroup
            value={method}
            onValueChange={(value) => setPicked(value as PdfMethod)}
            disabled={isReading}
            aria-label="How to read the PDF"
            className="md:grid-cols-2"
          >
            <MethodOption
              value="text"
              title="Use the selectable text"
              description={
                isRangeValid && !hasText
                  ? "These pages have none. They're probably scans."
                  : "Fast and the most accurate."
              }
              disabled={!hasText}
            />
            <MethodOption
              value="scan"
              title="Scan the pages"
              description="For scanned pages, or when the selectable text comes out wrong. Slower."
            />
          </RadioGroup>

          {method === "text" && pagesWithoutText.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {pagesWithoutText.length === 1
                ? `Page ${pagesWithoutText[0]} has`
                : `Pages ${pagesWithoutText.join(", ")} have`}{" "}
              no selectable text and will be left out. Scan the pages to include everything.
            </p>
          )}

          {info.pageCount > 1 && (
            <div className="flex items-center gap-2 text-sm">
              <label htmlFor="pdf-from">Pages</label>
              <Input
                id="pdf-from"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
                inputMode="numeric"
                aria-label="First page"
                className="h-9 w-16 text-center"
              />
              <label htmlFor="pdf-to">to</label>
              <Input
                id="pdf-to"
                value={to}
                onChange={(event) => setTo(event.target.value)}
                inputMode="numeric"
                aria-label="Last page"
                className="h-9 w-16 text-center"
              />
              <span className="text-muted-foreground">of {info.pageCount}</span>
            </div>
          )}
        </fieldset>
      )}

      {info && (
        <div className="flex flex-col-reverse gap-2 md:flex-row md:items-center md:justify-end md:gap-3">
          {isReading ? (
            <>
              <p
                role="status"
                className="flex items-center justify-center gap-2 text-sm text-muted-foreground"
              >
                <Loader2 className="size-4 animate-spin" /> {progress}
              </p>
              <Button variant="outline" onClick={cancel} className="h-10 md:h-11 md:px-6">
                Cancel
              </Button>
            </>
          ) : (
            <>
              {readText && (
                <Button
                  variant="outline"
                  onClick={() => onEditText(readText)}
                  className="h-10 md:h-11 md:px-6"
                >
                  Edit the text
                </Button>
              )}
              <Button
                onClick={() => void importPdf()}
                className="h-10 md:h-11 md:px-6 bg-ink text-bone hover:bg-ink/90"
              >
                <WandSparkles /> Import
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function MethodOption({
  value,
  title,
  description,
  disabled,
}: {
  value: PdfMethod;
  title: string;
  description: string;
  disabled?: boolean;
}) {
  return (
    <label
      className={`flex items-start gap-3 rounded-xl p-3 ring-1 ring-line transition has-data-[state=checked]:ring-accent has-data-[state=checked]:bg-accent/5 ${
        disabled ? "opacity-60" : "cursor-pointer hover:bg-muted/60"
      }`}
    >
      <RadioGroupItem value={value} disabled={disabled} className="mt-0.5 shrink-0" />
      <span className="text-sm">
        <span className="block font-medium">{title}</span>
        <span className="block text-xs text-muted-foreground">{description}</span>
      </span>
    </label>
  );
}
