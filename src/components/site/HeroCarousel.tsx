"use client";

import Image from "next/image";
import { useState } from "react";
import { PillButton } from "@/components/ui/Button";
import { routes } from "@/lib/routes";

const SLIDES = [
  {
    src: "/home/mnbv.jpg",
    alt: "Black luxury SUV in a warmly lit showroom",
    label: "Showroom",
  },
  {
    src: "/home/nb.jpg",
    alt: "Black luxury sports car in a modern glass showroom",
    label: "Sourcing",
  },
  {
    src: "/home/rr.jpg",
    alt: "Light leather seats in a luxury vehicle interior",
    label: "Interior",
  },
];

export function HeroCarousel() {
  const [activeIndex, setActiveIndex] = useState(0);

  return (
    <section aria-labelledby="hero-heading" className="relative isolate min-h-[580px] overflow-hidden bg-charcoal text-white md:min-h-[640px] lg:min-h-[480px]">
      <div className="absolute inset-0">
        {SLIDES.map((slide, index) => (
          <Image
            key={slide.src}
            src={slide.src}
            alt={index === activeIndex ? slide.alt : ""}
            aria-hidden={index !== activeIndex}
            fill
            preload={index === 0}
            sizes="100vw"
            className={`object-cover object-center transition-opacity duration-700 motion-reduce:transition-none ${index === activeIndex ? "opacity-100" : "opacity-0"}`}
          />
        ))}
      </div>
      <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/45 to-black/10" />
      <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-black/15 lg:hidden" />
      <div className="shell relative flex min-h-[580px] items-end pb-12 pt-28 md:min-h-[640px] md:pb-16 lg:min-h-[480px] lg:items-center lg:py-12">
        <div data-reveal className="max-w-xl">
          <span aria-hidden className="mb-5 block h-1 w-10 bg-crimson" />
          <p className="eyebrow text-white/75">Raptors Auto Group</p>
          <h1 id="hero-heading" className="display-xl mt-3 max-w-[11ch] font-serif font-medium text-white">
            A different standard of driving.
          </h1>
          <p className="mt-5 max-w-lg text-base leading-7 text-white/80 md:text-lg">
            Discover exceptional vehicles, carefully selected and sourced for those who appreciate more.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <PillButton href={routes.inventory} variant="primary" size="md">
              Explore Collection
            </PillButton>
            <PillButton href="#enquiry" variant="light" size="md">
              Enquire Now
            </PillButton>
          </div>
          <div role="group" aria-label="Hero photography" className="mt-7 flex items-center gap-4">
            {SLIDES.map((slide, index) => (
              <button
                key={slide.label}
                type="button"
                aria-label={`Show ${slide.label.toLowerCase()} photograph`}
                aria-pressed={index === activeIndex}
                onClick={() => setActiveIndex(index)}
                className="group flex items-center gap-2 rounded-sm py-1 font-mono text-xs focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
              >
                <span className={index === activeIndex ? "text-crimson" : "text-white/65 group-hover:text-white"}>
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span aria-hidden className={`h-px transition-all duration-300 ${index === activeIndex ? "w-7 bg-crimson" : "w-0 bg-white/70 group-hover:w-4"}`} />
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
