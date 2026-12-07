"use client";

import Link from "next/link";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { Drawer } from "./Drawer";
import { MenuIcon } from "./icons";
import { Wordmark } from "./Wordmark";

export type PortalNavItem = {
  label: string;
  href?: string;
  badge?: number;
  badgeLabel?: string;
  children?: PortalNavItem[];
  defaultOpen?: boolean;
  section?: string;
};

/**
 * Shared working layout for the Administrator and CEO portals: same palette and
 * components as the public site, denser (Part 1 §7). Items without href are not
 * part of this milestone and render as disabled.
 */
export function PortalShell({
  portal,
  sectionLabel,
  nav,
  active,
  title,
  actions,
  children,
}: {
  portal: "Administrator" | "CEO Portal";
  sectionLabel: string;
  nav: PortalNavItem[];
  active: string;
  title: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(
    () => new Set(nav.filter((item) => item.defaultOpen).map((item) => item.label)),
  );

  const renderItem = (item: PortalNavItem) => {
    if (item.children?.length) {
      const isExpanded = expanded.has(item.label);
      const childActive = item.children.some((child) => child.label === active);
      return (
        <li key={item.label}>
          <button
            type="button"
            onClick={() =>
              setExpanded((current) => {
                const next = new Set(current);
                if (next.has(item.label)) next.delete(item.label);
                else next.add(item.label);
                return next;
              })
            }
            aria-expanded={isExpanded}
            className={cn(
              "flex h-9 w-full items-center justify-between rounded-full px-3 text-sm font-medium",
              childActive ? "text-charcoal" : "text-charcoal hover:bg-platinum",
            )}
          >
            <span>{item.label}</span>
            <svg
              aria-hidden
              viewBox="0 0 16 16"
              className={cn("h-3.5 w-3.5 transition-transform", isExpanded && "rotate-180")}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M3.5 6l4.5 4 4.5-4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          {isExpanded && (
            <ul className="ml-3 mt-0.5 flex flex-col gap-0.5 border-l border-platinum pl-1">
              {item.children.map((child) => (
                <li key={child.label}>
                  {child.href ? (
                    <Link
                      href={child.href}
                      onClick={() => setOpen(false)}
                      aria-current={active === child.label ? "page" : undefined}
                      className={cn(
                        "flex h-8 items-center justify-between rounded-full px-3 text-sm",
                        active === child.label
                          ? "bg-charcoal text-white"
                          : "text-slate hover:bg-platinum hover:text-charcoal",
                      )}
                    >
                      <span>{child.label}</span>
                      {child.badge ? (
                        <span
                          className={cn(
                            "rounded-full px-2 text-xs font-bold",
                            active === child.label ? "bg-white text-charcoal" : "bg-crimson text-white",
                          )}
                        >
                          {child.badge}
                        </span>
                      ) : null}
                    </Link>
                  ) : (
                    <span className="flex h-8 items-center rounded-full px-3 text-sm text-slate" aria-disabled="true">
                      {child.label}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </li>
      );
    }

    return (
      <li key={item.label}>
        {item.href ? (
          <Link
            href={item.href}
            onClick={() => setOpen(false)}
            aria-current={active === item.label ? "page" : undefined}
            className={cn(
              "flex h-9 items-center justify-between rounded-full px-3 text-sm font-medium",
              active === item.label ? "bg-charcoal text-white" : "text-charcoal hover:bg-platinum",
            )}
          >
            {item.label}
            {item.badge ? (
              <span
                className={cn(
                  "rounded-full px-2 text-xs font-bold",
                  active === item.label ? "bg-white text-charcoal" : "bg-crimson text-white",
                )}
              >
                {item.badge}
              </span>
            ) : null}
          </Link>
        ) : (
          <span className="flex h-9 items-center rounded-full px-3 text-sm text-slate" aria-disabled="true">
            {item.label}
          </span>
        )}
      </li>
    );
  };

  const navList = (
    <nav aria-label={`${portal} navigation`}>
      <p className="eyebrow mb-2 px-3">{sectionLabel}</p>
      <ul className="flex flex-col gap-0.5">{nav.map((item) => renderItem(item))}</ul>
    </nav>
  );

  return (
    <div className="flex min-h-[calc(100dvh-30px)] bg-platinum/50">
      <aside className="hidden w-64 shrink-0 flex-col gap-6 border-r border-platinum bg-white px-3 py-5 lg:flex">
        <div className="px-3">
          <Wordmark subtitle={portal} />
        </div>
        {navList}
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-platinum bg-white/95 px-4 py-3 backdrop-blur md:px-8">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-silver lg:hidden"
            aria-label="Open navigation"
          >
            <MenuIcon />
          </button>
          <h1 className="min-w-0 flex-1 truncate font-display text-lg font-semibold md:text-xl">{title}</h1>
          <div className="flex shrink-0 items-center gap-2">{actions}</div>
        </header>
        <main className="px-4 py-6 md:px-8">{children}</main>
      </div>
      <Drawer open={open} onClose={() => setOpen(false)} title={portal} side="left">
        {navList}
      </Drawer>
    </div>
  );
}
