"use client";

import { useState } from "react";
import type { VehicleFeatureGroup } from "@/lib/vehicle-details";

const INITIAL_FEATURE_COUNT = 8;

export function VehicleFeatureList({ groups, className }: { groups: VehicleFeatureGroup[]; className?: string }) {
  const [expanded, setExpanded] = useState(false);
  const allFeatures = groups.flatMap((group) => group.features.map((feature) => ({ group: group.label, feature })));
  if (allFeatures.length === 0) return null;
  const visible = expanded ? allFeatures : allFeatures.slice(0, INITIAL_FEATURE_COUNT);

  return (
    <section aria-labelledby="features-heading" className={className}>
      <div className="flex items-end justify-between gap-4 border-b border-platinum pb-3">
        <div>
          <p className="eyebrow">Equipment</p>
          <h2 id="features-heading" className="mt-2 font-serif text-2xl font-semibold leading-tight tracking-tight">Key features</h2>
        </div>
        {allFeatures.length > INITIAL_FEATURE_COUNT && (
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls="vehicle-feature-groups"
            onClick={() => setExpanded((value) => !value)}
            className="mb-1 shrink-0 text-xs font-semibold text-crimson underline-offset-4 hover:underline"
          >
            {expanded ? "Show less" : "Show all"}
          </button>
        )}
      </div>
      <ul
        id="vehicle-feature-groups"
        className="mt-3 grid grid-cols-2 divide-x divide-y divide-platinum border-y border-platinum sm:grid-cols-4 sm:divide-y-0 lg:grid-cols-6"
      >
        {visible.map(({ group, feature }) => (
          <li key={`${group}-${feature}`} className="flex min-h-[76px] min-w-0 flex-col items-center justify-center px-2 py-2 text-center">
            <FeatureIcon category={group} />
            <span className="mt-2 line-clamp-2 text-[0.7rem] font-medium leading-4 text-charcoal">{feature}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function FeatureIcon({ category }: { category: string }) {
  const icon = category.startsWith("Performance") ? (
    <><path d="M3 10a5 5 0 1110 0" /><path d="M8 8l2-2M3 13h10" /></>
  ) : category.startsWith("Chassis") ? (
    <><circle cx="8" cy="8" r="5.5" /><path d="M8 2.5v3M8 10.5v3M2.5 8h3M10.5 8h3" /></>
  ) : category === "Exterior" ? (
    <><path d="M8 1.8 14.2 8 8 14.2 1.8 8 8 1.8z" /><path d="M5.5 8h5" /></>
  ) : category === "Interior" ? (
    <><path d="M5 3.5v4a2 2 0 002 2h3.5a1.5 1.5 0 011.5 1.5V13" /><path d="M4 13h9M5 3.5h2.5" /></>
  ) : category.startsWith("Comfort") ? (
    <><path d="M8 1.5v13M2.4 4.2l11.2 6.5M13.6 4.2 2.4 10.7" /><circle cx="8" cy="8" r="2" /></>
  ) : (
    <><path d="m8 1.7 1.8 4.5 4.8.3-3.7 3.1 1.2 4.7L8 11.7l-4.1 2.6 1.2-4.7-3.7-3.1 4.8-.3L8 1.7z" /></>
  );

  return (
    <svg viewBox="0 0 16 16" aria-hidden className="h-5 w-5 shrink-0 text-charcoal" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
      {icon}
    </svg>
  );
}
