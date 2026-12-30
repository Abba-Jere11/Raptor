"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { SignOutButton } from "@/components/portal/SignOutButton";
import { CeoNotifications } from "@/components/portal/CeoNotifications";
import { MenuIcon } from "@/components/ui/icons";
import type { PortalNavItem } from "@/components/ui/PortalShell";
import type { StaffRole } from "@/lib/db/types";
import type { DashboardNotification } from "@/lib/ceo-notifications";
import { ROLE_LABEL } from "@/lib/permissions";
import { routes } from "@/lib/routes";

type Props = {
  title: string;
  description?: string;
  largeTitle?: boolean;
  active: string;
  nav: PortalNavItem[];
  role: StaffRole;
  name: string;
  email: string;
  dateLabel: string;
  notificationCount: number;
  notifications: DashboardNotification[];
  actions?: React.ReactNode;
  quotationDashboard?: boolean;
  children: React.ReactNode;
};

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toLocaleUpperCase() ?? "").join("");
}

function NavIcon({ label }: { label: string }) {
  const paths: Record<string, string> = {
    Home: "M3 10.5 12 3l9 7.5M5 9v11h14V9M9 20v-6h6v6",
    Approvals: "m5 12 4 4L19 6M4 3h16v18H4z",
    Enquiries: "M3 5h18v14H3zM3 6l9 7 9-7",
    Emails: "M3 5h18v14H3zM3 6l9 7 9-7",
    Orders: "M4 7h16l-1 14H5L4 7zM8 7V5a4 4 0 0 1 8 0v2",
    Payments: "M3 5h18v14H3zM3 9h18M7 15h4",
    Quotations: "M6 3h9l4 4v14H6zM15 3v5h4M9 12h7M9 16h7",
    Documents: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6",
    Customers: "M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM20 8v6M17 11h6",
    Vehicles: "M3 13l2-6h14l2 6v6h-3v-2H6v2H3zM5 13h14M7 16h.01M17 16h.01",
    Shipments: "M3 6h12v12H3zM15 10h4l3 3v5h-7zM7 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
    "Destinations & Rates": "M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0zM12 10a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
    "Fees & Pricing": "M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6",
    "Website Content": "M4 4h16v16H4zM8 8h8M8 12h8M8 16h5",
    "Email Templates": "M3 5h18v14H3zM3 6l9 7 9-7",
    "Staff & Roles": "M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM17 8h5M19.5 5.5v5",
    "Audit Log": "M4 4h16v16H4zM8 8h8M8 12h8M8 16h4",
  };
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[label] ?? paths.Enquiries} />
    </svg>
  );
}

export function CeoPortalFrame({
  title, description, largeTitle, active, nav, role, name, email, dateLabel, notificationCount, notifications,
  actions, quotationDashboard, children,
}: Props) {
  const activeLabel: Record<string, string> = {
    Quotes: "Quotations",
    "Destinations & rates": "Destinations & Rates",
    "Website content": "Website Content",
    "Email templates": "Email Templates",
    "Staff & roles": "Staff & Roles",
    "Audit log": "Audit Log",
    "All Inbox": "Enquiries",
  };
  const currentActive = activeLabel[active] ?? active;
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expanded, setExpanded] = useState(
    () => new Set(["Enquiries", ...nav.filter((item) => item.children?.some((child) => child.label === currentActive)).map((item) => item.label)]),
  );

  useEffect(() => {
    if (!mobileOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [mobileOpen]);

  const renderNav = (inDrawer = false) => {
    const groups = nav.reduce<Array<{ section: string; items: PortalNavItem[] }>>((result, item) => {
      const section = item.section ?? "Portal";
      const group = result.find((entry) => entry.section === section);
      if (group) group.items.push(item);
      else result.push({ section, items: [item] });
      return result;
    }, []);

    return (
      <nav aria-label="CEO Portal navigation" className="space-y-3">
        {groups.map((group) => (
          <section key={group.section}>
            <h2 className="mb-1 px-3 text-[9px] font-semibold uppercase tracking-[0.18em] text-white/40">{group.section}</h2>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const childActive = item.children?.some((child) => child.label === currentActive) ?? false;
                const selected = currentActive === item.label || childActive;
                const isOpen = expanded.has(item.label);
                return (
                  <li key={item.label}>
                    <div className={`group flex min-h-8 items-center rounded-md ${selected ? "bg-crimson shadow-sm" : "hover:bg-white/[0.05]"}`}>
                      {item.children?.length ? (
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => setExpanded((current) => {
                            const next = new Set(current);
                            if (next.has(item.label)) next.delete(item.label);
                            else next.add(item.label);
                            return next;
                          })}
                          className={`flex min-w-0 flex-1 items-center gap-2.5 px-3 py-1.5 text-left text-[13px] ${selected ? "font-semibold text-white" : "text-white/70 hover:text-white"}`}
                          title={item.badge ? `${item.badge} ${item.badgeLabel ?? "items requiring attention"}` : undefined}
                        >
                          <span className={selected ? "text-white" : "text-white/45"}><NavIcon label={item.label} /></span>
                          <span className="min-w-0 flex-1 truncate">{item.label}</span>
                          {item.badge !== undefined && item.badge > 0 && (
                            <span className={`min-w-5 rounded-full px-1.5 py-0.5 text-center text-[10px] font-bold tabular-nums ${selected ? "bg-white text-crimson" : "border border-white/10 bg-white/[0.08] text-white/75"}`}>
                              {item.badge > 99 ? "99+" : item.badge}
                            </span>
                          )}
                          <svg aria-hidden viewBox="0 0 16 16" className={`h-3.5 w-3.5 shrink-0 text-white/55 transition-transform ${isOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.8">
                            <path d="m3 6 5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </button>
                      ) : item.href ? (
                        <Link
                          href={item.href}
                          onClick={() => inDrawer && setMobileOpen(false)}
                          aria-current={currentActive === item.label ? "page" : undefined}
                          className={`flex min-w-0 flex-1 items-center gap-2.5 px-3 py-1.5 text-[13px] ${selected ? "font-semibold text-white" : "text-white/70 hover:text-white"}`}
                          title={item.badge ? `${item.badge} ${item.badgeLabel ?? "items requiring attention"}` : undefined}
                        >
                          <span className={selected ? "text-white" : "text-white/45"}><NavIcon label={item.label} /></span>
                          <span className="min-w-0 flex-1 truncate">{item.label}</span>
                          {item.badge !== undefined && item.badge > 0 && (
                            <span className={`min-w-5 rounded-full px-1.5 py-0.5 text-center text-[10px] font-bold tabular-nums ${selected ? "bg-white text-crimson" : "border border-white/10 bg-white/[0.08] text-white/75"}`}>
                              {item.badge > 99 ? "99+" : item.badge}
                            </span>
                          )}
                        </Link>
                      ) : (
                        <span className="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-1.5 text-[13px] text-white/35" aria-disabled="true" title="This section is not available yet">
                          <span className="text-white/30"><NavIcon label={item.label} /></span>
                          <span className="min-w-0 flex-1 truncate">{item.label}</span>
                          <svg aria-hidden viewBox="0 0 16 16" className="h-3 w-3 shrink-0 text-white/30" fill="none" stroke="currentColor" strokeWidth="1.3">
                            <rect x="3" y="7" width="10" height="7" rx="1" />
                            <path d="M5 7V5a3 3 0 0 1 6 0v2" />
                          </svg>
                        </span>
                      )}
                    </div>
                    {item.children?.length && isOpen ? (
                        <ul className="ml-5 mt-1 space-y-0.5 border-l border-white/10 pl-2">
                        {item.children.map((child) => (
                          <li key={child.label}>
                            {child.href ? (
                              <Link
                                href={child.href}
                                onClick={() => inDrawer && setMobileOpen(false)}
                                aria-current={currentActive === child.label ? "page" : undefined}
                                className={`block rounded px-2.5 py-1.5 text-xs ${currentActive === child.label ? "border-l-2 border-crimson bg-white/[0.07] font-semibold text-white" : "text-white/55 hover:bg-white/[0.04] hover:text-white"}`}
                                title={child.badge ? `${child.badge} ${child.badgeLabel ?? "items requiring attention"}` : undefined}
                              >
                                <span className="flex items-center justify-between gap-2">
                                  <span className="min-w-0 truncate">{child.label}</span>
                                  {child.badge !== undefined && child.badge > 0 && (
                                    <span className="min-w-4 rounded-full border border-white/10 bg-white/[0.08] px-1 text-center text-[9px] font-bold tabular-nums text-white/70">
                                      {child.badge > 99 ? "99+" : child.badge}
                                    </span>
                                  )}
                                </span>
                              </Link>
                            ) : <span className="block px-2.5 py-2 text-xs text-white/35" aria-disabled="true">{child.label}</span>}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </nav>
    );
  };

  const sidebar = (inDrawer = false) => (
    <div className="flex h-full min-h-0 flex-col bg-charcoal text-white">
      <div className="border-b border-white/10 px-5 pb-2 pt-3">
        <Link href={routes.ceo.home} className="flex items-center gap-2.5" onClick={() => inDrawer && setMobileOpen(false)}>
          <Image src="/brand/emblem-dark.png" alt="" width={100} height={75} className="h-9 w-11 object-contain" priority />
          <span className="leading-none">
            <span className="block font-serif text-[15px] font-bold tracking-wide text-white">RAPTORS</span>
            <span className="mt-1 block font-serif text-[9px] tracking-[0.16em] text-white/85">AUTO GROUP</span>
          </span>
        </Link>
        <p className="mt-2 border-t border-crimson/70 pt-1.5 text-[9px] uppercase tracking-[0.16em] text-white/45">Executive Portal</p>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4">{renderNav(inDrawer)}</div>
      <div className="border-t border-white/10 px-3 py-2">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/10 text-xs font-semibold text-white">{initials(name)}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-semibold text-white">{name}</span>
            <span className="block text-[10px] text-white/45">{ROLE_LABEL[role]}</span>
          </span>
          <SignOutButton />
        </div>
      </div>
    </div>
  );

  return (
    <div className={`min-h-screen text-charcoal lg:flex ${quotationDashboard ? "bg-[#f7f8fa]" : "bg-[#f3f4f5]"}`}>
      <aside className="sticky top-0 hidden h-screen w-[252px] shrink-0 lg:block">{sidebar()}</aside>
      <div className="min-w-0 flex-1">
        <header className={`sticky top-0 z-30 border-b border-[#e1e3e5] bg-white/95 backdrop-blur ${quotationDashboard ? "min-h-[50px]" : ""}`}>
          <div className={`flex items-center gap-3 px-4 sm:px-6 ${quotationDashboard ? "min-h-[50px]" : `lg:px-8 ${largeTitle ? "min-h-[104px] py-3" : "min-h-[72px]"}`}`}>
            <button type="button" onClick={() => setMobileOpen(true)} aria-label="Open CEO navigation" className="grid h-9 w-9 place-items-center rounded-md border border-[#d9dcdf] lg:hidden">
              <MenuIcon />
            </button>
            {quotationDashboard ? (
              <form action={routes.ceo.mail} role="search" className="flex h-9 min-w-0 flex-1 items-center rounded-full border border-[#dfe2e7] bg-[#edeef1] px-4 sm:max-w-[720px]">
                <label htmlFor="quotation-mail-search" className="sr-only">Search emails and enquiries</label>
                <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-charcoal" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                  <circle cx="10.8" cy="10.8" r="6.8" />
                  <path d="m16 16 5 5" />
                </svg>
                <input id="quotation-mail-search" name="q" maxLength={200} placeholder="Search emails, enquiries..." className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm outline-none placeholder:text-charcoal/80" />
              </form>
            ) : (
              <>
                <div className="min-w-0 flex-1">
                  <h1 className={`truncate ${largeTitle ? "font-serif text-3xl font-semibold leading-tight sm:text-4xl" : "font-display text-lg font-semibold sm:text-xl"}`}>{title}</h1>
                  {description && <p className="hidden truncate text-xs text-slate sm:block">{description}</p>}
                </div>
                {actions && <div className="shrink-0">{actions}</div>}
                <div className="hidden items-center gap-2 text-xs text-slate md:flex">
                  <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <rect x="3" y="4" width="14" height="13" rx="1.5" />
                    <path d="M6 2v4M14 2v4M3 8h14" />
                  </svg>
                  <time>{dateLabel}</time>
                </div>
              </>
            )}
            <CeoNotifications notifications={notifications} unreadCount={notificationCount} />
            <details className="relative">
              <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md p-1.5 hover:bg-[#f4f5f6] [&::-webkit-details-marker]:hidden">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-charcoal text-[10px] font-semibold text-white">{initials(name)}</span>
                <span className="hidden max-w-36 sm:block">
                  <span className="block truncate text-xs font-semibold">{name}</span>
                  <span className="block text-[10px] text-slate">{ROLE_LABEL[role]}</span>
                </span>
                <span aria-hidden className="text-xs text-slate">⌄</span>
              </summary>
              <div className="absolute right-0 top-full z-40 mt-2 w-56 rounded-md border border-[#e1e3e5] bg-white p-3 shadow-lg">
                <p className="truncate text-sm font-semibold">{name}</p>
                <p className="text-xs text-slate">{ROLE_LABEL[role]}</p>
                <p className="mt-1 truncate text-[11px] text-slate">{email}</p>
                <div className="mt-3 border-t border-[#e1e3e5] pt-3"><SignOutButton /></div>
              </div>
            </details>
          </div>
          {!quotationDashboard && <div className="px-4 pb-2 text-[11px] text-slate md:hidden">{dateLabel}</div>}
        </header>
        <main className={quotationDashboard ? "px-4 py-2 sm:px-6 lg:px-6 lg:py-2" : "px-4 py-5 sm:px-6 lg:px-8 lg:py-7"}>{children}</main>
      </div>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button type="button" aria-label="Close CEO navigation" onClick={() => setMobileOpen(false)} className="absolute inset-0 bg-black/55" />
          <aside role="dialog" aria-modal="true" aria-label="CEO Portal navigation" className="relative h-full w-[min(88vw,320px)] shadow-xl">{sidebar(true)}</aside>
        </div>
      )}
    </div>
  );
}
