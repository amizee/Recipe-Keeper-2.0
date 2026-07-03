import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { recipes } from "@/lib/recipes";
import { Search } from "lucide-react";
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

const categories = ["All", "Mains", "Salads", "Bakes"];

function LibraryPage() {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("All");

  const filtered = useMemo(() => {
    return recipes.filter((r) => {
      const okCat = cat === "All" || r.category === cat;
      const okQ =
        !q ||
        r.title.toLowerCase().includes(q.toLowerCase()) ||
        r.ingredients.some((i) => i.name.toLowerCase().includes(q.toLowerCase()));
      return okCat && okQ;
    });
  }, [q, cat]);

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-[1280px] px-5 pt-6 lg:px-10 lg:pt-12">
        <header className="mb-8 lg:mb-12">
          <p className="text-[11px] uppercase tracking-[0.25em] text-muted-foreground mb-2">Your collection</p>
          <h1 className="font-display text-4xl lg:text-6xl font-medium tracking-tight">Library</h1>
        </header>

        <div className="flex flex-col lg:flex-row lg:items-center gap-4 mb-8">
          <div className="flex-1 flex items-center gap-3 h-14 pl-5 pr-3 bg-card rounded-2xl ring-1 ring-line focus-within:ring-ink/30 transition">
            <Search className="size-4 text-muted-foreground shrink-0" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by name or ingredient…"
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
                {c}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 lg:gap-8">
          {filtered.map((r) => (
            <Link
              key={r.id}
              to="/recipe/$id"
              params={{ id: r.id }}
              className="group block"
            >
              <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-muted ring-1 ring-line mb-4">
                <img
                  src={r.image}
                  alt={r.title}
                  loading="lazy"
                  className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                />
              </div>
              <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-1">
                {r.category} · {r.time}
              </p>
              <h3 className="font-display text-xl font-medium leading-tight group-hover:text-accent transition-colors text-balance">
                {r.title}
              </h3>
              <p className="text-xs text-muted-foreground mt-2">Cooked {r.cookedTimes}×</p>
            </Link>
          ))}
        </div>

        {filtered.length === 0 && (
          <div className="text-center py-24 text-muted-foreground text-sm">
            No recipes match. Try a different search.
          </div>
        )}
      </div>
    </AppShell>
  );
}
