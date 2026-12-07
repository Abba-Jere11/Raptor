"use client";

import { useRef, useState } from "react";
import { cn } from "@/lib/cn";

export type VehicleSpecGroup = {
  id: string;
  title: string;
  rows: { label: string; value: string; mono?: boolean }[];
};

export function VehicleSpecTabs({ groups }: { groups: VehicleSpecGroup[] }) {
  const [activeId, setActiveId] = useState(groups[0]?.id ?? "");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const active = groups.find((group) => group.id === activeId) ?? groups[0];
  if (!active) return null;

  function onTabKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % groups.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + groups.length) % groups.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = groups.length - 1;
    else return;
    event.preventDefault();
    const group = groups[next];
    setActiveId(group.id);
    tabRefs.current[next]?.focus();
  }

  return (
    <section aria-labelledby="specs-heading">
      <p className="eyebrow">Specifications</p>
      <h2 id="specs-heading" className="mt-2 font-serif text-2xl font-semibold leading-tight tracking-tight md:text-3xl">
        The details.
      </h2>
      <div role="tablist" aria-label="Vehicle specifications" className="mt-4 flex overflow-x-auto border-b border-platinum">
        {groups.map((group, index) => {
          const selected = group.id === active.id;
          return (
            <button
              key={group.id}
              ref={(node) => {
                tabRefs.current[index] = node;
              }}
              type="button"
              role="tab"
              id={`vehicle-spec-tab-${group.id}`}
              aria-selected={selected}
              aria-controls={`vehicle-spec-panel-${group.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActiveId(group.id)}
              onKeyDown={(event) => onTabKeyDown(event, index)}
              className={cn(
                "min-h-9 shrink-0 border-b-2 px-3 text-xs font-semibold transition-colors first:pl-0",
                selected ? "border-crimson text-charcoal" : "border-transparent text-slate hover:text-charcoal",
              )}
            >
              {group.title}
            </button>
          );
        })}
      </div>
      <div
        role="tabpanel"
        id={`vehicle-spec-panel-${active.id}`}
        aria-labelledby={`vehicle-spec-tab-${active.id}`}
        tabIndex={0}
        className="mt-3 outline-offset-4"
      >
        <dl className="grid gap-x-6 md:grid-cols-2">
          {active.rows.map((row) => (
            <div key={row.label} className="grid min-h-9 grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] items-center gap-3 border-b border-platinum py-2">
              <dt className="text-xs text-slate">{row.label}</dt>
              <dd className={cn("text-right text-xs font-semibold text-charcoal", row.mono && "font-mono")}>{row.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
