import type { Metadata } from "next";
import { EnquiryForm } from "@/components/enquiry/EnquiryForm";
import { JsonLd } from "@/components/site/JsonLd";
import { env } from "@/lib/env";
import { loadPublishedPage, loadSettings, whatsappHref } from "@/lib/public-content";
import { routes } from "@/lib/routes";
import { RAG_COMPANY } from "@/lib/company";

export const dynamic = "force-dynamic";

const PHONE_DISPLAY = RAG_COMPANY.phoneDisplay;
const PHONE_TEL = RAG_COMPANY.phoneTel;
const BUSINESS_ADDRESS = RAG_COMPANY.businessAddress;
const CORRESPONDENCE_ADDRESS = RAG_COMPANY.correspondenceAddress;

export async function generateMetadata(): Promise<Metadata> {
  const page = await loadPublishedPage("contact");
  const title = page?.seo_title?.trim() || page?.title?.trim() || "Contact Us";
  const description =
    page?.seo_description?.trim() || "Contact Raptors Auto Group in Seattle. Call or send a message about a vehicle or sourcing request.";
  return {
    title: { absolute: "Contact Raptors Auto Group | Premium Vehicle Enquiries" },
    description,
    alternates: { canonical: "https://raptorsag.com/contact" },
    robots: { index: true, follow: true },
    openGraph: { title: "Contact Raptors Auto Group", description, url: "https://raptorsag.com/contact", type: "website", images: ["/opengraph-image.png"] },
    twitter: { card: "summary_large_image", title: "Contact Raptors Auto Group", description, images: ["/opengraph-image.png"] },
  };}

export default async function ContactPage() {
  const [page, settings] = await Promise.all([loadPublishedPage("contact"), loadSettings()]);
  const whatsapp = settings?.whatsapp_e164?.trim() || null;
  const legalName = RAG_COMPANY.legalName;
  const title = page?.title?.trim() || "Contact Us";
  const body =
    page?.body?.trim() ||
    "Speak with the Raptors team about a vehicle in stock, a quotation, or a car you would like us to source.";

  return (
    <article className="shell grid gap-12 py-12 md:py-16 lg:grid-cols-12 lg:gap-16">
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
      <div className="lg:col-span-5">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-slate">Raptors Auto Group</p>
        <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight md:text-5xl">{title}</h1>
        <p className="mt-6 whitespace-pre-wrap leading-7 text-charcoal">{body}</p>
        <dl className="mt-10 flex flex-col gap-5 text-charcoal">
          <div>
            <dt className="text-sm font-semibold text-slate">Phone</dt>
            <dd className="mt-1">
              <a href={`tel:${PHONE_TEL}`} className="font-display text-2xl font-semibold text-charcoal underline-offset-4 hover:underline">
                {PHONE_DISPLAY}
              </a>
            </dd>
          </div>
          <div>
            <dt className="text-sm font-semibold text-slate">Email</dt>
            <dd className="mt-1">
              <a href={`mailto:${RAG_COMPANY.publicEmail}`} className="text-lg font-medium underline-offset-4 hover:underline">
                {RAG_COMPANY.publicEmail}
              </a>
            </dd>
          </div>
          <div>
            <dt className="text-sm font-semibold text-slate">Website</dt>
            <dd className="mt-1">
              <a href={RAG_COMPANY.websiteUrl} className="text-lg font-medium underline-offset-4 hover:underline">
                raptorsag.com
              </a>
            </dd>
          </div>
          <div>
            <dt className="text-sm font-semibold text-slate">Business address</dt>
            <dd className="mt-1 whitespace-pre-line text-lg font-medium">{BUSINESS_ADDRESS}</dd>
          </div>
          <div>
            <dt className="text-sm font-semibold text-slate">Correspondence address</dt>
            <dd className="mt-1 whitespace-pre-line text-lg font-medium">{CORRESPONDENCE_ADDRESS}</dd>
          </div>
          {whatsapp && (
            <div>
              <dt className="text-sm font-semibold text-slate">WhatsApp</dt>
              <dd className="mt-1">
                <a href={whatsappHref(whatsapp)} className="font-semibold underline underline-offset-4">
                  Chat on WhatsApp
                </a>
              </dd>
            </div>
          )}
        </dl>
      </div>
      <section aria-labelledby="enquiry-heading" className="rounded-card border border-platinum bg-white p-6 md:p-10 lg:col-span-7">
        <h2 id="enquiry-heading" className="font-display text-2xl font-semibold">
          Send us a message
        </h2>
        <p className="mt-2 text-sm text-slate">Your enquiry is saved for the team. We reply by your preferred contact method.</p>
        <div className="mt-8">
          <EnquiryForm kind="enquiry" sourcePath={routes.contact} showSubject />
        </div>
      </section>
    </article>
  );
}
