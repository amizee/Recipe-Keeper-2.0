import { useRef, useState, type ReactNode } from "react";
import { FileText, Link as LinkIcon, Loader2, PencilLine, Type, WandSparkles } from "lucide-react";
import { PdfImport } from "@/components/pdf-import";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  describeInvokeError,
  normalizeDraft,
  withEmptyRows,
  type ImportDraft,
} from "@/lib/recipe-import";
import { parseRecipeText } from "@/lib/recipe-text-import";
import { supabase } from "@/lib/supabase/client";

export type ImportMethod = "link" | "text" | "pdf" | "manual";

const METHODS: { value: ImportMethod; label: string; icon: typeof FileText }[] = [
  { value: "link", label: "Link", icon: LinkIcon },
  { value: "text", label: "Text", icon: Type },
  { value: "pdf", label: "PDF", icon: FileText },
  { value: "manual", label: "Manual", icon: PencilLine },
];

const LABEL =
  "text-[11px] md:text-xs uppercase tracking-wider text-muted-foreground block mb-1.5 md:mb-2";
const IMPORT_BUTTON = "h-10 md:h-11 md:px-6 bg-ink text-bone hover:bg-ink/90";

/** The card for choosing how to add a recipe, with the input for each way. */
export function ImportMethods({
  method,
  onMethodChange,
  onStart,
  onImported,
  onDiscard,
  onError,
  onTextPendingChange,
}: {
  method: ImportMethod;
  onMethodChange: (method: ImportMethod) => void;
  /** An import began, so earlier messages no longer apply. */
  onStart: () => void;
  onImported: (method: ImportMethod, draft: ImportDraft) => void;
  /** What was imported before no longer matches what's chosen. */
  onDiscard: (method: ImportMethod) => void;
  onError: (method: ImportMethod, error: string) => void;
  /** Whether the text box holds something that hasn't been imported yet. */
  onTextPendingChange: (isPending: boolean) => void;
}) {
  const [text, setText] = useState("");
  /** Lines of text from a PDF are cut to the page's width, and need joining again. */
  const [isPdfText, setIsPdfText] = useState(false);
  const textBox = useRef<HTMLTextAreaElement>(null);

  const importText = () => {
    onStart();
    if (!text.trim()) {
      onError("text", "Paste a recipe first.");
      return;
    }
    onImported("text", readText(text, "text", isPdfText));
    onTextPendingChange(false);
  };

  return (
    <Tabs
      value={method}
      onValueChange={(value) => onMethodChange(value as ImportMethod)}
      className="rounded-2xl bg-card ring-1 ring-line p-4 md:p-5 lg:p-7 mb-5 md:mb-8"
    >
      <TabsList className="relative grid h-11 w-full grid-cols-4 md:max-w-lg">
        {/* One highlight that slides between the tabs, each a quarter of the list inside its padding. */}
        <span
          aria-hidden
          className="absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/4)] rounded-md bg-background shadow-sm transition-transform duration-300 ease-out motion-reduce:transition-none"
          style={{
            transform: `translateX(${METHODS.findIndex(({ value }) => value === method) * 100}%)`,
          }}
        />
        {METHODS.map(({ value, label, icon: Icon }) => (
          <TabsTrigger
            key={value}
            value={value}
            className="relative h-full gap-1.5 px-1 transition-colors duration-300 data-[state=active]:bg-transparent data-[state=active]:shadow-none"
          >
            {/* Four icons and labels are too cramped on a phone. */}
            <Icon className="hidden size-3.5 shrink-0 sm:block" /> {label}
          </TabsTrigger>
        ))}
      </TabsList>

      <MethodPanel value="link">
        <LinkImport onStart={onStart} onImported={onImported} onError={onError} />
      </MethodPanel>

      <MethodPanel value="text">
        <label htmlFor="recipe-text" className={LABEL}>
          Recipe text
        </label>
        <Textarea
          ref={textBox}
          id="recipe-text"
          value={text}
          onChange={(event) => {
            const hasText = Boolean(event.target.value.trim());
            setText(event.target.value);
            onTextPendingChange(hasText);
            if (!hasText) setIsPdfText(false);
          }}
          onPaste={({ currentTarget: { selectionStart, selectionEnd, value } }) => {
            if (selectionEnd - selectionStart === value.length) setIsPdfText(false);
          }}
          placeholder="Paste the whole recipe: title, ingredients and method."
          className="min-h-48 max-h-[60vh] md:min-h-64 field-sizing-content"
        />
        <div className="mt-2 flex flex-col gap-2 md:mt-3 md:flex-row md:items-center md:justify-between md:gap-3">
          <p className="text-xs text-muted-foreground">
            Works best with “Ingredients” and “Method” on lines of their own.
          </p>
          <Button onClick={importText} className={IMPORT_BUTTON}>
            <WandSparkles /> Import
          </Button>
        </div>
      </MethodPanel>

      <MethodPanel value="pdf">
        <PdfImport
          onStart={onStart}
          onChooseFile={() => onDiscard("pdf")}
          onError={(error) => onError("pdf", error)}
          onRead={(pdfText, readingMethod) => {
            const draft = readText(pdfText, "pdf", true);
            if (readingMethod === "scan") {
              draft.warnings = [
                "This was read from a scan, so check the quantities.",
                ...draft.warnings,
              ];
            }
            onImported("pdf", draft);
          }}
          onEditText={(pdfText) => {
            setText(pdfText);
            onTextPendingChange(Boolean(pdfText.trim()));
            setIsPdfText(true);
            onMethodChange("text");
            // Once the tab is showing.
            requestAnimationFrame(() => textBox.current?.focus());
          }}
        />
      </MethodPanel>

      <MethodPanel value="manual">
        <p className="text-sm text-muted-foreground">
          Only the title, an ingredient and a step are needed.
        </p>
      </MethodPanel>
    </Tabs>
  );
}

/** Stays on the page while hidden, so what's typed or chosen in it is kept. */
function MethodPanel({ value, children }: { value: ImportMethod; children: ReactNode }) {
  return (
    <TabsContent
      value={value}
      forceMount
      className="mt-4 md:mt-5 data-[state=inactive]:hidden data-[state=active]:animate-in fade-in-0 slide-in-from-bottom-1 duration-300 motion-reduce:animate-none!"
      // The panels hold inputs, so they don't need a tab stop of their own.
      tabIndex={-1}
    >
      {children}
    </TabsContent>
  );
}

function readText(text: string, method: "text" | "pdf", isWrapped: boolean): ImportDraft {
  const recipe = parseRecipeText(text, isWrapped ? { wrapped: true } : {});
  return withEmptyRows(normalizeDraft({ ...recipe, sourceUrl: "", extractionMethod: method }));
}

function LinkImport({
  onStart,
  onImported,
  onError,
}: {
  onStart: () => void;
  onImported: (method: ImportMethod, draft: ImportDraft) => void;
  onError: (method: ImportMethod, error: string) => void;
}) {
  const [url, setUrl] = useState("");
  const [isImporting, setIsImporting] = useState(false);

  const importFromUrl = async () => {
    onStart();

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url.trim());
      if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
        throw new Error("Only http and https URLs are supported.");
      }
    } catch {
      onError("link", "Enter a valid recipe URL (for example: https://example.com/recipe).");
      return;
    }

    setIsImporting(true);
    try {
      const { data, error: invokeError } = await supabase.functions.invoke("import-recipe-url", {
        body: { url: parsedUrl.toString() },
      });

      if (invokeError) {
        throw new Error(await describeInvokeError(invokeError));
      }

      const draft = normalizeDraft({ ...(data ?? {}), sourceUrl: parsedUrl.toString() });
      if (!draft.title) {
        draft.warnings = [
          ...draft.warnings,
          "Could not confidently detect the recipe title. Please fill it manually.",
        ];
      }
      onImported("link", withEmptyRows(draft));
    } catch (err) {
      onError("link", err instanceof Error ? err.message : "Import failed.");
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <>
      <label htmlFor="recipe-url" className={LABEL}>
        Recipe URL
      </label>
      <div className="flex flex-col md:flex-row gap-2 md:gap-3">
        <Input
          id="recipe-url"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="https://example.com/my-recipe"
          className="h-10 md:h-11"
        />
        <Button
          onClick={() => void importFromUrl()}
          disabled={isImporting}
          className={IMPORT_BUTTON}
        >
          {isImporting ? (
            <>
              <Loader2 className="animate-spin" /> Parsing
            </>
          ) : (
            <>
              <WandSparkles /> Import
            </>
          )}
        </Button>
      </div>
    </>
  );
}
