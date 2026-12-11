import Image from "next/image";
import type { Metadata } from "next";
import { EnquiryForm } from "@/components/enquiry/EnquiryForm";
import { ContactBrandLockup } from "@/components/site/ContactBrandLockup";
import { JsonLd } from "@/components/site/JsonLd";
import { env } from "@/lib/env";
import { loadPublishedPage, loadSettings, whatsappHref } from "@/lib/public-content";
import { routes } from "@/lib/routes";
import { PUBLIC_ROBOTS } from "@/lib/seo";
import { RAG_COMPANY } from "@/lib/company";

export const dynamic = "force-dynamic";

const PHONE_DISPLAY = RAG_COMPANY.phoneDisplay;
const PHONE_TEL = RAG_COMPANY.phoneTel;
const BUSINESS_ADDRESS = RAG_COMPANY.businessAddress;
const CORRESPONDENCE_ADDRESS = RAG_COMPANY.correspondenceAddress;

export async function generateMetadata(): Promise<Metadata> {
  const page = await loadPublishedPage("contact");
  const description =
    page?.seo_description?.trim() || "Contact Raptors Auto Group in Seattle. Call or send a message about a vehicle or sourcing request.";
  return {
    title: { absolute: "Contact Raptors Auto Group | Premium Vehicle Enquiries" },
    description,
    alternates: { canonical: "https://raptorsag.com/contact" },
    robots: PUBLIC_ROBOTS,
    openGraph: { title: "Contact Raptors Auto Group", description, url: "https://raptorsag.com/contact", type: "website", images: ["/opengraph-image.png"] },
    twitter: { card: "summary_large_image", title: "Contact Raptors Auto Group", description, images: ["/opengraph-image.png"] },
  };
}

type ContactIconName = "phone" | "email" | "website" | "location";

function ContactIcon({ name }: { name: ContactIconName }) {
  if (name === "phone") {
    return (
      <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor">
        <path d="M6.6 2.8 9.7 2l1.5 4.1-2.3 1.8a15 15 0 0 0 7.2 7.2l1.8-2.3 4.1 1.5-.8 3.1a2.5 2.5 0 0 1-2.8 2c-7.5-.9-13.4-6.8-14.3-14.3a2.5 2.5 0 0 1 2-2.8Z" />
      </svg>
    );
  }
  if (name === "email") {
    return (
      <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8">
        <rect x="2.5" y="4.5" width="19" height="15" rx="1.5" fill="currentColor" stroke="none" />
        <path d="m3.5 6 8.5 6.5L20.5 6" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (name === "website") {
    return (
      <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8">
        <circle cx="12" cy="12" r="9" />
        <path d="M3.5 9h17M3.5 15h17M12 3c2.3 2.4 3.3 5.4 3.3 9s-1 6.6-3.3 9c-2.3-2.4-3.3-5.4-3.3-9S9.7 5.4 12 3Z" />
      </svg>
    );
  }
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor">
      <path d="M12 22s8-8.1 8-13a8 8 0 1 0-16 0c0 4.9 8 13 8 13Zm0-9.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7Z" />
    </svg>
  );
}

function ContactCard({
  icon,
  label,
  children,
}: {
  icon: ContactIconName;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-[68px] items-center gap-3 rounded-[10px] bg-[#f2f3f5] px-3 py-1.5">
      <span className="grid h-[50px] w-[72px] shrink-0 place-items-center rounded-lg bg-[#f7e9ec] text-[#c8102e]">
        <ContactIcon name={icon} />
      </span>
      <div className="min-w-0">
        <dt className="text-[15px] leading-5 text-[#202329]">{label}</dt>
        <dd className="text-[18px] leading-[22px] text-[#16191d]">{children}</dd>
      </div>
    </div>
  );
}

export default async function ContactPage() {
  const [page, settings] = await Promise.all([loadPublishedPage("contact"), loadSettings()]);
  const whatsapp = settings?.whatsapp_e164?.trim() || null;
  const legalName = RAG_COMPANY.legalName;
  const title = page?.title?.trim() || "Contact Us";
  const body =
    page?.body?.trim() ||
    "Speak with the Raptors team about a vehicle in stock, a quotation, or a car you would like us to source.";

  return (
    <article>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ContactPage",
          name: title,
          url: `${env.siteUrl}${routes.contact}`,
          about: {
            "@type": "AutoDealer",
            name: legalName,
            telephone: PHONE_TEL,
            address: { "@type": "PostalAddress", ...RAG_COMPANY.businessAddressParts },
          },
        }}
      />
      <section className="relative isolate h-[220px] overflow-hidden bg-[#121417] sm:h-[242px]">
        <Image
          src="/email/enquiry-hero.jpg"
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover object-center"
        />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-[#101215]/20 via-transparent to-transparent" />
        <div className="shell contact-shell relative z-10 flex h-full items-center">
          <div className="max-w-[460px] translate-y-[11px] text-white">
            <p className="text-[12px] font-semibold uppercase tracking-[0.32em] sm:text-[14px]">Raptors Auto Group</p>
            <span aria-hidden className="mt-1 block h-px w-36 bg-[#c8102e]" />
            <h1 className="mt-2.5 font-display text-[48px] font-semibold leading-[0.93] tracking-tight sm:text-[84px]">{title}</h1>
            <p className="mt-1.5 whitespace-pre-wrap text-[14px] leading-5 text-white/90 sm:text-[18px] sm:leading-[26px]">{body}</p>
          </div>
        </div>
      </section>

      <div className="shell contact-shell grid gap-4 py-[26px] lg:grid-cols-[minmax(0,42fr)_minmax(0,56fr)] lg:gap-x-9">
        <aside>
          <dl className="flex flex-col gap-1.5">
            <ContactCard icon="phone" label="Phone">
              <a href={`tel:${PHONE_TEL}`} className="font-semibold hover:underline">{PHONE_DISPLAY}</a>
            </ContactCard>
            <ContactCard icon="email" label="Email">
              <a href={`mailto:${RAG_COMPANY.publicEmail}`} className="font-semibold text-[#c8102e] hover:underline">{RAG_COMPANY.publicEmail}</a>
            </ContactCard>
            <ContactCard icon="website" label="Website">
              <a href={RAG_COMPANY.websiteUrl} className="font-semibold text-[#c8102e] hover:underline">raptorsag.com</a>
            </ContactCard>
            <ContactCard icon="location" label="Business Address">
              <span className="whitespace-pre-line sm:whitespace-normal">{BUSINESS_ADDRESS}</span>
            </ContactCard>
            <ContactCard icon="location" label="Correspondence Address">
              <span className="whitespace-pre-line sm:whitespace-normal">{CORRESPONDENCE_ADDRESS}</span>
            </ContactCard>
            {whatsapp && (
              <ContactCard icon="phone" label="WhatsApp">
                <a href={whatsappHref(whatsapp)} className="font-semibold text-[#c8102e] hover:underline">Chat on WhatsApp</a>
              </ContactCard>
            )}
          </dl>

          <div className="relative mt-[18px] h-[143px] overflow-hidden rounded-[10px] bg-[#101215]">
            <Image
              src="/home/closing-showroom.webp"
              alt=""
              fill
              sizes="(min-width: 1024px) 40vw, 100vw"
              className="object-cover object-right"
            />
            <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-[#090a0d] via-[#090a0d]/90 to-[#090a0d]/10" />
            <div className="relative z-10 flex h-full items-center gap-4 px-4">
              <ContactBrandLockup tone="light" />
              <span aria-hidden className="h-12 w-px bg-[#c8102e]" />
              <p className="max-w-[150px] text-xs italic leading-4 text-white">Exceptional Vehicles.<br />Extraordinary Access.</p>
            </div>
          </div>
        </aside>

        <section aria-labelledby="enquiry-heading" className="rounded-xl border border-[#e8eaee] bg-white p-5 shadow-[0_1px_4px_rgba(27,31,36,0.07)] sm:px-7 sm:pt-3 sm:pb-2">
          <h2 id="enquiry-heading" className="font-display text-[24px] font-bold leading-8 text-[#16191d] sm:text-[28px]">
            Send us a message
          </h2>
          <p className="mt-0.5 text-[13px] leading-5 text-[#30343a] sm:text-[14px]">Your enquiry is saved for the team. We reply by your preferred contact method.</p>
          <div className="mt-4">
            <EnquiryForm kind="enquiry" sourcePath={routes.contact} showSubject contactLayout />
          </div>
        </section>
      </div>
    </article>
  );
}
