import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { recipes, cookLog, stats } from "@/lib/recipes";
import { Flame, Search, Link as LinkIcon, ScanLine, ArrowUpRight, ArrowRight } from "lucide-react";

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
  const featured = recipes[0];
  const saved = recipes.slice(1, 4);
  const recent = cookLog.slice(0, 4);

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-[1280px] px-5 pt-6 lg:px-10 lg:pt-10">
        {/* ────────────────  HERO  ──────────────── */}
        <section className="relative rounded-3xl overflow-hidden ring-1 ring-line mb-16 lg:mb-24 aspect-[3/4] md:aspect-[16/10] lg:aspect-[21/10]">
          <img
            src={featured.image}
            alt={featured.title}
            className="absolute inset-0 size-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/30 to-ink/40" />

          {/* Top row: greeting + streak */}
          <div className="absolute top-5 left-5 right-5 lg:top-8 lg:left-10 lg:right-10 flex items-start justify-between gap-4 text-bone">
            <p className="text-[10px] uppercase tracking-[0.3em] text-bone/80">
              Good evening · Sunday
            </p>
            <div className="flex items-center gap-2 bg-bone/15 backdrop-blur-md px-3 py-1.5 rounded-full ring-1 ring-bone/25">
              <Flame className="size-3.5" />
              <span className="text-[11px] uppercase tracking-wider font-semibold whitespace-nowrap">
                {stats.streak} day streak
              </span>
            </div>
          </div>

          {/* Bottom: pick */}
          <div className="absolute bottom-0 left-0 right-0 p-6 lg:p-10 text-bone">
            <p className="text-[10px] uppercase tracking-[0.3em] text-bone/75 mb-3">
              Tonight's pick · {featured.category} · {featured.time}
            </p>
            <h1 className="font-display text-4xl md:text-5xl lg:text-7xl font-medium leading-[0.95] tracking-tight text-balance max-w-2xl mb-6">
              {featured.title}
            </h1>
            <Link
              to="/recipe/$id"
              params={{ id: featured.id }}
              className="inline-flex items-center gap-2 h-11 px-5 bg-bone text-ink rounded-full text-sm font-medium hover:bg-bone/90 transition"
            >
              Start cooking <ArrowUpRight className="size-4" />
            </Link>
          </div>
        </section>

        {/* ────────────────  01 — START A RECIPE  ──────────────── */}
        <section className="mb-20 lg:mb-28">
          <SectionHeader index="01" title="Start a recipe" caption="Three ways in" />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 lg:gap-6">
            <ActionCard
              to="/library"
              icon={<Search className="size-5" />}
              label="Search your library"
              desc="Browse saved recipes by name, ingredient, or category."
              cta="Open library"
            />
            <ActionCard
              to="/import"
              icon={<LinkIcon className="size-5" />}
              label="Import from a URL"
              desc="Paste any recipe link — we extract photo, ingredients, and steps."
              cta="Paste a link"
              accent
            />
            <ActionCard
              to="/scan"
              icon={<ScanLine className="size-5" />}
              label="Scan a recipe"
              desc="Snap a cookbook page or a screenshot to capture it instantly."
              cta="Open scanner"
            />
          </div>
        </section>

        {/* ────────────────  02 — CONTINUE COOKING  ──────────────── */}
        <section className="mb-20 lg:mb-28">
          <SectionHeader
            index="02"
            title="Saved for later"
            caption="Picked up where you left off"
            link={{ to: "/library", label: "All recipes" }}
          />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 lg:gap-8">
            {saved.map((r) => (
              <Link key={r.id} to="/recipe/$id" params={{ id: r.id }} className="group block">
                <div className="aspect-[4/5] rounded-2xl overflow-hidden bg-muted ring-1 ring-line mb-4">
                  <img
                    src={r.image}
                    alt={r.title}
                    loading="lazy"
                    className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                  />
                </div>
                <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-1">
                  {r.source} · {r.time}
                </p>
                <h3 className="font-display text-xl font-medium leading-tight group-hover:text-accent transition-colors text-balance">
                  {r.title}
                </h3>
              </Link>
            ))}
          </div>
        </section>

        {/* ────────────────  03 — JOURNAL  ──────────────── */}
        <section className="mb-24">
          <SectionHeader
            index="03"
            title="Your cook journal"
            caption="A quiet record of every plate"
            link={{ to: "/journal", label: "Open journal" }}
          />

          <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.2fr] gap-6 lg:gap-10">
            {/* Stats panel */}
            <div className="bg-card ring-1 ring-line rounded-3xl p-6 lg:p-10 flex flex-col justify-between min-h-[300px]">
              <div>
                <p className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground mb-4">
                  Lifetime
                </p>
                <div className="grid grid-cols-2 gap-6">
                  <div>
                    <div className="font-display text-5xl lg:text-6xl font-medium leading-none">
                      {stats.totalCooks}
                    </div>
                    <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground mt-3">
                      Total cooks
                    </div>
                  </div>
                  <div>
                    <div className="font-display text-5xl lg:text-6xl font-medium leading-none text-accent">
                      {stats.cookedThisMonth}
                    </div>
                    <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground mt-3">
                      This month
                    </div>
                  </div>
                </div>
              </div>
              <p className="font-display italic text-base lg:text-lg text-muted-foreground text-pretty mt-8">
                "{recent[0].caption}"
                <span className="block not-italic font-sans text-[10px] uppercase tracking-widest text-muted-foreground/70 mt-2">
                  — {recent[0].date}
                </span>
              </p>
            </div>

            {/* Recent grid */}
            <div className="grid grid-cols-2 gap-3 lg:gap-4">
              {recent.map((c) => (
                <Link
                  key={c.id}
                  to="/journal"
                  className="aspect-square rounded-2xl overflow-hidden bg-muted ring-1 ring-line group relative"
                >
                  <img
                    src={c.image}
                    alt={c.caption}
                    loading="lazy"
                    className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.05]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-ink/70 to-transparent opacity-0 group-hover:opacity-100 transition" />
                </Link>
              ))}
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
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
    <div className="flex items-end justify-between gap-6 mb-8 lg:mb-10 pb-5 border-b border-line">
      <div className="flex items-baseline gap-4 lg:gap-6 min-w-0">
        <span className="font-mono text-[11px] tracking-widest text-accent shrink-0">{index}</span>
        <div className="min-w-0">
          <h2 className="font-display text-3xl lg:text-5xl font-medium tracking-tight leading-none text-balance">
            {title}
          </h2>
          <p className="text-xs lg:text-sm text-muted-foreground mt-2">{caption}</p>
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
      className={`group relative flex flex-col justify-between gap-8 p-6 lg:p-7 rounded-2xl ring-1 transition min-h-[200px] ${
        accent ? "bg-ink text-bone ring-ink hover:bg-ink/90" : "bg-card ring-line hover:ring-ink/25"
      }`}
    >
      <div
        className={`size-10 rounded-xl grid place-items-center ${
          accent ? "bg-bone/10 text-bone" : "bg-accent-soft text-accent"
        }`}
      >
        {icon}
      </div>
      <div>
        <h3
          className={`font-display text-xl lg:text-2xl font-medium leading-tight mb-2 ${accent ? "text-bone" : ""}`}
        >
          {label}
        </h3>
        <p
          className={`text-sm leading-relaxed text-pretty mb-5 ${accent ? "text-bone/70" : "text-muted-foreground"}`}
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
