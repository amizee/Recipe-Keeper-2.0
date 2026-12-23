import { Link } from "@tanstack/react-router";
import { BookOpen, Camera, Link as LinkIcon } from "lucide-react";

const FEATURES = [
  { icon: LinkIcon, title: "Import", text: "Paste a recipe link and keep a clean copy." },
  { icon: BookOpen, title: "Library", text: "All your recipes, searchable in one place." },
  { icon: Camera, title: "Journal", text: "Remember every plate you've cooked." },
];

/** What signed-out visitors see at "/". */
export function Welcome() {
  return (
    <main className="min-h-screen flex flex-col bg-background text-foreground">
      <header className="mx-auto w-full max-w-5xl px-5 lg:px-10 h-14 md:h-16 flex items-center justify-between">
        <span className="font-display text-xl md:text-2xl font-medium tracking-tight">
          Recipe Cooker
        </span>
        <Link
          to="/login"
          className="text-sm font-medium text-muted-foreground hover:text-ink transition-colors"
        >
          Sign in
        </Link>
      </header>

      <section className="flex-1 mx-auto w-full max-w-5xl px-5 lg:px-10 py-10 md:py-16 lg:py-24 flex flex-col justify-center">
        <h1 className="font-display text-4xl md:text-5xl lg:text-7xl font-medium leading-[1.05] tracking-tight max-w-3xl text-balance">
          Your recipes, <span className="italic text-accent">all in one kitchen.</span>
        </h1>
        <p className="mt-4 md:mt-5 text-[15px] md:text-base lg:text-lg text-muted-foreground max-w-xl">
          Import recipes from any site, scale them to your table, and keep a journal of what you
          cook.
        </p>

        <div className="mt-7 md:mt-10 flex flex-wrap gap-3">
          <Link
            to="/login"
            search={{ mode: "sign-up" }}
            className="h-12 px-7 rounded-full bg-ink text-bone text-sm font-medium inline-flex items-center hover:bg-ink/90 transition-colors"
          >
            Create account
          </Link>
          <Link
            to="/login"
            className="h-12 px-7 rounded-full ring-1 ring-line bg-card text-sm font-medium inline-flex items-center hover:ring-ink/25 transition"
          >
            Sign in
          </Link>
        </div>

        <ul className="mt-10 md:mt-16 lg:mt-24 grid gap-4 md:gap-6 sm:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <li key={title} className="border-t border-line pt-4 md:pt-5">
              <Icon className="size-5 text-accent mb-2 md:mb-3" />
              <p className="font-medium">{title}</p>
              <p className="text-sm text-muted-foreground mt-1">{text}</p>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
