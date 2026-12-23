import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { RecipeImage } from "@/components/recipe-image";
import { useRecipes } from "@/lib/recipes";
import { RECIPE_CATEGORIES } from "@/lib/categories";
import { Heart, Plus, Search, X } from "lucide-react";
import { useMemo, useState } from "react";

export const Route = createFileRoute("/library")({
  head: () => ({
    meta: [
      { title: "Library — Heirloom" },
      { name: "description", content: "Browse, search, and filter your saved recipes." },
    ],
  }),
  component: LibraryPage,
});

// The filter for favourite recipes, shown alongside the categories.
const FAVOURITES = "Favourites";

function LibraryPage() {
  const { data: recipes = [], isPending, error } = useRecipes();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("All");

  // Favourites, then the fixed categories in meal order, so the filters never change.
  const categories = ["All", FAVOURITES, ...RECIPE_CATEGORIES];

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    return recipes.filter((r) => {
      const okCat = cat === "All" || (cat === FAVOURITES ? r.isFavourite : r.category === cat);
      const okQ =
        !query ||
        r.title.toLowerCase().includes(query) ||
        r.ingredientNames.some((name) => name.toLowerCase().includes(query));
      return okCat && okQ;
    });
  }, [recipes, q, cat]);

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-7xl px-4 pt-4 md:px-5 md:pt-6 lg:px-10 lg:pt-12">
        <header className="mb-5 md:mb-8 lg:mb-12">
          <p className="text-[10px] md:text-[11px] uppercase tracking-[0.25em] text-muted-foreground mb-1 md:mb-2">
            Your collection
          </p>
          <h1 className="font-display text-3xl md:text-4xl lg:text-6xl font-medium tracking-tight">
            Library
          </h1>
        </header>

        <div className="flex flex-col lg:flex-row lg:items-center gap-2 md:gap-3 lg:gap-4 mb-4 md:mb-8">
          <label className="lg:flex-1 flex items-center gap-2.5 md:gap-3 h-9 md:h-11 shrink-0 pl-3.5 md:pl-4 pr-1 md:pr-1.5 bg-card rounded-full border border-line shadow-xs shadow-ink/5 focus-within:border-ink/30 focus-within:shadow-sm transition cursor-text">
            <Search className="size-3.5 md:size-4 text-muted-foreground shrink-0" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setQ("")}
              placeholder="Search by name or ingredient"
              aria-label="Search recipes"
              className="flex-1 min-w-0 h-full bg-transparent border-0 outline-none text-[13px] md:text-sm text-ink placeholder:text-muted-foreground"
            />
            {q && (
              <button
                type="button"
                onClick={() => setQ("")}
                className="size-7 md:size-8 grid place-items-center rounded-full text-muted-foreground hover:text-ink hover:bg-muted transition shrink-0"
                aria-label="Clear search"
              >
                <X className="size-3.5 md:size-4" />
              </button>
            )}
          </label>

          {/* Chips use a border, not a ring: the scroll box would clip a ring's
              outer edge. On phones the row scrolls edge to edge. Search bar and
              chips share one height (h-9, h-11 from md). The bar only grows (flex-1) in the lg
              row: in the stacked column, flex-1 would override its height. */}
          <div
            role="group"
            aria-label="Filter recipes"
            className="flex gap-1.5 md:gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 md:mx-0 md:px-0"
          >
            {categories.map((c) => {
              const active = cat === c;
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCat(c)}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-1 md:gap-1.5 h-9 md:h-11 px-3 md:px-4 shrink-0 rounded-full border text-[10px] md:text-xs uppercase tracking-wider font-medium whitespace-nowrap transition focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring ${
                    active
                      ? "bg-ink border-ink text-bone"
                      : "bg-card border-line text-muted-foreground hover:text-ink hover:border-ink/25"
                  }`}
                >
                  {c === FAVOURITES && (
                    <Heart className={`size-3 md:size-3.5 ${active ? "fill-current" : ""}`} />
                  )}
                  {c}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-x-3 gap-y-5 md:gap-5 lg:gap-8">
          {filtered.map((r) => (
            <Link key={r.id} to="/recipe/$id" params={{ id: r.id }} className="group block min-w-0">
              <div className="relative aspect-4/3 rounded-xl md:rounded-2xl overflow-hidden bg-muted ring-1 ring-line mb-2 md:mb-4">
                {r.isFavourite && (
                  <span
                    className="absolute top-2 right-2 md:top-3 md:right-3 z-10 grid place-items-center size-7 md:size-8 rounded-full bg-card/90 text-accent ring-1 ring-line backdrop-blur"
                    aria-label="Favourite"
                    title="Favourite"
                  >
                    <Heart className="size-3.5 md:size-4 fill-current" />
                  </span>
                )}
                <RecipeImage
                  src={r.image}
                  alt={r.title}
                  className="transition-transform duration-500 group-hover:scale-[1.04]"
                />
              </div>
              <p className="text-[9px] md:text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-1 truncate">
                {[r.category, r.time].filter(Boolean).join(" · ") || "Recipe"}
              </p>
              <h3 className="font-display text-base md:text-xl font-medium leading-tight group-hover:text-accent transition-colors text-balance line-clamp-2">
                {r.title}
              </h3>
              <p className="text-[11px] md:text-xs text-muted-foreground mt-1 md:mt-2">
                Cooked {r.cookedTimes}×
              </p>
            </Link>
          ))}
        </div>

        {isPending && (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 md:gap-5 lg:gap-8">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="aspect-4/3 rounded-xl md:rounded-2xl bg-muted animate-pulse"
              />
            ))}
          </div>
        )}

        {error && (
          <p className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
            Couldn't load your recipes: {error.message}
          </p>
        )}

        {!isPending && !error && recipes.length === 0 && (
          <div className="text-center py-14 md:py-24">
            <p className="font-display text-2xl font-medium">Your library is empty</p>
            <p className="text-sm text-muted-foreground mt-2 mb-6">
              Import a recipe from any website to get started.
            </p>
            <Link
              to="/import"
              className="inline-flex items-center gap-2 h-11 px-5 bg-ink text-bone rounded-full text-sm font-medium hover:bg-ink/90 transition"
            >
              <Plus className="size-4" /> Import a recipe
            </Link>
          </div>
        )}

        {recipes.length > 0 && filtered.length === 0 && (
          <div className="text-center py-14 md:py-24 text-muted-foreground text-sm">
            No recipes match. Try a different search or filter.
          </div>
        )}
      </div>
    </AppShell>
  );
}
