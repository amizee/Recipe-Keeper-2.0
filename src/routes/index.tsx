import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { CocktailScene } from "@/components/cocktail-scene";
import { RecipeImage } from "@/components/recipe-image";
import { useCooks } from "@/lib/cooks";
import { useRecipes } from "@/lib/recipes";
import { Search, Link as LinkIcon, ArrowUpRight, ArrowRight, Camera } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Heirloom — Your personal recipe kitchen" },
      {
        name: "description",
        content:
          "Import, scale, and cook recipes with a personal cooking journal. A quietly modern kitchen companion.",
      },
      { property: "og:title", content: "Heirloom — Your personal recipe kitchen" },
      {
        property: "og:description",
        content: "Import, scale, and cook recipes with a personal cooking journal.",
      },
    ],
  }),
  component: Home,
});

function Home() {
  const { data: recipes = [], isPending } = useRecipes();
  // Four on phones (a 2×2 grid), three in a row on wider screens.
  const saved = recipes.slice(0, 4);
  const { data: cooks = [], isPending: cooksPending } = useCooks();
  const recentCooks = cooks.slice(0, 4);
  const recipesById = new Map(recipes.map((r) => [r.id, r]));
  // Cooks of deleted recipes still count.
  const totalCooks =
    recipes.reduce((sum, r) => sum + r.cookedTimes, 0) + cooks.filter((c) => !c.recipeId).length;

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-7xl px-4 pt-4 md:px-5 md:pt-6 lg:px-10 lg:pt-10">
        {/* ────────────────  HERO  ──────────────── */}
        <section className="relative rounded-3xl overflow-hidden ring-1 ring-line mb-10 md:mb-16 lg:mb-24 aspect-3/4 md:aspect-16/10 lg:aspect-21/10 bg-ink">
          {/* Warm glow behind the scene; also the fallback if WebGL is unavailable */}
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_70%_45%,oklch(0.42_0.11_45/0.55),transparent_60%)] md:bg-[radial-gradient(ellipse_at_72%_55%,oklch(0.42_0.11_45/0.55),transparent_55%)]" />
          <CocktailScene className="absolute inset-0" />
          <div className="pointer-events-none absolute inset-0 bg-linear-to-t from-ink via-ink/20 to-transparent md:bg-linear-to-r md:from-ink/90 md:via-ink/35 md:to-transparent" />

          {/* Top row: greeting */}
          <div className="pointer-events-none select-none absolute top-5 left-5 right-5 lg:top-8 lg:left-10 lg:right-10 text-bone">
            <p className="text-[10px] uppercase tracking-[0.3em] text-bone/80">{greeting()}</p>
          </div>

          {/* Bottom: welcome. Text lets the mouse through to the scene; only the buttons are clickable. */}
          <div className="pointer-events-none select-none absolute bottom-0 left-0 right-0 p-5 md:p-6 lg:p-10 text-bone md:max-w-[60%]">
            <p className="text-[10px] uppercase tracking-[0.3em] text-bone/75 mb-3">
              Your kitchen · {recipes.length} {recipes.length === 1 ? "recipe" : "recipes"}
            </p>
            <h1 className="font-display text-[2rem] md:text-5xl lg:text-7xl font-medium leading-[0.95] tracking-tight text-balance mb-5 md:mb-6">
              What's cooking tonight?
            </h1>
            <div className="pointer-events-auto inline-flex flex-wrap items-center gap-3">
              <Link
                to="/library"
                className="inline-flex items-center gap-2 h-11 px-5 bg-bone text-ink rounded-full text-sm font-medium hover:bg-bone/90 transition"
              >
                Find a recipe <ArrowUpRight className="size-4" />
              </Link>
              <Link
                to="/import"
                className="inline-flex items-center gap-2 h-11 px-5 rounded-full text-sm font-medium text-bone ring-1 ring-bone/30 hover:bg-bone/10 transition"
              >
                Import a recipe
              </Link>
            </div>
          </div>
        </section>

        {/* ────────────────  01 — START A RECIPE  ──────────────── */}
        <section className="mb-12 md:mb-20 lg:mb-28">
          <SectionHeader
            index="01"
            title="Start a recipe"
            caption="Find one you saved, or bring in a new one"
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4 lg:gap-6">
            <ActionCard
              to="/library"
              icon={<Search className="size-5" />}
              label="Search your library"
              desc="Search saved recipes by name or ingredient, or filter by category and favourites."
              cta="Open library"
            />
            <ActionCard
              to="/import"
              icon={<LinkIcon className="size-5" />}
              label="Import from a URL"
              desc="Paste a link to a recipe page. We pull in the photo, ingredients and steps for you to check before saving."
              cta="Paste a link"
              accent
            />
          </div>
        </section>

        {/* ────────────────  02 — RECENTLY ADDED  ──────────────── */}
        <section className="mb-12 md:mb-20 lg:mb-28">
          <SectionHeader
            index="02"
            title="Recently added"
            caption="The latest recipes in your library"
            link={{ to: "/library", label: "All recipes" }}
          />

          {!isPending && saved.length === 0 && (
            <div className="rounded-3xl bg-card ring-1 ring-line p-6 md:p-8 lg:p-12 text-center">
              <p className="font-display text-2xl font-medium">No recipes yet</p>
              <p className="text-sm text-muted-foreground mt-2 mb-6">
                Import one from any recipe website and it will show up here.
              </p>
              <Link
                to="/import"
                className="inline-flex items-center gap-2 h-11 px-5 bg-ink text-bone rounded-full text-sm font-medium hover:bg-ink/90 transition"
              >
                Import a recipe
              </Link>
            </div>
          )}

          <div className="grid grid-cols-2 md:grid-cols-3 gap-x-3 gap-y-5 md:gap-5 lg:gap-8">
            {isPending &&
              [0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className={`aspect-4/5 rounded-2xl bg-muted animate-pulse ${i === 3 ? "md:hidden" : ""}`}
                />
              ))}
            {saved.map((r, i) => (
              <Link
                key={r.id}
                to="/recipe/$id"
                params={{ id: r.id }}
                className={`group block min-w-0 ${i === 3 ? "md:hidden" : ""}`}
              >
                <div className="aspect-4/5 rounded-xl md:rounded-2xl overflow-hidden bg-muted ring-1 ring-line mb-2 md:mb-4">
                  <RecipeImage
                    src={r.image}
                    alt={r.title}
                    className="transition-transform duration-500 group-hover:scale-[1.04]"
                  />
                </div>
                <p className="text-[9px] md:text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-1 truncate">
                  {[r.source, r.time].filter(Boolean).join(" · ")}
                </p>
                <h3 className="font-display text-base md:text-xl font-medium leading-tight group-hover:text-accent transition-colors text-balance line-clamp-2">
                  {r.title}
                </h3>
              </Link>
            ))}
          </div>
        </section>

        {/* ────────────────  03 — JOURNAL  ──────────────── */}
        <section className="mb-12 md:mb-24">
          <SectionHeader
            index="03"
            title="Your cook journal"
            caption="A record of every dish"
            link={{ to: "/journal", label: "Open journal" }}
          />

          <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.2fr] gap-3 md:gap-6 lg:gap-10">
            {/* Stats panel */}
            <div className="bg-card ring-1 ring-line rounded-2xl md:rounded-3xl p-5 md:p-6 lg:p-10 flex flex-col justify-between lg:min-h-75">
              <div>
                <p className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground mb-3 md:mb-4">
                  Lifetime
                </p>
                <div className="grid grid-cols-2 gap-6">
                  <div>
                    <div className="font-display text-4xl md:text-5xl lg:text-6xl font-medium leading-none">
                      {recipes.length}
                    </div>
                    <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground mt-3">
                      Recipes
                    </div>
                  </div>
                  <div>
                    <div className="font-display text-4xl md:text-5xl lg:text-6xl font-medium leading-none text-accent">
                      {totalCooks}
                    </div>
                    <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground mt-3">
                      Total cooks
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Latest cooks */}
            {cooksPending ? (
              <div className="grid grid-cols-2 gap-2 md:gap-3 lg:gap-4">
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="aspect-square rounded-xl md:rounded-2xl bg-muted animate-pulse"
                  />
                ))}
              </div>
            ) : recentCooks.length === 0 ? (
              <Link
                to="/library"
                className="rounded-2xl md:rounded-3xl border-2 border-dashed border-line bg-muted/50 p-6 md:p-8 lg:p-10 flex flex-col items-center justify-center text-center gap-3 hover:border-ink/25 transition md:min-h-60"
              >
                <Camera className="size-6 text-muted-foreground" />
                <p className="font-display text-xl font-medium">No cooks logged yet</p>
                <p className="text-sm text-muted-foreground max-w-xs">
                  Open a recipe and choose Log a cook to add a photo and caption. Your latest cooks
                  will show up here.
                </p>
              </Link>
            ) : (
              <div className="grid grid-cols-2 gap-2 md:gap-3 lg:gap-4">
                {recentCooks.map((c) => {
                  const recipe = c.recipeId ? recipesById.get(c.recipeId) : undefined;
                  const title = recipe?.title ?? c.recipeTitle ?? c.caption;
                  const inner = (
                    <>
                      <img
                        src={c.image}
                        alt={c.caption || title}
                        loading="lazy"
                        className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 p-2.5 md:p-3 lg:p-4 bg-linear-to-t from-ink/80 to-transparent text-bone">
                        <p className="text-[10px] uppercase tracking-[0.2em] text-bone/70">
                          {formatDate(c.date)}
                        </p>
                        <p className="font-display text-[13px] md:text-sm lg:text-base leading-tight line-clamp-2">
                          {title}
                        </p>
                      </div>
                    </>
                  );
                  const className =
                    "group relative block aspect-square rounded-xl md:rounded-2xl overflow-hidden bg-muted ring-1 ring-line";
                  // Cooks of deleted recipes have nothing to link to.
                  return recipe ? (
                    <Link
                      key={c.id}
                      to="/recipe/$id"
                      params={{ id: recipe.id }}
                      className={className}
                    >
                      {inner}
                    </Link>
                  ) : (
                    <div key={c.id} className={className}>
                      {inner}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}

/** "2026-12-19" → "19-12-2026", as the journal shows dates. No time-zone shifts. */
function formatDate(isoDate: string) {
  const [year, month, day] = isoDate.split("-");
  return day && month && year ? `${day}-${month}-${year}` : isoDate;
}

/** "Good evening · Sunday", from the visitor's own clock. */
function greeting() {
  const now = new Date();
  const hour = now.getHours();
  const part = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  return `${part} · ${now.toLocaleDateString("en", { weekday: "long" })}`;
}

function SectionHeader({
  index,
  title,
  caption,
  link,
}: {
  index: string;
  title: string;
  caption: string;
  link?: { to: string; label: string };
}) {
  return (
    <div className="flex items-end justify-between gap-6 mb-5 md:mb-8 lg:mb-10 pb-3 md:pb-5 border-b border-line">
      <div className="flex items-baseline gap-3 md:gap-4 lg:gap-6 min-w-0">
        <span className="font-mono text-[11px] tracking-widest text-accent shrink-0">{index}</span>
        <div className="min-w-0">
          <h2 className="font-display text-2xl md:text-3xl lg:text-5xl font-medium tracking-tight leading-none text-balance">
            {title}
          </h2>
          <p className="text-xs lg:text-sm text-muted-foreground mt-1.5 md:mt-2">{caption}</p>
        </div>
      </div>
      {link && (
        <Link
          to={link.to}
          className="hidden md:inline-flex items-center gap-1.5 text-[11px] uppercase tracking-widest text-muted-foreground hover:text-accent transition shrink-0"
        >
          {link.label} <ArrowRight className="size-3.5" />
        </Link>
      )}
    </div>
  );
}

function ActionCard({
  to,
  icon,
  label,
  desc,
  cta,
  accent,
}: {
  to: string;
  icon: React.ReactNode;
  label: string;
  desc: string;
  cta: string;
  accent?: boolean;
}) {
  return (
    <Link
      to={to}
      className={`group relative flex flex-row md:flex-col md:justify-between gap-4 md:gap-8 p-4 md:p-6 lg:p-7 rounded-2xl ring-1 transition md:min-h-50 ${
        accent ? "bg-ink text-bone ring-ink hover:bg-ink/90" : "bg-card ring-line hover:ring-ink/25"
      }`}
    >
      <div
        className={`size-10 shrink-0 rounded-xl grid place-items-center ${
          accent ? "bg-bone/10 text-bone" : "bg-accent-soft text-accent"
        }`}
      >
        {icon}
      </div>
      <div className="min-w-0">
        <h3
          className={`font-display text-lg md:text-xl lg:text-2xl font-medium leading-tight mb-1 md:mb-2 ${accent ? "text-bone" : ""}`}
        >
          {label}
        </h3>
        <p
          className={`text-[13px] md:text-sm leading-relaxed text-pretty mb-2.5 md:mb-5 ${accent ? "text-bone/70" : "text-muted-foreground"}`}
        >
          {desc}
        </p>
        <span
          className={`inline-flex items-center gap-1.5 text-[11px] uppercase tracking-widest font-medium ${
            accent ? "text-bone" : "text-accent"
          }`}
        >
          {cta} <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" />
        </span>
      </div>
    </Link>
  );
}
