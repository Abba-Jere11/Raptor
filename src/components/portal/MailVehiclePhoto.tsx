"use client";

import Image from "next/image";
import { useState } from "react";

export function MailVehiclePhoto({
  src,
  alt,
  make,
  model,
  aspect = "standard",
}: {
  src: string | null;
  alt: string;
  make: string;
  model: string;
  aspect?: "standard" | "quotation";
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = src !== null && failedSrc === src;

  return (
    <div className={`relative overflow-hidden bg-canvas ${aspect === "quotation" ? "aspect-[2/1]" : "aspect-[16/7]"}`}>
      {src && !failed ? (
        <Image
          src={src}
          alt={alt}
          fill
          sizes="(min-width: 1280px) 640px, (min-width: 1024px) 50vw, 100vw"
          unoptimized
          onError={() => setFailedSrc(src)}
          className="object-cover"
        />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
          <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate">{make}</span>
          <span className="mt-1 font-display text-xl font-semibold tracking-tight text-charcoal">{model}</span>
          <span className="mt-2 text-xs text-slate">{failed ? "Photograph temporarily unavailable." : "No photograph available."}</span>
        </div>
      )}
    </div>
  );
}
