"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { loadSavedVehicles } from "@/app/(public)/inventory/actions";
import { PillButton } from "@/components/ui/Button";
import { ContactBrandLockup } from "@/components/site/ContactBrandLockup";
import { Drawer } from "@/components/ui/Drawer";
import { HeartIcon, MenuIcon, WhatsAppIcon } from "@/components/ui/icons";
import { Wordmark } from "@/components/ui/Wordmark";
import { cn } from "@/lib/cn";
import { useFavourites } from "@/lib/favourites";
import { formatMoney } from "@/lib/format";
import type { CatalogVehicle } from "@/lib/public-catalog";
import { whatsappHref, type PublicChromeData, type PublicNavItem } from "@/lib/site-chrome";
import { routes } from "@/lib/routes";
import { emptyFilters, vehicleTitle } from "@/lib/inventory";
import { VehiclePhoto } from "@/components/inventory/VehiclePhoto";

function isActive(href: string, pathname: string) {
  return href === routes.home ? pathname === routes.home : pathname === href || pathname.startsWith(`${href}/`);
}

export function PublicHeader({ nav, whatsapp, phoneDisplay, phoneTel }: Pick<PublicChromeData, "nav" | "whatsapp" | "phoneDisplay" | "phoneTel">) {
  const pathname = usePathname();
  const [menu, setMenu] = useState(false);
  const [savedOpen, setSavedOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { ids } = useFavourites();
  const isHome = pathname === routes.home;
  const isInventory = pathname === routes.inventory;
  const isContact = pathname === routes.contact;
  const editorialChrome = isHome || isInventory;
  const inCollection = isActive(routes.inventory, pathname);
  const showExplore = !inCollection && !isHome;
  const homeNav: PublicNavItem[] = [
    { href: routes.home, label: "Home" },
    { href: routes.inventory, label: "Collection" },
    { href: `${routes.home}#sourcing`, label: "Sourcing" },
    nav.find((item) => item.href === routes.about) ?? { href: `${routes.home}#about`, label: "About" },
    ...nav.filter((item) => item.href === routes.contact),
  ];
  const navItems = editorialChrome || isContact ? homeNav : nav;

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 8);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className={cn("sticky top-0 z-40 border-b bg-white transition-colors duration-150", scrolled ? "border-platinum" : "border-transparent")}>
      <div className={cn("shell flex items-center gap-3 md:gap-4", isContact && "contact-shell", editorialChrome ? "h-[60px] md:h-16" : isContact ? "h-[60px] sm:h-[68px]" : "h-[72px]")}>
        <Link href={routes.home} className="shrink-0 rounded-md" aria-label="Raptors Auto Group, home">
          {isContact ? <ContactBrandLockup /> : <Wordmark bare className={editorialChrome ? "origin-left scale-[0.85]" : undefined} />}
        </Link>
        <nav aria-label="Main" className="mx-auto hidden lg:block">
          <ul className="flex items-center gap-8">
            {navItems.map((item) => (
              <li key={item.href}>
                <NavLink item={item} pathname={pathname} isHome={editorialChrome || isContact} />
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-1.5 lg:ml-0">
          {!editorialChrome && !isContact && (
            <PillButton href={`${routes.home}#enquiry`} variant="primary" size="sm" className="hidden md:inline-flex">
              Enquiry
            </PillButton>
          )}
          {isContact && (
            <a href={`tel:${phoneTel}`} className="hidden items-center gap-1.5 border-l border-[#c8102e] pl-3 text-[13px] font-semibold text-charcoal sm:inline-flex">
              <svg aria-hidden viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="currentColor">
                <path d="M5.2 2.5 8 2l1.2 3.2-1.8 1.5a12 12 0 0 0 5.9 5.9l1.5-1.8L18 12l-.5 2.8a2 2 0 0 1-2.2 1.6A14 14 0 0 1 3.6 4.7a2 2 0 0 1 1.6-2.2Z" />
              </svg>
              {phoneDisplay}
            </a>
          )}
          {!isContact && <button
            type="button"
            onClick={() => setSavedOpen(true)}
            className={cn(
              "relative flex h-10 items-center justify-center rounded-full text-charcoal hover:bg-platinum",
              editorialChrome ? "w-10 gap-2 px-2 md:w-auto md:px-3" : "w-10",
            )}
          >
            <HeartIcon />
            {editorialChrome && <span className="hidden text-sm font-medium md:inline">Saved ({ids.length})</span>}
            <span className="sr-only">Saved vehicles ({ids.length})</span>
            {ids.length > 0 && (
              <span aria-hidden className="absolute right-0 top-0 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-charcoal px-1 text-[0.625rem] font-bold text-white">
                {ids.length}
              </span>
            )}
          </button>}
          {whatsapp && !isContact && (
            <a
              href={whatsappHref(whatsapp)}
              className="hidden h-10 w-10 items-center justify-center rounded-full text-charcoal hover:bg-platinum sm:flex"
              aria-label="Chat on WhatsApp"
            >
              <WhatsAppIcon />
            </a>
          )}
          {editorialChrome && (
            <PillButton href={`${routes.home}#enquiry`} variant="primary" size="sm" className="hidden md:inline-flex">
              Enquire Now
            </PillButton>
          )}
          {isContact && (
            <PillButton href={routes.contact} variant="primary" size="sm" arrow={false}
              className="inline-flex h-[38px] px-4 text-xs">
              Contact Us
            </PillButton>
          )}
          {showExplore && !isContact && (
            <span className="ml-1 hidden md:block">
              <PillButton href={routes.inventory} variant="dark" size="sm">
                Explore Collection
              </PillButton>
            </span>
          )}
          <button
            type="button"
            className="flex h-10 w-10 items-center justify-center rounded-full text-charcoal hover:bg-platinum lg:hidden"
            onClick={() => setMenu(true)}
            aria-label="Open menu"
          >
            <MenuIcon />
          </button>
        </div>
      </div>
      <Drawer open={menu} onClose={() => setMenu(false)} title="Menu">
        <nav aria-label="Mobile" className="flex min-h-full flex-col">
          <ul className="flex flex-col">
            {navItems.map((item) => (
              <li key={item.href} className="border-b border-platinum">
                <Link
                  href={item.href}
                  onClick={() => setMenu(false)}
                  aria-current={isActive(item.href, pathname) ? "page" : undefined}
                  className="flex h-16 items-center font-display text-3xl font-semibold tracking-tight decoration-2 underline-offset-8 aria-[current=page]:underline"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-auto flex flex-col gap-3 pt-10">
            <PillButton href={`${routes.home}#enquiry`} variant="primary" size="lg" className="justify-between" onClick={() => setMenu(false)}>
              {editorialChrome ? "Enquire Now" : "Enquiry"}
            </PillButton>
            <PillButton href={routes.inventory} variant="primary" size="lg" className="justify-between" onClick={() => setMenu(false)}>
              Explore Collection
            </PillButton>
            {whatsapp && (
              <a href={whatsappHref(whatsapp)} className="flex h-14 items-center justify-center gap-2 rounded-full ring-1 ring-inset ring-charcoal font-display font-semibold">
                <WhatsAppIcon />
                Chat on WhatsApp
              </a>
            )}
          </div>
        </nav>
      </Drawer>
      <SavedDrawer open={savedOpen} onClose={() => setSavedOpen(false)} />
    </header>
  );
}

function NavLink({ item, pathname, isHome }: { item: PublicNavItem; pathname: string; isHome: boolean }) {
  const active = isActive(item.href, pathname);
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative inline-flex h-10 items-center text-[0.9375rem] font-medium text-charcoal transition-colors duration-150 hover:text-black",
        "after:absolute after:inset-x-0 after:bottom-1 after:mx-auto after:h-0.5 after:w-4 after:rounded-full after:transition-opacity after:duration-150",
        isHome ? "after:bg-crimson" : "after:bg-charcoal",
        active ? "after:opacity-100" : "after:opacity-0 hover:after:opacity-40",
      )}
    >
      {item.label}
    </Link>
  );
}

export function PublicFooter({
  footer,
  legalName,
  whatsapp,
  phoneDisplay,
  phoneTel,
  email,
  instagramUrl,
  websiteUrl,
  tagline,
}: Pick<PublicChromeData, "footer" | "legalName" | "whatsapp" | "phoneDisplay" | "phoneTel" | "businessAddress" | "email" | "instagramUrl" | "websiteUrl" | "tagline">) {
  const pathname = usePathname();
  const isHome = pathname === routes.home || pathname === routes.inventory || pathname === routes.contact;
  const company = footer.filter((item) => item.href !== routes.home && item.href !== routes.inventory);
  const homeCompany = [
    company.find((item) => item.href === routes.about) ?? { href: `${routes.home}#about`, label: "About" },
    ...company.filter((item) => item.href === routes.contact || item.href === routes.legal),
  ];
  return (
    <footer className={cn("border-t", isHome ? "border-white/10 bg-charcoal text-white" : "border-platinum bg-white")}>
      <div className={cn("shell grid gap-10 md:grid-cols-12", isHome ? "py-10 md:py-12" : "py-16 md:py-20")}>
        <div className={isHome ? "md:col-span-4" : "md:col-span-5"}>
          <Wordmark bare tone={isHome ? "light" : "dark"} />
          <p className={cn("mt-4 max-w-xs text-sm", isHome ? "text-white/65" : "text-slate")}>
            {tagline}
          </p>
          {isHome && whatsapp && (
            <a href={whatsappHref(whatsapp)} className="mt-4 inline-flex items-center gap-2 text-sm text-white/75 underline-offset-4 hover:text-white hover:underline">
              <WhatsAppIcon />
              Chat on WhatsApp
            </a>
          )}
          <address className={cn("mt-4 flex flex-col gap-1 text-sm not-italic", isHome ? "text-white/65" : "text-slate")}>
            <a href={`tel:${phoneTel}`} className={cn("w-fit hover:underline", isHome ? "hover:text-white" : "hover:text-charcoal")}>{phoneDisplay}</a>
            <a href={`mailto:${email}`} className={cn("w-fit hover:underline", isHome ? "hover:text-white" : "hover:text-charcoal")}>{email}</a>
            <a href={websiteUrl} className={cn("w-fit hover:underline", isHome ? "hover:text-white" : "hover:text-charcoal")}>raptorsag.com</a>
            <span className="whitespace-pre-line">Business Headquarters:Wisconsin</span>
            <span className="whitespace-pre-line">Operations: Seattle Washington</span>
          </address>
          <a
            href={instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Raptors Auto Group on Instagram"
            className={cn("mt-4 inline-flex w-fit items-center gap-2 text-sm transition-colors hover:underline", isHome ? "text-white/65 hover:text-white" : "text-slate hover:text-charcoal")}
          >
            <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-4 w-4">
              <rect x="3" y="3" width="18" height="18" rx="5" />
              <circle cx="12" cy="12" r="4" />
              <circle cx="18" cy="6" r="0.75" fill="currentColor" stroke="none" />
            </svg>
            Instagram
          </a>
        </div>
        <nav aria-label="Footer" className={cn("grid grid-cols-2 gap-8 sm:grid-cols-3", isHome ? "md:col-span-8 lg:grid-cols-4" : "md:col-span-7")}>
          <FooterColumn title="Collection" dark={isHome}>
            <FooterLink href={routes.inventory} dark={isHome}>All vehicles</FooterLink>
            <FooterLink href={`${routes.inventory}?availability=available`} dark={isHome}>Available now</FooterLink>
            <FooterLink href={`${routes.inventory}?saved=1`} dark={isHome}>Saved vehicles</FooterLink>
          </FooterColumn>
          {(isHome ? homeCompany : company).length > 0 && (
            <FooterColumn title="Company" dark={isHome}>
              {(isHome ? homeCompany : company).map((item) => (
                <FooterLink key={item.href} href={item.href} dark={isHome}>
                  {item.label}
                </FooterLink>
              ))}
            </FooterColumn>
          )}
          {isHome && (
            <FooterColumn title="Enquiries" dark>
              <FooterLink href={`${routes.home}#sourcing`} dark>Sourcing</FooterLink>
              <FooterLink href={`${routes.home}#enquiry`} dark>Enquiries</FooterLink>
            </FooterColumn>
          )}
          <FooterColumn title="Staff" dark={isHome}>
            <FooterLink href={routes.signIn} dark={isHome}>Staff sign in</FooterLink>
          </FooterColumn>
        </nav>
      </div>
      {isHome ? (
        <div className="shell flex flex-wrap justify-between gap-3 border-t border-white/10 py-5 text-xs text-white/55">
          <p>© {new Date().getFullYear()} {legalName ?? "Raptors Auto Group"}. All rights reserved.</p>
        </div>
      ) : (
        <div className="shell">
          <p className="border-t border-platinum py-6 text-sm text-slate">{legalName ?? "Raptors Auto Group"}</p>
        </div>
      )}
    </footer>
  );
}

function FooterColumn({ title, children, dark = false }: { title: string; children: React.ReactNode; dark?: boolean }) {
  return (
    <div>
      <p className={cn("font-display text-sm font-semibold", dark ? "text-white" : "text-charcoal")}>{title}</p>
      <ul className="mt-4 flex flex-col gap-3">{children}</ul>
    </div>
  );
}

function FooterLink({ href, children, dark = false }: { href: string; children: React.ReactNode; dark?: boolean }) {
  return (
    <li>
      <Link
        href={href}
        className={cn(
          "text-sm transition-colors duration-150 hover:underline underline-offset-4",
          dark ? "text-white/65 hover:text-white" : "text-slate hover:text-charcoal",
        )}
      >
        {children}
      </Link>
    </li>
  );
}

function SavedDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { ids } = useFavourites();
  const [rows, setRows] = useState<CatalogVehicle[] | null>(null);
  const key = ids.join(",");
  const visibleRows = ids.length === 0 ? [] : rows;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    if (ids.length === 0) return;
    loadSavedVehicles(ids, emptyFilters()).then((next) => {
      if (!cancelled) setRows(next);
    });
    return () => {
      cancelled = true;
    };
  }, [open, key, ids]);

  return (
    <Drawer open={open} onClose={onClose} title="Saved vehicles">
      {visibleRows === null && <p className="text-sm text-slate">Loading saved vehicles.</p>}
      {visibleRows && visibleRows.length === 0 && <p className="text-charcoal">You have not saved a vehicle on this device.</p>}
      {visibleRows && visibleRows.length > 0 && (
        <ul className="flex flex-col gap-4">
          {visibleRows.map((vehicle) => (
            <li key={vehicle.id}>
              <Link href={routes.vehicle(vehicle.slug)} onClick={onClose} className="group flex items-center gap-4 rounded-panel">
                <VehiclePhoto
                  mediaId={vehicle.coverId}
                  make={vehicle.make}
                  model=""
                  alt=""
                  sizes="112px"
                  placeholderSize="sm"
                  className="aspect-[4/3] w-28 shrink-0 rounded-xl"
                />
                <span className="min-w-0">
                  <span className="block font-display font-semibold group-hover:underline">{vehicleTitle(vehicle)}</span>
                  <span className="block text-sm text-slate tabular">
                    {vehicle.status === "sold" ? "Sold" : `${formatMoney({ cents: vehicle.price_cents, currency: "USD" })} USD`}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <PillButton href={routes.inventory} variant="secondary" className="mt-8" arrow={false}>
        View the collection
      </PillButton>
    </Drawer>
  );
}
