import { useState } from "react";
import { UtensilsCrossed } from "lucide-react";

/**
 * A recipe photo, or a plain placeholder when there is none or it fails to load.
 * Imported recipes link to the source site's image, which can move or disappear.
 */
export function RecipeImage({
  src,
  alt,
  className = "",
  loading = "lazy",
}: {
  src: string | null;
  alt: string;
  className?: string;
  loading?: "lazy" | "eager";
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (!src || failedSrc === src) {
    return (
      <div className="size-full grid place-items-center bg-muted text-muted-foreground/50">
        <UtensilsCrossed className="size-8" aria-hidden />
        <span className="sr-only">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      // Some recipe sites block images requested from other websites.
      referrerPolicy="no-referrer"
      onError={() => setFailedSrc(src)}
      className={`size-full object-cover ${className}`}
    />
  );
}
