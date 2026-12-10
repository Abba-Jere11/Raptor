import { PublicFooter, PublicHeader } from "@/components/site/PublicChrome";
import { Reveal } from "@/components/site/Reveal";
import { loadChrome } from "@/lib/public-content";

export const dynamic = "force-dynamic";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const chrome = await loadChrome();
  return (
    <div className="flex min-h-screen flex-col">
      <PublicHeader
        nav={chrome.nav}
        whatsapp={chrome.whatsapp}
        phoneDisplay={chrome.phoneDisplay}
        phoneTel={chrome.phoneTel}
      />
      <div className="flex-1">{children}</div>
      <PublicFooter
        footer={chrome.footer}
        legalName={chrome.legalName}
        whatsapp={chrome.whatsapp}
        phoneDisplay={chrome.phoneDisplay}
        phoneTel={chrome.phoneTel}
        businessAddress={chrome.businessAddress}
        email={chrome.email}
        instagramUrl={chrome.instagramUrl}
        websiteUrl={chrome.websiteUrl}
        tagline={chrome.tagline}
      />
      <Reveal />
    </div>
  );
}
