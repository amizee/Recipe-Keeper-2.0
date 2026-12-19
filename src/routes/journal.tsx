import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { useRecipes, type RecipeSummary } from "@/lib/recipes";
import { useCooks, useDeleteCook, type Capture } from "@/lib/cooks";
import { Camera, ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";

export const Route = createFileRoute("/journal")({
  head: () => ({
    meta: [
      { title: "Cook Journal — Heirloom" },
      { name: "description", content: "Your cooking journey, captured plate by plate." },
    ],
  }),
  component: JournalPage,
});

function JournalPage() {
  const { data: recipes = [] } = useRecipes();
  const { data: captures = [], isPending: capturesLoading } = useCooks();
  const deleteCook = useDeleteCook();
  const onDelete = (capture: Capture) => {
    if (window.confirm("Delete this cook and its photo? This can't be undone.")) {
      deleteCook.mutate(capture);
    }
  };
  const recipesById = useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes]);
  const getRecipe = (id: string) => recipesById.get(id);
  const totalCooks = recipes.reduce((sum, r) => sum + r.cookedTimes, 0);

  // Favourites = captures whose recipe exists, ranked by how often cooked
  const favourites = captures
    .filter((c) => recipesById.has(c.recipeId))
    .sort((a, b) => getRecipe(b.recipeId)!.cookedTimes - getRecipe(a.recipeId)!.cookedTimes)
    .slice(0, 5);

  const [slide, setSlide] = useState(0);
  const total = favourites.length;
  const go = (n: number) => setSlide((slide + n + total) % total);
  const current = favourites[slide];
  const currentRecipe = current ? getRecipe(current.recipeId) : undefined;

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-7xl px-5 pt-6 lg:px-10 lg:pt-12">
        <header className="mb-10 lg:mb-16">
          <p className="text-[11px] uppercase tracking-[0.25em] text-muted-foreground mb-2">
            Cook journal
          </p>
          <h1 className="font-display text-4xl lg:text-6xl font-medium leading-[1.05] tracking-tight text-balance">
            Every plate, <span className="italic text-accent">remembered.</span>
          </h1>
        </header>

        {/* Stat strip */}
        <div className="grid grid-cols-2 gap-3 mb-10 lg:mb-14 max-w-xl">
          <StatTile big={recipes.length} label="recipes" />
          <StatTile big={totalCooks} label="total cooks" />
        </div>

        {/* Favourites slideshow */}
        {current && currentRecipe && (
          <section className="mb-12 lg:mb-16">
            <div className="flex items-baseline justify-between mb-5">
              <h2 className="font-display text-2xl font-medium">Favourite cooks</h2>
              <span className="text-xs text-muted-foreground tabular-nums">
                {slide + 1} / {total}
              </span>
            </div>

            <div className="relative rounded-3xl overflow-hidden ring-1 ring-line bg-muted aspect-4/5 md:aspect-video">
              <div
                className="flex h-full transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{ transform: `translateX(-${slide * 100}%)` }}
              >
                {favourites.map((f) => {
                  const r = getRecipe(f.recipeId);
                  if (!r) return null;
                  return (
                    <Link
                      key={f.id}
                      to="/recipe/$id"
                      params={{ id: r.id }}
                      className="relative block size-full shrink-0 basis-full"
                    >
                      <img src={f.image} alt={f.caption} className="size-full object-cover" />
                      <div className="absolute inset-0 bg-linear-to-t from-ink/80 via-ink/10 to-transparent pointer-events-none" />
                      <div className="absolute bottom-0 left-0 right-0 p-6 lg:p-10 text-bone">
                        <p className="text-[10px] uppercase tracking-[0.25em] text-bone/70 mb-2">
                          {formatDate(f.date)} · cooked {r.cookedTimes}×
                        </p>
                        <h3 className="font-display text-2xl lg:text-4xl font-medium leading-tight max-w-2xl text-balance">
                          {r.title}
                        </h3>
                        <p className="font-display italic text-bone/85 mt-2 text-sm lg:text-base">
                          "{f.caption}"
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>

              <button
                onClick={(e) => {
                  e.preventDefault();
                  go(-1);
                }}
                aria-label="Previous"
                className="absolute left-3 lg:left-5 top-1/2 -translate-y-1/2 size-10 lg:size-12 grid place-items-center rounded-full bg-bone/90 text-ink hover:bg-bone transition shadow-sm z-10"
              >
                <ChevronLeft className="size-5" />
              </button>
              <button
                onClick={(e) => {
                  e.preventDefault();
                  go(1);
                }}
                aria-label="Next"
                className="absolute right-3 lg:right-5 top-1/2 -translate-y-1/2 size-10 lg:size-12 grid place-items-center rounded-full bg-bone/90 text-ink hover:bg-bone transition shadow-sm z-10"
              >
                <ChevronRight className="size-5" />
              </button>

              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-1.5 z-10">
                {favourites.map((f, i) => (
                  <button
                    key={f.id}
                    onClick={() => setSlide(i)}
                    aria-label={`Go to ${i + 1}`}
                    className={`h-1.5 rounded-full transition-all ${
                      i === slide ? "w-6 bg-bone" : "w-1.5 bg-bone/50 hover:bg-bone/80"
                    }`}
                  />
                ))}
              </div>
            </div>
          </section>
        )}

        {!capturesLoading && captures.length === 0 && (
          <section className="rounded-3xl border-2 border-dashed border-line bg-muted/50 px-6 py-16 lg:py-24 flex flex-col items-center text-center gap-3">
            <Camera className="size-7 text-muted-foreground" />
            <p className="font-display text-2xl font-medium">No cooks logged yet</p>
            <p className="text-sm text-muted-foreground max-w-sm">
              Photos and notes from each time you cook a recipe will be collected here.
            </p>
          </section>
        )}

        {/* Photo gallery — Pinterest-style masonry */}
        {captures.length > 0 && (
          <section>
            <div className="flex items-baseline justify-between mb-6">
              <h2 className="font-display text-2xl font-medium">Captures</h2>
              <span className="text-xs text-muted-foreground">Tap to revisit the recipe</span>
            </div>
            {/* One layout per breakpoint, so the column count works with server rendering
              (no flash on load). Hidden layouts don't load their lazy images. */}
            <div className="md:hidden">
              <Masonry columns={2} captures={captures} getRecipe={getRecipe} onDelete={onDelete} />
            </div>
            <div className="hidden md:block lg:hidden">
              <Masonry columns={3} captures={captures} getRecipe={getRecipe} onDelete={onDelete} />
            </div>
            <div className="hidden lg:block">
              <Masonry columns={4} captures={captures} getRecipe={getRecipe} onDelete={onDelete} />
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
}

/**
 * Masonry: equal-width columns, each tile keeps its own height, and every
 * capture goes into the currently shortest column — so reading order runs
 * left to right like Pinterest, and column bottoms stay roughly even.
 */
function Masonry({
  columns,
  captures,
  getRecipe,
  onDelete,
}: {
  columns: number;
  captures: Capture[];
  getRecipe: (id: string) => RecipeSummary | undefined;
  onDelete: (capture: Capture) => void;
}) {
  const cols: Capture[][] = Array.from({ length: columns }, () => []);
  const heights = new Array<number>(columns).fill(0);
  for (const c of captures) {
    const [w, h] = tileRatio(c.id);
    const shortest = heights.indexOf(Math.min(...heights));
    cols[shortest].push(c);
    heights[shortest] += h / w + CAPTION_HEIGHT;
  }

  return (
    <div className="flex items-start gap-3 lg:gap-4">
      {cols.map((col, i) => (
        <div key={i} className="flex min-w-0 flex-1 flex-col gap-4 lg:gap-5">
          {col.map((c) => (
            <CaptureTile
              key={c.id}
              capture={c}
              recipe={getRecipe(c.recipeId)}
              onDelete={() => onDelete(c)}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

function CaptureTile({
  capture: c,
  recipe,
  onDelete,
}: {
  capture: Capture;
  recipe?: RecipeSummary;
  onDelete: () => void;
}) {
  const [w, h] = tileRatio(c.id);

  const inner = (
    <>
      <div
        className="rounded-2xl overflow-hidden bg-muted ring-1 ring-line relative"
        style={{ aspectRatio: `${w} / ${h}` }}
      >
        <img
          src={c.image}
          alt={c.caption}
          loading="lazy"
          className="size-full object-cover transition-transform duration-700 group-hover:scale-[1.05]"
        />
        <div className="absolute inset-x-0 bottom-0 p-3 bg-linear-to-t from-ink/80 to-transparent text-bone opacity-0 group-hover:opacity-100 transition-opacity">
          <div className="font-display text-sm leading-tight mt-0.5 line-clamp-2">
            {recipe?.title ?? c.caption}
          </div>
        </div>
      </div>
      <figcaption className="px-1 pt-2 flex justify-between items-baseline gap-2">
        <span className="min-w-0 truncate text-[11px] font-display italic text-muted-foreground">
          "{c.caption}"
        </span>
        <span className="text-[10px] uppercase tracking-widest text-muted-foreground shrink-0">
          {formatDate(c.date)}
        </span>
      </figcaption>
    </>
  );

  return (
    <figure className="group relative min-w-0">
      {/* Outside the link, so deleting doesn't open the recipe. Always visible on touch screens. */}
      <button
        type="button"
        onClick={onDelete}
        aria-label="Delete cook"
        title="Delete cook"
        className="absolute top-2 right-2 z-10 size-8 grid place-items-center rounded-full bg-bone/90 text-ink shadow-sm hover:bg-bone hover:text-accent transition lg:opacity-0 lg:group-hover:opacity-100 focus-visible:opacity-100"
      >
        <Trash2 className="size-3.5" />
      </button>
      {recipe ? (
        <Link to="/recipe/$id" params={{ id: recipe.id }} className="block cursor-pointer">
          {inner}
        </Link>
      ) : (
        <div className="cursor-default">{inner}</div>
      )}
    </figure>
  );
}

/** "2026-12-19" → "19-12-2026". Rearranges the text, so no time-zone shifts. */
function formatDate(isoDate: string) {
  const [year, month, day] = isoDate.split("-");
  return day && month && year ? `${day}-${month}-${year}` : isoDate;
}

/** Approximate caption height, as a fraction of column width, for column balancing. */
const CAPTION_HEIGHT = 0.15;

/** Tile shapes as [width, height]: mostly portrait, like a Pinterest feed. */
const TILE_RATIOS: [number, number][] = [
  [1, 1],
  [4, 5],
  [3, 4],
  [2, 3],
  [3, 5],
  [4, 3],
];

/**
 * Shape for a capture. Looks random but is derived from the capture id, so
 * it's stable across visits and server/browser renders (Math.random would
 * cause a hydration mismatch).
 */
function tileRatio(id: string) {
  // FNV-1a hash plus a final mix, so neighbouring ids ("1", "2", …) don't
  // get neighbouring shapes.
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return TILE_RATIOS[(h >>> 0) % TILE_RATIOS.length];
}

function StatTile({ big, label }: { big: number; label: string }) {
  return (
    <div className="bg-card rounded-2xl ring-1 ring-line p-5">
      <div className="font-display text-4xl lg:text-5xl font-medium leading-none">{big}</div>
      <div className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground mt-3">
        {label}
      </div>
    </div>
  );
}
