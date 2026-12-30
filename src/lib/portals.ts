import type { PortalNavItem } from "@/components/ui/PortalShell";
import type { StaffRole } from "@/lib/db/types";
import { routes } from "@/lib/routes";

export const ADMIN_NAV: PortalNavItem[] = [
  { label: "Today", href: routes.admin.today },
  { label: "Vehicle records", href: routes.admin.vehicles },
  { label: "Photos & documents", href: routes.admin.media },
  { label: "Shipments", href: routes.admin.shipments },
  { label: "Destinations", href: routes.admin.destinations },
  { label: "Reference data", href: routes.admin.references },
  { label: "Staff accounts", href: routes.admin.staff },
  { label: "Roles & permissions", href: `${routes.admin.staff}#permissions` },
  { label: "Approved corrections" },
  { label: "Website structure", href: routes.admin.website },
  { label: "Integrations" },
  { label: "System settings" },
  { label: "Security" },
  { label: "Data tools" },
  { label: "System health" },
  { label: "Audit log" },
];

export const CEO_NAV: PortalNavItem[] = [
  { section: "Home", label: "Home", href: routes.ceo.home },
  { section: "Management", label: "Approvals", href: routes.ceo.approvals },
  {
    section: "Inbox",
    label: "Enquiries",
    children: [
      { label: "General Enquiries", href: `${routes.ceo.enquiries}?category=general` },
      { label: "Vehicle Enquiries", href: `${routes.ceo.enquiries}?category=vehicle` },
      { label: "Vehicle Sourcing Requests", href: `${routes.ceo.enquiries}?category=sourcing` },
      { label: "Quote Requests", href: `${routes.ceo.enquiries}?category=quote` },
    ],
  },
  { section: "Inbox", label: "Emails", href: routes.ceo.mail },
  { section: "Inbox", label: "Orders", href: routes.ceo.orders },
  { section: "Inbox", label: "Payments", href: routes.ceo.payments },
  { section: "Business", label: "Quotations", href: routes.ceo.quotes },
  {
    section: "Business",
    label: "Documents",
    children: [
      { label: "Documents Overview", href: routes.ceo.documents },
      { label: "All Documents", href: routes.ceo.documentsLibrary },
      { label: "Commercial Documents", href: `${routes.ceo.documentsLibrary}?category=commercial` },
      { label: "Vehicle Documents", href: `${routes.ceo.documentsLibrary}?category=vehicle` },
      { label: "Shipping & Export", href: `${routes.ceo.documentsLibrary}?category=shipping` },
      { label: "Customer Documents", href: `${routes.ceo.documentsLibrary}?category=customer` },
      { label: "Acquisition & Supplier Documents", href: `${routes.ceo.documentsLibrary}?category=acquisition` },
      { label: "General Business Documents", href: `${routes.ceo.documentsLibrary}?category=general` },
      { label: "Letters", href: `${routes.ceo.documentsLibrary}?category=letters` },
      { label: "Templates", href: routes.ceo.documentTemplates },
      { label: "Document Settings", href: routes.ceo.documentSettings },
    ],
  },
  { section: "Business", label: "Customers" },
  { section: "Business", label: "Vehicles", href: routes.ceo.vehicles },
  { section: "Business", label: "Shipments", href: routes.ceo.shipments },
  { section: "Configuration", label: "Destinations & Rates", href: routes.ceo.destinations },
  { section: "Configuration", label: "Fees & Pricing" },
  { section: "Configuration", label: "Website Content", href: routes.ceo.website },
  { section: "Configuration", label: "Email Templates", href: routes.ceo.templates },
  { section: "Administration", label: "Staff & Roles", href: routes.ceo.staff },
  { section: "Administration", label: "Audit Log", href: routes.ceo.audit },
];

const CEO_ONLY = new Set(["Approvals", "Staff & Roles", "Audit Log", "Website Content", "Emails", "Documents"]);
const SALES_HIDDEN = new Set([...CEO_ONLY, "Payments", "Fees & Pricing"]);
const FINANCE_HIDDEN = new Set([...CEO_ONLY, "Website Content"]);

export type CeoBadgeCounts = Partial<Record<
  | "Approvals"
  | "Enquiries"
  | "General Enquiries"
  | "Vehicle Enquiries"
  | "Vehicle Sourcing Requests"
  | "Quote Requests"
  | "Orders"
  | "Payments"
  | "Quotations"
  | "Shipments",
  number
>>;

const BADGE_LABELS: Record<keyof CeoBadgeCounts, string> = {
  Approvals: "pending approvals",
  Enquiries: "unanswered enquiries",
  "General Enquiries": "awaiting response",
  "Vehicle Enquiries": "awaiting response",
  "Vehicle Sourcing Requests": "requests requiring attention",
  "Quote Requests": "awaiting response",
  Orders: "active orders",
  Payments: "orders with outstanding balances",
  Quotations: "quotations requiring attention",
  Shipments: "shipments requiring attention",
};

/** Sales and Finance can open the CEO portal; items outside their role stay disabled or filtered. */
export function ceoNav(role: StaffRole, badges: CeoBadgeCounts = {}): PortalNavItem[] {
  const hidden = role === "finance" ? FINANCE_HIDDEN : SALES_HIDDEN;
  const visibleNav = role === "ceo" ? CEO_NAV : CEO_NAV.flatMap((item) => {
    if (hidden.has(item.label) || (role === "finance" && item.label === "Enquiries")) return [];
    if (item.children) {
      const children = item.children.filter((child) => !hidden.has(child.label));
      return children.length ? [{ ...item, children }] : [];
    }
    return [item];
  });
  return visibleNav.map((item) => ({
    ...item,
    badge: badges[item.label as keyof CeoBadgeCounts],
    badgeLabel: BADGE_LABELS[item.label as keyof CeoBadgeCounts],
    children: item.children?.map((child) => ({
      ...child,
      badge: badges[child.label as keyof CeoBadgeCounts],
      badgeLabel: BADGE_LABELS[child.label as keyof CeoBadgeCounts],
    })),
  }));
}
