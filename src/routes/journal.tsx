import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { useRecipes, type RecipeSummary } from "@/lib/recipes";
import { formatCookDate, useCooks, useDeleteCook, type Capture } from "@/lib/cooks";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Images,
  Loader2,
  Pencil,
  Search,
  X,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { CaptureMenu, CaptureViewer } from "@/components/capture-viewer";
import { SlideshowPicker } from "@/components/slideshow-picker";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

export const Route = createFileRoute("/journal")({
  validateSearch: (search: Record<string, unknown>): { photo?: string; q?: string } => ({
    // The cook whose photo is open full screen. In the URL, so the back button closes it.
    photo: typeof search.photo === "string" ? search.photo : undefined,
    // The captures search. In the URL, so it's still there after visiting a recipe.
    q: typeof search.q === "string" && search.q ? search.q : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Heirloom" },
      { name: "description", content: "Your cooking journey, captured plate by plate." },
    ],
  }),
  component: JournalPage,
});

/** How long typing must pause before the search is written to the URL. */
const URL_DELAY_MS = 250;

function JournalPage() {
  const recipesQuery = useRecipes();
  const cooksQuery = useCooks();
  const { data: recipes = [] } = recipesQuery;
  const { data: captures = [] } = cooksQuery;
  const deleteCook = useDeleteCook();
  // The cook waiting on the delete confirmation, if any.
  const [toDelete, setToDelete] = useState<Capture | null>(null);
  const onDelete = (capture: Capture) => setToDelete(capture);
  const recipesById = useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes]);
  const getRecipe = (id: string | null) => (id ? recipesById.get(id) : undefined);

  const { photo, q = "" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const router = useRouter();
  const viewed = photo ? captures.find((c) => c.id === photo) : undefined;
  const closePhoto = () => {
    // Step back rather than add to the history, unless the photo's link was opened directly.
    if (router.history.canGoBack()) router.history.back();
    else {
      void navigate({
        search: (prev) => ({ ...prev, photo: undefined }),
        replace: true,
        resetScroll: false,
      });
    }
  };

  // The box updates as you type; the URL follows once you pause.
  const [query, setQuery] = useState(q);
  const writtenQ = useRef(q);
  const writeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const search = (text: string) => {
    setQuery(text);
    clearTimeout(writeTimer.current);
    writeTimer.current = setTimeout(() => {
      writtenQ.current = text;
      void navigate({
        search: (prev) => ({ ...prev, q: text || undefined }),
        replace: true,
        resetScroll: false,
      });
    }, URL_DELAY_MS);
  };
  useEffect(() => () => clearTimeout(writeTimer.current), []);
  // Follow the URL when something other than typing changed it, such as the back button.
  useEffect(() => {
    if (q === writtenQ.current) return;
    clearTimeout(writeTimer.current);
    writtenQ.current = q;
    setQuery(q);
  }, [q]);

  const dishOf = (capture: Capture) => getRecipe(capture.recipeId)?.title ?? capture.recipeTitle;
  const needle = query.trim().toLowerCase();
  const matches = needle
    ? captures.filter((c) => dishOf(c)?.toLowerCase().includes(needle))
    : captures;

  const scrollToCaptures = useRef(false);
  // Closing the photo leaves the page where it was. The router restores the scroll
  // itself, but after a reload it may not have a position saved and goes to the top.
  const scrollAtClose = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (!photo) return;
    return () => {
      scrollAtClose.current = window.scrollY;
    };
  }, [photo]);
  useEffect(() => {
    const top = scrollAtClose.current;
    scrollAtClose.current = null;
    // "See all cooks" scrolls to the results instead.
    if (photo || top === null || scrollToCaptures.current) return;
    // On the next frame, so it comes after the router's own scrolling.
    const frame = requestAnimationFrame(() => window.scrollTo({ top }));
    return () => cancelAnimationFrame(frame);
  }, [photo]);

  const capturesSection = useRef<HTMLElement>(null);
  // Runs once the full-screen photo has closed and the results are in place.
  useEffect(() => {
    if (!scrollToCaptures.current) return;
    scrollToCaptures.current = false;
    capturesSection.current?.scrollIntoView();
  }, [photo, q]);
  const seeAll = (dish: string) => {
    clearTimeout(writeTimer.current);
    setQuery(dish);
    if (q === dish && !photo) {
      capturesSection.current?.scrollIntoView();
      return;
    }
    scrollToCaptures.current = true;
    void navigate({ search: { q: dish }, resetScroll: false });
  };
  const seeAllOf = (capture: Capture) => {
    const dish = dishOf(capture);
    return dish ? () => seeAll(dish) : undefined;
  };

  // Cooks of deleted recipes still count.
  const totalCooks =
    recipes.reduce((sum, r) => sum + r.cookedTimes, 0) + captures.filter((c) => !c.recipeId).length;

  // Favourites = the cooks the user picked for the slideshow, newest first.
  const favourites = captures.filter((c) => c.featured);
  const [pickerOpen, setPickerOpen] = useState(false);

  // Counts on past the last photo (and below 0) instead of wrapping, so going from
  // the last photo to the first slides one step on, not back through all of them.
  const [position, setPosition] = useState(0);
  const total = favourites.length;
  const index = total > 0 ? wrap(position, total) : 0;
  const go = (n: number) => setPosition((current) => current + n);
  // Start over when photos are added or removed.
  const [lastTotal, setLastTotal] = useState(total);
  if (lastTotal !== total) {
    setLastTotal(total);
    setPosition(0);
  }
  // The photos repeat on both sides, far enough for the longest jump the dots can make.
  const reach = Math.max(total - 1, 0);
  const slidePositions = Array.from({ length: reach * 2 + 1 }, (_, i) => position - reach + i);

  // The stats need both lists, so nothing shows until both are in. Otherwise the
  // counts would tick up from 0 and the sections would push each other down.
  if (recipesQuery.isPending || cooksQuery.isPending) {
    return (
      <AppShell>
        {/* Centred on the screen like the sign-in check's spinner, which it follows on a reload. */}
        <div
          className="pointer-events-none fixed inset-x-0 top-0 h-screen grid place-items-center"
          role="status"
        >
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
          <span className="sr-only">Loading your journal</span>
        </div>
      </AppShell>
    );
  }

  // Only when there's nothing to show: a failed refresh keeps the loaded journal.
  const loadError =
    (!recipesQuery.data && recipesQuery.error) || (!cooksQuery.data && cooksQuery.error);
  if (loadError) {
    return (
      <AppShell>
        <div className="mx-auto w-full max-w-7xl px-4 pt-4 md:px-5 md:pt-6 lg:px-10 lg:pt-12">
          <p
            className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700"
            role="alert"
          >
            Couldn't load your journal: {loadError.message}
          </p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-7xl px-4 pt-4 md:px-5 md:pt-6 lg:px-10 lg:pt-12">
        <header className="mb-5 md:mb-10 lg:mb-16">
          <p className="text-[10px] md:text-[11px] uppercase tracking-[0.25em] text-muted-foreground mb-1 md:mb-2">
            Cook journal
          </p>
          <h1 className="font-display text-3xl md:text-4xl lg:text-6xl font-medium leading-[1.05] tracking-tight text-balance">
            Every plate, <span className="italic text-accent">remembered.</span>
          </h1>
        </header>

        {/* Stat strip */}
        <div className="grid grid-cols-2 gap-2 md:gap-3 mb-6 md:mb-10 lg:mb-14 max-w-xl">
          <StatTile big={recipes.length} label="recipes" />
          <StatTile big={totalCooks} label="total cooks" />
        </div>

        {/* Favourites slideshow: cooks the user picked */}
        {captures.length > 0 && (
          <section className="mb-8 md:mb-12 lg:mb-16">
            <div className="flex items-baseline justify-between gap-4 mb-3 md:mb-5">
              <h2 className="font-display text-xl md:text-2xl font-medium">Favourite cooks</h2>
              <div className="flex items-baseline gap-4">
                {total > 0 && (
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {index + 1} / {total}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="text-xs uppercase tracking-widest text-accent hover:underline flex items-center gap-1.5 self-center"
                >
                  <Pencil className="size-3" /> Edit slideshow
                </button>
              </div>
            </div>

            {total === 0 ? (
              <div className="rounded-2xl md:rounded-3xl border-2 border-dashed border-line bg-muted/50 px-5 py-8 md:px-6 md:py-12 flex flex-col items-center text-center gap-3">
                <Images className="size-7 text-muted-foreground" />
                <p className="text-sm text-muted-foreground max-w-sm">
                  Pick your favourite cooks to show here.
                </p>
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="h-10 px-5 rounded-xl bg-accent text-accent-foreground text-sm font-medium hover:opacity-90 transition-opacity"
                >
                  Choose photos
                </button>
              </div>
            ) : (
              <div className="relative rounded-2xl md:rounded-3xl overflow-hidden ring-1 ring-line bg-muted aspect-4/3">
                <div
                  key={total}
                  className="relative h-full transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{ transform: `translateX(${position * -100}%)` }}
                >
                  {slidePositions.map((p) => {
                    const f = favourites[wrap(p, total)];
                    return (
                      // Inert while off screen: focusing a hidden slide would make the
                      // browser scroll to it and throw the slideshow out of step.
                      <div
                        key={p}
                        inert={p !== position}
                        className="absolute inset-0"
                        style={{ left: `${p * 100}%`, width: "100%" }}
                      >
                        <Slide capture={f} recipe={getRecipe(f.recipeId)} />
                      </div>
                    );
                  })}
                </div>

                {total > 1 && (
                  <>
                    <button
                      onClick={(e) => {
                        e.preventDefault();
                        go(-1);
                      }}
                      aria-label="Previous"
                      className="absolute left-2 md:left-3 lg:left-5 top-1/2 -translate-y-1/2 size-8 md:size-10 lg:size-12 grid place-items-center rounded-full bg-bone/90 text-ink hover:bg-bone transition shadow-sm z-10"
                    >
                      <ChevronLeft className="size-4 md:size-5" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.preventDefault();
                        go(1);
                      }}
                      aria-label="Next"
                      className="absolute right-2 md:right-3 lg:right-5 top-1/2 -translate-y-1/2 size-8 md:size-10 lg:size-12 grid place-items-center rounded-full bg-bone/90 text-ink hover:bg-bone transition shadow-sm z-10"
                    >
                      <ChevronRight className="size-4 md:size-5" />
                    </button>

                    <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-1.5 z-10">
                      {favourites.map((f, i) => (
                        <button
                          key={f.id}
                          onClick={() => go(i - index)}
                          aria-label={`Go to ${i + 1}`}
                          className={`h-1.5 rounded-full transition-all ${
                            i === index ? "w-6 bg-bone" : "w-1.5 bg-bone/50 hover:bg-bone/80"
                          }`}
                        />
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            <SlideshowPicker
              captures={captures}
              getRecipe={getRecipe}
              open={pickerOpen}
              onOpenChange={setPickerOpen}
            />
          </section>
        )}

        {captures.length === 0 && (
          <section className="rounded-2xl md:rounded-3xl border-2 border-dashed border-line bg-muted/50 px-5 py-10 md:px-6 md:py-16 lg:py-24 flex flex-col items-center text-center gap-3">
            <Camera className="size-7 text-muted-foreground" />
            <p className="font-display text-2xl font-medium">No cooks logged yet</p>
            <p className="text-sm text-muted-foreground max-w-sm">
              Photos and captions from each time you cook a recipe will be collected here.
            </p>
          </section>
        )}

        {viewed && (
          <CaptureViewer
            capture={viewed}
            recipe={getRecipe(viewed.recipeId)}
            onSeeAll={seeAllOf(viewed)}
            onDelete={() => onDelete(viewed)}
            onClose={closePhoto}
          />
        )}

        <AlertDialog
          open={toDelete !== null}
          onOpenChange={(open) => {
            // Don't close while it's being deleted.
            if (deleteCook.isPending || open) return;
            setToDelete(null);
            deleteCook.reset();
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this cook?</AlertDialogTitle>
              <AlertDialogDescription>
                The photo and caption from this cook will be deleted. This can't be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            {deleteCook.error && (
              <p className="text-sm text-red-700 dark:text-red-400" role="alert">
                Couldn't delete this cook: {deleteCook.error.message}
              </p>
            )}
            <AlertDialogFooter>
              <AlertDialogCancel disabled={deleteCook.isPending}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                disabled={deleteCook.isPending}
                onClick={(event) => {
                  // Stay open until it's done, so a failure can be shown here.
                  event.preventDefault();
                  if (!toDelete) return;
                  deleteCook.mutate(toDelete, {
                    onSuccess: () => {
                      setToDelete(null);
                      deleteCook.reset();
                      if (photo === toDelete.id) closePhoto();
                    },
                  });
                }}
                className="bg-accent text-accent-foreground hover:bg-accent/90"
              >
                {deleteCook.isPending ? (
                  <>
                    <Loader2 className="size-4 animate-spin" /> Deleting
                  </>
                ) : (
                  "Delete"
                )}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Photo gallery — Pinterest-style masonry */}
        {captures.length > 0 && (
          // At least a screen tall while filtering, so the search bar doesn't move as
          // the results get shorter. The scroll margin clears the desktop top bar.
          <section
            ref={capturesSection}
            className={`scroll-mt-4 lg:scroll-mt-24 ${needle ? "min-h-svh" : ""}`}
          >
            <div className="flex items-center justify-between gap-4 md:gap-6 mb-4 md:mb-6">
              <h2 className="font-display text-xl md:text-2xl font-medium">Captures</h2>
              <label className="flex-1 min-w-0 max-w-xs flex items-center gap-2.5 h-9 md:h-10 pl-3.5 pr-1 bg-card rounded-full border border-line focus-within:border-ink/30 transition cursor-text">
                <Search className="size-3.5 text-muted-foreground shrink-0" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                  onKeyDown={(e) => e.key === "Escape" && search("")}
                  placeholder="Search by recipe"
                  aria-label="Search captures by recipe"
                  className="flex-1 min-w-0 h-full bg-transparent border-0 outline-none text-[13px] md:text-sm text-ink placeholder:text-muted-foreground"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => search("")}
                    className="size-7 grid place-items-center rounded-full text-muted-foreground hover:text-ink hover:bg-muted transition shrink-0"
                    aria-label="Clear search"
                  >
                    <X className="size-3.5 md:size-4" />
                  </button>
                )}
              </label>
            </div>
            {matches.length === 0 && (
              <p className="text-center py-14 md:py-24 text-muted-foreground text-sm">
                No recipes match.
              </p>
            )}
            {/* One layout per breakpoint, so the column count works with server rendering
              (no flash on load). Hidden layouts don't load their lazy images. */}
            <div className="md:hidden">
              <Masonry
                columns={2}
                captures={matches}
                getRecipe={getRecipe}
                seeAllOf={seeAllOf}
                onDelete={onDelete}
              />
            </div>
            <div className="hidden md:block lg:hidden">
              <Masonry
                columns={3}
                captures={matches}
                getRecipe={getRecipe}
                seeAllOf={seeAllOf}
                onDelete={onDelete}
              />
            </div>
            <div className="hidden lg:block">
              <Masonry
                columns={4}
                captures={matches}
                getRecipe={getRecipe}
                seeAllOf={seeAllOf}
                onDelete={onDelete}
              />
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
}

/** The remainder of n / total, but never negative: -1 of 3 is 2. */
function wrap(n: number, total: number) {
  return ((n % total) + total) % total;
}

/** One slideshow slide. Opens its photo full screen. */
function Slide({ capture: f, recipe }: { capture: Capture; recipe?: RecipeSummary }) {
  return (
    <Link
      to="/journal"
      from="/journal"
      search={(prev) => ({ ...prev, photo: f.id })}
      resetScroll={false}
      className="relative block size-full overflow-hidden"
    >
      <img src={f.image} alt={f.caption} className="size-full object-cover" />
      <div className="absolute inset-0 bg-linear-to-t from-ink/80 via-ink/10 to-transparent pointer-events-none" />
      <div className="absolute bottom-0 left-0 right-0 p-4 pb-6 md:p-6 lg:p-10 text-bone">
        <p className="text-[9px] md:text-[10px] uppercase tracking-[0.25em] text-bone/70 mb-1 md:mb-2">
          {formatCookDate(f.date)}
          {recipe && ` · cooked ${recipe.cookedTimes}×`}
        </p>
        <h3 className="font-display text-lg md:text-2xl lg:text-4xl font-medium leading-tight max-w-2xl text-balance">
          {recipe?.title ?? f.recipeTitle}
        </h3>
        {f.caption && (
          <p className="font-display italic text-bone/85 mt-1 md:mt-2 text-[13px] md:text-sm lg:text-base line-clamp-2">
            "{f.caption}"
          </p>
        )}
      </div>
    </Link>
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
  seeAllOf,
  onDelete,
}: {
  columns: number;
  captures: Capture[];
  getRecipe: (id: string | null) => RecipeSummary | undefined;
  /** What "See all cooks" does for a capture, if its dish is known. */
  seeAllOf: (capture: Capture) => (() => void) | undefined;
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
    <div className="flex items-start gap-2 md:gap-3 lg:gap-4">
      {cols.map((col, i) => (
        <div key={i} className="flex min-w-0 flex-1 flex-col gap-3 md:gap-4 lg:gap-5">
          {col.map((c) => (
            <CaptureTile
              key={c.id}
              capture={c}
              recipe={getRecipe(c.recipeId)}
              onSeeAll={seeAllOf(c)}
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
  onSeeAll,
  onDelete,
}: {
  capture: Capture;
  recipe?: RecipeSummary;
  onSeeAll?: () => void;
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
            {recipe?.title ?? c.recipeTitle ?? c.caption}
          </div>
        </div>
      </div>
      <figcaption className="px-1 pt-2">
        <p className="text-[10px] uppercase tracking-widest text-muted-foreground">
          {formatCookDate(c.date)}
        </p>
        {c.caption && (
          <p className="mt-0.5 line-clamp-2 wrap-break-word text-[13px] leading-snug font-display italic text-muted-foreground">
            {c.caption}
          </p>
        )}
      </figcaption>
    </>
  );

  return (
    <figure className="group relative min-w-0">
      {/* Outside the link, so using it doesn't open the photo. Always visible on touch screens. */}
      <CaptureMenu
        recipe={recipe}
        onSeeAll={onSeeAll}
        onDelete={onDelete}
        className="absolute top-2 right-2 z-10 size-8 grid place-items-center rounded-full bg-bone/90 text-ink shadow-sm hover:bg-bone hover:text-accent transition lg:opacity-0 lg:group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100"
      />
      <Link
        to="/journal"
        from="/journal"
        search={(prev) => ({ ...prev, photo: c.id })}
        resetScroll={false}
        className="block"
      >
        {inner}
      </Link>
    </figure>
  );
}

/** Approximate caption height, as a fraction of column width, for column balancing. */
const CAPTION_HEIGHT = 0.25;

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
    <div className="bg-card rounded-2xl ring-1 ring-line p-4 md:p-5">
      <div className="font-display text-3xl md:text-4xl lg:text-5xl font-medium leading-none">
        {big}
      </div>
      <div className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground mt-2 md:mt-3">
        {label}
      </div>
    </div>
  );
}
