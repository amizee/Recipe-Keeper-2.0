import { useEffect, useState } from "react";
import { Copy, ExternalLink, Link2, Share2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatQuantity } from "@/lib/quantity";
import type { Recipe } from "@/lib/recipes";

/**
 * The recipe as plain text to send to someone: title, servings, ingredients,
 * method and the original link. Recipes are private, so a link to this app
 * wouldn't open for anyone else.
 */
function recipeToText(recipe: Recipe) {
  const lines = [recipe.title];
  if (recipe.subtitle) lines.push(recipe.subtitle);
  lines.push("", `Serves ${recipe.baseServings}`);

  if (recipe.ingredients.length > 0) {
    lines.push("", "Ingredients");
    let currentSection: string | null = null;
    for (const { qty, unit, name, section } of recipe.ingredients) {
      if (section && section !== currentSection) lines.push("", `${section}:`);
      currentSection = section;
      lines.push(`- ${[formatQuantity(qty, unit), unit, name].filter(Boolean).join(" ")}`);
    }
  }

  if (recipe.steps.length > 0) {
    lines.push("", "Method");
    let currentSection: string | null = null;
    recipe.steps.forEach(({ content, section }, index) => {
      if (section && section !== currentSection) lines.push("", `${section}:`);
      currentSection = section;
      lines.push(`${index + 1}. ${content}`);
    });
  }

  if (recipe.sourceUrl) lines.push("", `Original recipe: ${recipe.sourceUrl}`);
  return lines.join("\n");
}

/** The Share button on the recipe page and its menu. */
export function ShareRecipeMenu({ recipe, className }: { recipe: Recipe; className?: string }) {
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null);
  // The share sheet exists on phones and some desktop browsers only.
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(typeof navigator.share === "function"), []);

  useEffect(() => {
    if (!status) return;
    const timer = setTimeout(() => setStatus(null), 2500);
    return () => clearTimeout(timer);
  }, [status]);

  const copy = async (text: string, done: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setStatus({ text: done });
    } catch {
      setStatus({ text: "Couldn't copy. Your browser blocked the clipboard.", error: true });
    }
  };

  const share = async () => {
    try {
      await navigator.share({ title: recipe.title, text: recipeToText(recipe) });
    } catch (error) {
      // Closing the share sheet isn't an error worth showing.
      if (error instanceof DOMException && error.name === "AbortError") return;
      setStatus({ text: "Couldn't open the share sheet.", error: true });
    }
  };

  return (
    <div className="relative flex-1">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" className={className}>
            <Share2 className="size-4" /> Share
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {canShare && (
            <DropdownMenuItem onSelect={() => void share()}>
              <Share2 /> Share recipe
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            onSelect={() => void copy(recipeToText(recipe), "Recipe copied as text")}
          >
            <Copy /> Copy recipe as text
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {recipe.sourceUrl ? (
            <>
              <DropdownMenuItem
                onSelect={() => void copy(recipe.sourceUrl!, "Original link copied")}
              >
                <Link2 /> Copy original link
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <a href={recipe.sourceUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink /> Open original recipe
                </a>
              </DropdownMenuItem>
            </>
          ) : (
            <DropdownMenuItem disabled>
              <Link2 /> No original link saved
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {status && (
        <p
          role="status"
          className={`absolute left-0 right-0 top-full mt-1.5 text-center text-xs ${
            status.error ? "text-red-600" : "text-muted-foreground"
          }`}
        >
          {status.text}
        </p>
      )}
    </div>
  );
}
