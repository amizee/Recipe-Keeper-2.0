import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Clock, Link as LinkIcon, Loader2, Sparkles, Users } from "lucide-react";

/**
 * Decorative hero for the welcome page: a looping, made-up demo of a recipe
 * link being typed, imported and saved. The card leans gently towards the
 * pointer on mouse and trackpad devices.
 *
 * Reduced-motion visitors see the finished card, still, with no tilt.
 */

type Phase = "typing" | "importing" | "card" | "saved";

const URL_TEXT = "a-food-blog.com/prawn-ramen";

const INGREDIENTS = [
  { qty: "200 g", name: "ramen noodles" },
  { qty: "8", name: "king prawns" },
  { qty: "2", name: "eggs, soft-boiled" },
  { qty: "100 g", name: "mangetout" },
  { qty: "1 tbsp", name: "black sesame seeds" },
];

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function ImportPreview() {
  const [phase, setPhase] = useState<Phase>("typing");
  const [typed, setTyped] = useState(0);
  const [cycle, setCycle] = useState(0);
  const tiltRef = useRef<HTMLDivElement>(null);

  // The demo timeline. Each loop bumps `cycle`, which runs it again.
  useEffect(() => {
    const timers: number[] = [];
    const at = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));

    if (reducedMotion()) {
      at(0, () => {
        setTyped(URL_TEXT.length);
        setPhase("saved");
      });
      return () => timers.forEach(clearTimeout);
    }

    at(0, () => {
      setTyped(0);
      setPhase("typing");
    });
    let t = 700;
    for (let i = 1; i <= URL_TEXT.length; i++) {
      // A little hesitation every few keys reads as a person typing.
      t += 38 + (i % 6 === 0 ? 90 : 0);
      at(t, () => setTyped(i));
    }
    at((t += 450), () => setPhase("importing"));
    at((t += 1200), () => setPhase("card"));
    at((t += 2000), () => setPhase("saved"));
    at((t += 4200), () => setCycle((c) => c + 1));

    return () => timers.forEach(clearTimeout);
  }, [cycle]);

  // Lean towards the pointer, anywhere on the page.
  useEffect(() => {
    const el = tiltRef.current;
    if (!el || reducedMotion() || !matchMedia("(pointer: fine)").matches) return;
    let frame = 0;
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        const x = (e.clientX - (r.left + r.width / 2)) / window.innerWidth;
        const y = (e.clientY - (r.top + r.height / 2)) / window.innerHeight;
        el.style.transform = `perspective(1400px) rotateY(${x * 10}deg) rotateX(${-y * 10}deg)`;
      });
    };
    window.addEventListener("pointermove", onMove);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  const showCard = phase === "card" || phase === "saved";

  return (
    <div aria-hidden className="relative mx-auto w-full max-w-sm md:max-w-md select-none">
      {/* Soft terracotta glow under the card */}
      <div className="absolute inset-8 -z-10 rounded-full bg-accent/25 blur-3xl" />

      <div
        ref={tiltRef}
        className="relative transition-transform duration-500 ease-out will-change-transform"
      >
        <div className="rounded-[28px] bg-card ring-1 ring-line shadow-2xl shadow-ink/10 p-3 md:p-4">
          {/* Address bar */}
          <div className="h-11 min-w-0 overflow-hidden rounded-full bg-muted flex items-center gap-2 pl-4 pr-1.5">
            <LinkIcon className="size-3.5 text-muted-foreground shrink-0" />
            <span className="flex-1 min-w-0 truncate text-[13px] text-foreground/80">
              {URL_TEXT.slice(0, typed)}
              {phase === "typing" && (
                <span className="inline-block w-px h-3.5 -mb-0.5 ml-px bg-ink animate-pulse" />
              )}
              {typed === 0 && <span className="text-muted-foreground">Paste a recipe link…</span>}
            </span>
            <span
              // Fixed widths, so the label changing never resizes the bar.
              className={`h-8 shrink-0 overflow-hidden whitespace-nowrap rounded-full text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-all duration-300 ${
                showCard ? "w-8 bg-accent text-accent-foreground" : "w-23 bg-ink text-bone"
              }`}
            >
              {phase === "typing" && "Import"}
              {phase === "importing" && (
                <>
                  <Loader2 className="size-3.5 animate-spin" /> Reading
                </>
              )}
              {showCard && <Check className="size-4" strokeWidth={2.5} />}
            </span>
          </div>

          {/* Recipe */}
          <div className="relative mt-3 md:mt-4 h-92 md:h-100 overflow-hidden rounded-[20px]">
            {/* Skeleton while there is nothing to show */}
            <div
              className={`absolute inset-0 p-1 transition-opacity duration-300 ${
                showCard ? "opacity-0" : "opacity-100"
              } ${phase === "importing" ? "animate-pulse" : ""}`}
            >
              <div className="h-32 md:h-36 rounded-2xl bg-muted" />
              <div className="mt-5 h-5 w-3/4 rounded-full bg-muted" />
              <div className="mt-3 h-3 w-1/2 rounded-full bg-muted" />
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="mt-4 h-3 rounded-full bg-muted" />
              ))}
            </div>

            <div className="absolute inset-0 p-1">
              <Reveal show={showCard} delay={0}>
                <Dish />
              </Reveal>
              <Reveal show={showCard} delay={120}>
                <p className="mt-4 font-display text-[1.4rem] md:text-2xl font-medium leading-tight">
                  Prawn ramen with jammy eggs
                </p>
              </Reveal>
              <Reveal show={showCard} delay={200}>
                <div className="mt-2 flex items-center gap-3 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="size-3" /> 30 min
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="size-3" /> Serves 2
                  </span>
                </div>
              </Reveal>
              <ul className="mt-3 md:mt-4">
                {INGREDIENTS.map((item, i) => (
                  <li key={item.name}>
                    <Reveal show={showCard} delay={300 + i * 90}>
                      <div className="flex items-baseline gap-3 py-1.5 md:py-2 border-t border-line text-[13px]">
                        <span className="w-14 shrink-0 font-medium tabular-nums">{item.qty}</span>
                        <span className="text-muted-foreground">{item.name}</span>
                      </div>
                    </Reveal>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* "Clutter removed" chip, floating off the left edge */}
        <Chip show={showCard} delay={700} className="top-[38%] -left-3 md:-left-10 rotate-[-4deg]">
          <Sparkles className="size-3.5 text-accent" />
          <span>
            <span className="line-through decoration-accent/60">ads, pop-ups, life story</span> gone
          </span>
        </Chip>

        {/* Saved toast, bottom right */}
        <Chip
          show={phase === "saved"}
          delay={0}
          className="-bottom-4 -right-2 md:-right-6 bg-ink! text-bone ring-ink!"
        >
          <span className="size-5 rounded-full bg-accent text-accent-foreground grid place-items-center">
            <Check className="size-3" strokeWidth={3} />
          </span>
          Saved to your library
        </Chip>
      </div>
    </div>
  );
}

/** The demo recipe's photo. Photo: Unsplash (photo-1569718212165-3a8278d5f624). */
function Dish() {
  return (
    <div className="h-32 md:h-36 rounded-2xl overflow-hidden bg-muted">
      <img
        src="/welcome/prawn-ramen.jpg"
        alt=""
        width={900}
        height={900}
        decoding="async"
        className="size-full object-cover object-[50%_45%]"
      />
    </div>
  );
}

function Reveal({ show, delay, children }: { show: boolean; delay: number; children: ReactNode }) {
  return (
    <div
      // Stagger only on the way in; everything leaves together.
      style={{ transitionDelay: show ? `${delay}ms` : "0ms" }}
      className={`transition-all duration-500 ease-out ${
        show ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2"
      }`}
    >
      {children}
    </div>
  );
}

function Chip({
  show,
  delay,
  className,
  children,
}: {
  show: boolean;
  delay: number;
  className: string;
  children: ReactNode;
}) {
  return (
    <div
      style={{ transitionDelay: show ? `${delay}ms` : "0ms" }}
      className={`absolute h-9 px-3.5 rounded-full bg-card ring-1 ring-line shadow-lg shadow-ink/10 text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap transition-all duration-500 ease-out ${
        show ? "opacity-100 scale-100" : "opacity-0 scale-90"
      } ${className}`}
    >
      {children}
    </div>
  );
}
