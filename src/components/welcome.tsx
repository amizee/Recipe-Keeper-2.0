import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight, BookOpen, Camera, Link as LinkIcon } from "lucide-react";
import { ImportPreview } from "@/components/import-preview";
import { ThemeToggle } from "@/lib/theme";
import { Wordmark } from "@/components/wordmark";

const FEATURES = [
  {
    icon: LinkIcon,
    title: "Import from any site",
    text: "Paste a recipe link and keep a clean copy.",
  },
  {
    icon: BookOpen,
    title: "One library",
    text: "Find all your recipes easily.",
  },
  {
    icon: Camera,
    title: "A journal of every plate",
    text: "Log a cook with a photo and a caption.",
  },
];

const ROTATING = ["recipe you love", "weeknight dinner", "family classic", "saved bake"];

/** What signed-out visitors see at "/". */
export function Welcome() {
  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <TopBar />

      <main className="flex-1">
        <Hero />

        {/* ────────────────  01 — FEATURES  ──────────────── */}
        <section className="mx-auto w-full max-w-7xl px-4 md:px-5 lg:px-10 pt-14 md:pt-20 lg:pt-28">
          <h2 className="font-display text-2xl md:text-3xl lg:text-5xl font-medium tracking-tight leading-none mb-5 md:mb-8 lg:mb-10 pb-3 md:pb-5 border-b border-line">
            Features
          </h2>
          <ul className="grid gap-3 sm:grid-cols-3 md:gap-4 lg:gap-6">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li
                key={title}
                className="rounded-2xl bg-card ring-1 ring-line p-5 md:p-6 flex flex-row sm:flex-col gap-4 sm:gap-6"
              >
                <div className="size-10 shrink-0 rounded-xl grid place-items-center bg-accent-soft text-accent">
                  <Icon className="size-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-lg md:text-xl font-medium leading-tight mb-1.5">
                    {title}
                  </h3>
                  <p className="text-[13px] md:text-sm leading-relaxed text-muted-foreground text-pretty">
                    {text}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="mt-16 md:mt-24 lg:mt-32 border-t border-line">
        <div className="mx-auto w-full max-w-7xl px-4 md:px-5 lg:px-10 py-6 md:py-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-muted-foreground">
          <p className="flex items-center gap-2">
            <Wordmark className="text-xl" />
          </p>
          <p>© {new Date().getFullYear()} Heirloom</p>
        </div>
      </footer>
    </div>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      {/* Faint dot grid that fades out towards the edges */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(var(--line)_1px,transparent_1px)] bg-size-[22px_22px] [mask-image:radial-gradient(ellipse_70%_60%_at_50%_40%,black,transparent)]"
      />

      <div className="relative mx-auto w-full max-w-7xl px-4 md:px-5 lg:px-10 pt-12 pb-6 md:pt-20 lg:pt-28 lg:pb-12 grid grid-cols-[minmax(0,1fr)] gap-14 lg:gap-10 lg:grid-cols-[1.1fr_1fr] items-center">
        <div className="max-w-xl">
          <p className="inline-flex items-center gap-2 h-7 px-3 rounded-full bg-card ring-1 ring-line text-xs font-medium text-muted-foreground">
            <span className="size-1.5 rounded-full bg-accent" />
            Your personal cookbook
          </p>

          {/* On phones the size scales so the widest rotating phrase ("weeknight dinner,",
              7.46em) always fits the screen; it never wraps. */}
          <h1
            aria-label="Every recipe you love, in one place."
            className="mt-5 md:mt-7 font-display text-[length:min(2.75rem,calc((100vw-2rem)/7.6))] md:text-6xl lg:text-[5.25rem] font-medium leading-[1.02] tracking-tight"
          >
            <span aria-hidden className="block">
              Every
            </span>
            <RotatingWords />
            <span aria-hidden className="block">
              in one place.
            </span>
          </h1>

          {/* One sentence per line from sm up, so the lines end evenly under the headline. */}
          <p className="mt-6 md:mt-8 max-w-xl text-[15px] md:text-lg lg:text-base xl:text-lg leading-relaxed text-muted-foreground text-pretty">
            <span className="sm:block">Save recipes from the web into your personal cookbook.</span>{" "}
            <span className="sm:block">
              Cook without the clutter and make every recipe your own.
            </span>
          </p>

          <Link
            to="/login"
            search={{ mode: "sign-up" }}
            className="mt-8 inline-flex items-center gap-3 h-13 pl-6 pr-2 bg-ink text-bone rounded-full text-sm font-medium shadow-sm shadow-ink/10 transition duration-200 ease-out hover:-translate-y-0.5 hover:shadow-lg hover:shadow-ink/20 active:translate-y-0 active:shadow-sm motion-reduce:transition-none motion-reduce:hover:translate-y-0"
          >
            Create account
            <span className="size-9 rounded-full bg-accent text-accent-foreground grid place-items-center">
              <ArrowRight className="size-4" />
            </span>
          </Link>
        </div>

        <ImportPreview />
      </div>
    </section>
  );
}

/**
 * The middle line of the headline: cycles through kinds of recipe, each one
 * sliding up with a hand-drawn underline. Still for reduced-motion visitors.
 */
function RotatingWords() {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % ROTATING.length), 2800);
    return () => window.clearInterval(id);
  }, []);

  return (
    <span aria-hidden className="block whitespace-nowrap my-[0.12em]">
      <span
        key={index}
        className="relative inline-block italic text-accent animate-in fade-in slide-in-from-bottom-4 duration-500 motion-reduce:animate-none"
      >
        {ROTATING[index]},
        <svg
          viewBox="0 0 200 12"
          preserveAspectRatio="none"
          className="absolute left-0 -bottom-[0.06em] w-[96%] h-[0.16em] overflow-visible"
        >
          <path
            d="M2 8.5 C 45 3, 110 2.5, 198 6.5"
            pathLength={1}
            className="fill-none stroke-accent/45 animate-draw-line motion-reduce:animate-none"
            strokeWidth={5}
            strokeLinecap="round"
          />
        </svg>
      </span>
    </span>
  );
}

function TopBar() {
  return (
    <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-md border-b border-line">
      <div className="mx-auto w-full max-w-7xl px-4 md:px-5 lg:px-10 h-14 md:h-16 flex items-center justify-between gap-3">
        <a
          href="#"
          className="flex items-center gap-2.5 shrink-0"
          aria-label="Heirloom, back to top"
        >
          <Wordmark className="text-[1.4rem] sm:text-[1.55rem] md:text-[1.75rem]" />
        </a>

        <div className="flex items-center gap-1 sm:gap-2">
          <ThemeToggle className="size-8 sm:size-9 grid place-items-center rounded-full text-muted-foreground hover:text-ink hover:bg-muted transition-colors" />
          <Link
            to="/login"
            className="flex h-8 sm:h-9 px-3 sm:px-4 rounded-full text-[13px] sm:text-sm font-medium items-center whitespace-nowrap ring-1 ring-line sm:ring-0 text-ink sm:text-muted-foreground hover:text-ink hover:bg-muted transition-colors"
          >
            Sign in
          </Link>
          <Link
            to="/login"
            search={{ mode: "sign-up" }}
            className="h-8 sm:h-9 px-3 sm:px-4 bg-ink text-bone rounded-full text-[13px] sm:text-sm font-medium flex items-center whitespace-nowrap hover:bg-ink/90 transition-colors"
          >
            Get started
          </Link>
        </div>
      </div>
    </header>
  );
}
