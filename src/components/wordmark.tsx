/**
 * The Heirloom wordmark: "heirl", two gold rings for the "oo", then "m".
 * The rings are 1ex tall and sit on the baseline, so they line up with the
 * letters at any font size. Size it with a text-* class.
 */
export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`font-logo whitespace-nowrap leading-none ${className}`}>
      <span aria-hidden>
        heirl
        <img
          src="/logo-rings.svg"
          alt=""
          className="inline-block h-[1.03ex] w-auto align-baseline mx-[0.04em] translate-y-[0.015ex]"
        />
        m
      </span>
      <span className="sr-only">Heirloom</span>
    </span>
  );
}
