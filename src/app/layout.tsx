import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { ToastProvider } from "@/components/ui/Toast";
import { BRAND_LOGOS } from "@/lib/brand";
import { RAG_COMPANY } from "@/lib/company";
import { SITE_URL } from "@/lib/seo";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const jetbrains = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: "Raptors Auto Group",
  title: { default: "Raptors Auto Group | Luxury & Premium Vehicles", template: "%s | Raptors Auto Group" },
  description: "Discover premium and luxury vehicles at Raptors Auto Group. Explore our vehicle inventory, request a quotation, or let us source your preferred vehicle.",
  category: "automotive",
  alternates: { canonical: SITE_URL },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 } },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: SITE_URL,
    siteName: "Raptors Auto Group",
    title: "Raptors Auto Group | Luxury & Premium Vehicles",
    description: "Discover premium and luxury vehicles at Raptors Auto Group. Explore our vehicle inventory, request a quotation, or let us source your preferred vehicle.",
    images: [{ url: "/opengraph-image.png", width: 1200, height: 630, alt: "Raptors Auto Group logo and premium vehicles" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Raptors Auto Group | Luxury & Premium Vehicles",
    description: "Discover premium and luxury vehicles at Raptors Auto Group.",
    images: ["/opengraph-image.png"],
  },
  icons: {
    icon: [{ url: "/favicon.ico", type: "image/x-icon" }, { url: "/icon.png", type: "image/png", sizes: "512x512" }],
    apple: [{ url: "/apple-icon.png", type: "image/png", sizes: "180x180" }],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const organization = {
    "@context": "https://schema.org",
    "@type": ["Organization", "AutoDealer"],
    name: RAG_COMPANY.legalName,
    url: SITE_URL,
    logo: `${SITE_URL.replace(/\/$/, "")}${BRAND_LOGOS.onLight}`,
    address: {
      "@type": "PostalAddress",
      ...RAG_COMPANY.businessAddressParts,
    },
  };
  const website = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Raptors Auto Group",
    url: SITE_URL,
    publisher: { "@type": "Organization", name: RAG_COMPANY.legalName, url: SITE_URL },
  };

  return (
    <html lang="en" className={`${jakarta.variable} ${inter.variable} ${jetbrains.variable}`}>
      <body>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(organization).replace(/</g, "\\u003c") }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(website).replace(/</g, "\\u003c") }} />
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
