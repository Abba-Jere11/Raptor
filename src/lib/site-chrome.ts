export type PublicNavItem = { href: string; label: string };

export type PublicChromeData = {
  nav: PublicNavItem[];
  footer: PublicNavItem[];
  whatsapp: string | null;
  legalName: string | null;
  phoneDisplay: string;
  phoneTel: string;
  businessAddress: string;
  email: string;
  instagramUrl: string;
  websiteUrl: string;
  tagline: string;
};

export function whatsappHref(e164: string) {
  return `https://wa.me/${e164.replace(/\D/g, "")}`;
}
