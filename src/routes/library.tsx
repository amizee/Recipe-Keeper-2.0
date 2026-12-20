import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { RecipeImage } from "@/components/recipe-image";
import { useRecipes } from "@/lib/recipes";
import { RECIPE_CATEGORIES } from "@/lib/categories";
import { Heart, Plus, Search } from "lucide-react";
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
      <div className="mx-auto w-full max-w-7xl px-5 pt-6 lg:px-10 lg:pt-12">
        <header className="mb-8 lg:mb-12">
          <p className="text-[11px] uppercase tracking-[0.25em] text-muted-foreground mb-2">
            Your collection
          </p>
          <h1 className="font-display text-4xl lg:text-6xl font-medium tracking-tight">Library</h1>
        </header>

        <div className="flex flex-col lg:flex-row lg:items-center gap-4 mb-8">
          <div className="flex-1 flex items-center gap-3 h-14 pl-5 pr-3 bg-card rounded-2xl ring-1 ring-line focus-within:ring-ink/30 transition">
            <Search className="size-4 text-muted-foreground shrink-0" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by name or ingredient"
              className="flex-1 min-w-0 h-full bg-transparent border-0 outline-none text-sm text-ink placeholder:text-muted-foreground focus:outline-none focus:ring-0 py-2"
            />
            {q && (
              <button
                onClick={() => setQ("")}
                className="h-8 px-3 rounded-lg text-[11px] uppercase tracking-wider text-muted-foreground hover:text-ink hover:bg-muted transition shrink-0"
              >
                Clear
              </button>
            )}
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1 lg:pb-0">
            {categories.map((c) => (
              <button
                key={c}
                onClick={() => setCat(c)}
                className={`h-10 px-4 rounded-full text-xs uppercase tracking-wider font-medium whitespace-nowrap transition ${
                  cat === c
                    ? "bg-ink text-bone"
                    : "bg-card ring-1 ring-line text-muted-foreground hover:text-ink"
                }`}
              >
                {c === FAVOURITES ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Heart className={`size-3.5 ${cat === c ? "fill-current" : ""}`} /> {c}
                  </span>
                ) : (
                  c
                )}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 lg:gap-8">
          {filtered.map((r) => (
            <Link key={r.id} to="/recipe/$id" params={{ id: r.id }} className="group block">
              <div className="relative aspect-4/3 rounded-2xl overflow-hidden bg-muted ring-1 ring-line mb-4">
                {r.isFavourite && (
                  <span
                    className="absolute top-3 right-3 z-10 grid place-items-center size-8 rounded-full bg-card/90 text-accent ring-1 ring-line backdrop-blur"
                    aria-label="Favourite"
                    title="Favourite"
                  >
                    <Heart className="size-4 fill-current" />
                  </span>
                )}
                <RecipeImage
                  src={r.image}
                  alt={r.title}
                  className="transition-transform duration-500 group-hover:scale-[1.04]"
                />
              </div>
              <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-1">
                {[r.category, r.time].filter(Boolean).join(" · ") || "Recipe"}
              </p>
              <h3 className="font-display text-xl font-medium leading-tight group-hover:text-accent transition-colors text-balance">
                {r.title}
              </h3>
              <p className="text-xs text-muted-foreground mt-2">Cooked {r.cookedTimes}×</p>
            </Link>
          ))}
        </div>

        {isPending && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 lg:gap-8">
            {[0, 1, 2].map((i) => (
              <div key={i} className="aspect-4/3 rounded-2xl bg-muted animate-pulse" />
            ))}
          </div>
        )}

        {error && (
          <p className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
            Couldn't load your recipes: {error.message}
          </p>
        )}

        {!isPending && !error && recipes.length === 0 && (
          <div className="text-center py-24">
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
          <div className="text-center py-24 text-muted-foreground text-sm">
            No recipes match. Try a different search or filter.
          </div>
        )}
      </div>
    </AppShell>
  );
}
