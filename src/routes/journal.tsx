import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { cookLog, recipes, stats, getRecipe } from "@/lib/recipes";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";

export const Route = createFileRoute("/journal")({
  head: () => ({
    meta: [
      { title: "Cook Journal — Heirloom" },
      { name: "description", content: "Your cooking journey, captured plate by plate." },
    ],
  }),
  component: JournalPage,
});

// Favourites = captures whose recipe exists, ranked by how often cooked
const favourites = cookLog
  .filter((c) => getRecipe(c.recipeId))
  .sort((a, b) => getRecipe(b.recipeId)!.cookedTimes - getRecipe(a.recipeId)!.cookedTimes)
  .slice(0, 5);

function JournalPage() {
  const [slide, setSlide] = useState(0);
  const total = favourites.length;
  const go = (n: number) => setSlide((slide + n + total) % total);
  const current = favourites[slide];
  const currentRecipe = current ? getRecipe(current.recipeId) : undefined;

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-[1280px] px-5 pt-6 lg:px-10 lg:pt-12">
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
          <StatTile big={stats.cookedThisMonth} label="cooks this month" />
          <StatTile big={stats.totalCooks} label="total cooks" />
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

            <div className="relative rounded-3xl overflow-hidden ring-1 ring-line bg-muted aspect-[4/5] md:aspect-[16/9]">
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
                      <div className="absolute inset-0 bg-gradient-to-t from-ink/80 via-ink/10 to-transparent pointer-events-none" />
                      <div className="absolute bottom-0 left-0 right-0 p-6 lg:p-10 text-bone">
                        <p className="text-[10px] uppercase tracking-[0.25em] text-bone/70 mb-2">
                          {f.date} · cooked {r.cookedTimes}×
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

        {/* Photo gallery — masonry-ish */}
        <section>
          <div className="flex items-baseline justify-between mb-6">
            <h2 className="font-display text-2xl font-medium">Captures</h2>
            <span className="text-xs text-muted-foreground">Tap to revisit the recipe</span>
          </div>
          <div className="columns-2 md:columns-3 lg:columns-4 gap-3 lg:gap-4 [column-fill:_balance]">
            {cookLog.map((c, i) => {
              const recipe = recipes.find((r) => r.id === c.recipeId);
              const ratios = ["aspect-square", "aspect-[4/5]", "aspect-[3/4]"];
              const ratio = ratios[i % ratios.length];

              const inner = (
                <>
                  <div
                    className={`${ratio} rounded-2xl overflow-hidden bg-muted ring-1 ring-line relative`}
                  >
                    <img
                      src={c.image}
                      alt={c.caption}
                      loading="lazy"
                      className="size-full object-cover transition-transform duration-700 group-hover:scale-[1.05]"
                    />
                    <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-ink/80 to-transparent text-bone opacity-0 group-hover:opacity-100 transition-opacity">
                      <div className="text-[10px] uppercase tracking-wider text-bone/70">
                        {c.date}
                      </div>
                      <div className="font-display text-sm leading-tight mt-0.5 line-clamp-2">
                        {recipe?.title ?? c.caption}
                      </div>
                    </div>
                  </div>
                  <figcaption className="px-1 pt-2 flex justify-between items-baseline">
                    <span className="text-[11px] font-display italic text-muted-foreground line-clamp-1">
                      "{c.caption}"
                    </span>
                    <span className="text-[10px] uppercase tracking-widest text-muted-foreground shrink-0 ml-2">
                      {c.date}
                    </span>
                  </figcaption>
                </>
              );

              return (
                <figure key={c.id} className="break-inside-avoid mb-3 lg:mb-4 group">
                  {recipe ? (
                    <Link
                      to="/recipe/$id"
                      params={{ id: recipe.id }}
                      className="block cursor-pointer"
                    >
                      {inner}
                    </Link>
                  ) : (
                    <div className="cursor-default">{inner}</div>
                  )}
                </figure>
              );
            })}
          </div>
        </section>
      </div>
    </AppShell>
  );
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
