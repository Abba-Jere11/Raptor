import Image from "next/image";
import { BRAND_LOGOS } from "@/lib/brand";
import { cn } from "@/lib/cn";

/**
 * Official Raptors Auto Group logo (vector source in public/brand/source/RAG_logo.pdf).
 */
export function Wordmark({
  tone = "dark",
  subtitle = "Auto Group",
  stacked = false,
  bare = false,
  className,
}: {
  tone?: "dark" | "light";
  subtitle?: string;
  stacked?: boolean;
  bare?: boolean;
  className?: string;
}) {
  const onDark = tone === "light";
  const heightClass = stacked
    ? "h-36 md:h-40"
    : bare
      ? "h-12 md:h-14"
      : "h-14 md:h-16";

  return (
    <span
      className={cn(
        "inline-flex items-center justify-center leading-none",
        onDark && "rounded-panel",
        className,
      )}
      role="img"
      aria-label={`Raptors ${subtitle}`}
    >
      <Image
        src={onDark ? BRAND_LOGOS.onDark : BRAND_LOGOS.onLight}
        alt=""
        width={864}
        height={576}
        className={cn("w-auto object-contain", heightClass)}
        priority
      />
    </span>
  );
}
