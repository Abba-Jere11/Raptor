import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { EnquiryForm } from "@/components/enquiry/EnquiryForm";
import { VehicleCard } from "@/components/inventory/VehicleCard";
import { VehiclePhoto } from "@/components/inventory/VehiclePhoto";
import { HeroCarousel } from "@/components/site/HeroCarousel";
import { JsonLd } from "@/components/site/JsonLd";
import { PillButton, TextLink } from "@/components/ui/Button";
import { StatusChip } from "@/components/ui/Chip";
import { RAG_COMPANY } from "@/lib/company";
import { env } from "@/lib/env";
import { formatDate, formatMoney } from "@/lib/format";
import { titleStatusLabel, vehicleTitle } from "@/lib/inventory";
import { loadPublicDestinations, type CatalogVehicle } from "@/lib/public-catalog";
import { loadHome } from "@/lib/public-content";
import { routes } from "@/lib/routes";
import { loadActiveReferences } from "@/lib/reference-queries";
import { formatVehicleMileage } from "@/lib/vehicle-details";
import { PUBLIC_ROBOTS } from "@/lib/seo";

const DESCRIPTION = "Discover premium and luxury vehicles at Raptors Auto Group. Explore our vehicle inventory, request a quotation, or let us source your preferred vehicle.";

export const metadata: Metadata = {
  title: { absolute: "Raptors Auto Group | Luxury & Premium Vehicles" },
  description: DESCRIPTION,
  alternates: { canonical: "https://raptorsag.com/" },
  robots: PUBLIC_ROBOTS,
  openGraph: {
    title: "Raptors Auto Group | Luxury & Premium Vehicles",
    description: DESCRIPTION,
    url: "https://raptorsag.com/",
    type: "website",
    images: ["/opengraph-image.png"],
  },
  twitter: {
    card: "summary_large_image",
    title: "Raptors Auto Group | Luxury & Premium Vehicles",
    description: DESCRIPTION,
    images: ["/opengraph-image.png"],
  },
};

type Home = Awaited<ReturnType<typeof loadHome>>;

export default async function HomePage() {
  const [home, references, destinations] = await Promise.all([
    loadHome(),
    loadActiveReferences(["make", "body", "condition", "country", "port"]),
    loadPublicDestinations(),
  ]);
  const legalName = RAG_COMPANY.legalName;
  const trust = trustFigures(home.settings, home.shippedTo);
  const organization: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "AutoDealer",
    name: legalName,
    url: env.siteUrl,
    email: RAG_COMPANY.publicEmail,
    telephone: RAG_COMPANY.phoneTel,
    sameAs: [RAG_COMPANY.instagramUrl],
    address: { "@type": "PostalAddress", ...RAG_COMPANY.businessAddressParts },
  };

  const [featured, ...selection] = home.selection;
  const arrivals = home.arrivals.filter((vehicle) => vehicle.id !== featured?.id).slice(0, 3);
  const recentAdditions = uniqueVehicles(home.acquisitions).filter((vehicle) => vehicle.coverId).slice(0, 4);
  const enquiryVehicles = uniqueVehicles([...home.arrivals, ...selection, ...(featured ? [featured] : [])]).map((vehicle) => ({
    id: vehicle.id,
    label: vehicleTitle(vehicle),
    make: vehicle.make,
    model: vehicle.model,
    stockNumber: vehicle.stock_number,
    coverId: vehicle.coverId,
  }));

  return (
    <main>
      <JsonLd data={organization} />
      <HeroCarousel />
      <ValueStrip />
      <FeaturedVehicle vehicle={featured ?? null} />
      <NewArrivals vehicles={arrivals} />
      <SourcingCallout />
      <WhyChoose aboutPublished={home.aboutPublished} />
      <HowItWorks />
      <RecentAdditions vehicles={recentAdditions} />
      <CustomerExperience aboutPublished={home.aboutPublished} />
      <FaqSection faqs={home.faqs} />

      <section id="enquiry" aria-labelledby="enquiry-heading" className="relative isolate scroll-mt-20 overflow-hidden bg-charcoal py-16 text-white md:py-20">
        <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(36,39,43,0.98),rgba(36,39,43,0.88)_58%,rgba(36,39,43,0.68)),url('/home/sourcing-showroom.webp')] bg-cover bg-center" />
        <div className="shell">
          <div data-reveal className="mb-8 max-w-2xl md:mb-10">
            <p className="eyebrow text-white/70">Start a conversation</p>
            <h2 id="enquiry-heading" className="mt-3 font-serif text-4xl font-medium tracking-tight text-white sm:text-5xl">
              Send us your <span className="text-crimson">enquiry.</span>
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-6 text-white/75 sm:text-base">
              Tell us what you&apos;re looking for and our team will be in touch.
            </p>
          </div>
          <div data-reveal>
            <EnquiryForm
              kind="enquiry"
              sourcePath={`${routes.home}#enquiry`}
              homeLayout
              vehicleOptions={enquiryVehicles}
              references={references}
              destinations={destinations}
            />
          </div>
        </div>
      </section>

      <RoadIsYours />
      <TrustSection legalName={legalName} trust={trust} />
    </main>
  );
}

function ValueStrip() {
  const items = [
    { icon: "diamond" as const, label: "Exceptional Vehicles" },
    { icon: "globe" as const, label: "Global Sourcing" },
    { icon: "guidance" as const, label: "Personal Guidance" },
    { icon: "shield" as const, label: "A Premium Experience" },
  ];
  return (
    <section aria-label="The Raptors experience" className="border-b border-platinum bg-white">
      <div className="shell grid grid-cols-2 divide-x divide-y divide-silver md:grid-cols-4 md:divide-y-0">
        {items.map((item) => (
          <div key={item.label} className="flex min-h-[76px] items-center justify-center gap-3 px-3 py-4 md:min-h-[82px]">
            <LineIcon name={item.icon} className="h-6 w-6 shrink-0 text-charcoal" />
            <span className="text-center text-xs font-semibold tracking-wide text-charcoal sm:text-sm">{item.label}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function FeaturedVehicle({ vehicle }: { vehicle: CatalogVehicle | null }) {
  const facts = vehicle
    ? [
        { label: "Mileage", value: formatVehicleMileage(vehicle.mileage, vehicle.mileage_unit) },
        { label: "Transmission", value: vehicle.transmission },
        { label: "Drivetrain", value: vehicle.drivetrain },
      ].filter((fact): fact is { label: string; value: string } => Boolean(fact.value)).slice(0, 3)
    : [];
  const title = vehicle ? vehicleTitle(vehicle) : null;

  return (
    <section aria-labelledby="featured-heading" className="py-4 md:py-6 lg:py-5">
      <div className="shell">
        {vehicle ? (
          <article data-reveal className="grid overflow-hidden border border-platinum bg-white lg:grid-cols-12">
            <div className="flex min-w-0 flex-col px-5 py-5 sm:px-7 sm:py-6 lg:col-span-5 lg:px-8 lg:py-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="eyebrow text-slate">Featured vehicle</p>
                <div className="flex flex-wrap gap-1.5">
                  <StatusChip status="Available" />
                  {vehicle.export_ready && <StatusChip status="Export-ready" />}
                  <StatusChip status={titleStatusLabel(vehicle.title_status)} />
                </div>
              </div>
              <h2 id="featured-heading" className="mt-4 font-serif text-2xl font-semibold leading-tight tracking-tight md:text-3xl">{title}</h2>
              {vehicle.stock_number && <p className="mt-1 text-xs text-slate">Reference {vehicle.stock_number}</p>}
              <p className="mt-3 font-display text-2xl font-semibold leading-none tabular">
                {formatMoney({ cents: vehicle.price_cents, currency: vehicle.currency })}
                <span className="ml-2 text-sm font-medium text-slate">{vehicle.currency}</span>
              </p>
              {facts.length > 0 && (
                <dl className="mt-4 grid grid-cols-3 gap-x-3 border-t border-platinum pt-3">
                  {facts.map((fact) => (
                    <div key={fact.label} className="min-w-0">
                      <dt className="text-[0.65rem] text-slate">{fact.label}</dt>
                      <dd className="mt-0.5 truncate text-xs font-semibold text-charcoal">{fact.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
              <div className="mt-auto flex flex-wrap gap-3 pt-4">
                <PillButton href={routes.vehicle(vehicle.slug)} variant="primary" size="sm" aria-label={`View ${title}`}>
                  View Vehicle
                </PillButton>
                <PillButton href={`${routes.vehicle(vehicle.slug)}?quote=1`} variant="secondary" size="sm" aria-label={`Get a quote for ${title}`}>
                  Get a Quote
                </PillButton>
              </div>
            </div>
            <Link href={routes.vehicle(vehicle.slug)} className="relative min-h-[220px] overflow-hidden bg-platinum focus-visible:outline-offset-[-4px] sm:min-h-[300px] lg:col-span-7 lg:min-h-[360px]" aria-label={`View ${title}`}>
              {vehicle.coverId ? (
                <div className="absolute inset-0">
                  <VehiclePhoto
                    mediaId={vehicle.coverId}
                    make={vehicle.make}
                    model={vehicle.model}
                    alt={`${title}${vehicle.exterior ? `, ${vehicle.exterior}` : ""}`}
                    sizes="(min-width: 1024px) 58vw, 100vw"
                    zoom
                    placeholderSize="lg"
                    className="h-full w-full"
                  />
                </div>
              ) : (
                <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-platinum to-white p-8 text-center text-sm text-slate">
                  A photograph for this vehicle is not currently available.
                </div>
              )}
            </Link>
          </article>
        ) : (
          <div data-reveal className="border border-platinum bg-platinum/50 p-6 sm:p-8">
            <p className="eyebrow text-slate">Featured vehicle</p>
            <p className="text-charcoal">Our featured selection is being updated. Explore the collection to see currently available vehicles.</p>
            <PillButton href={routes.inventory} variant="dark" size="sm" className="mt-5">View Collection</PillButton>
          </div>
        )}
      </div>
    </section>
  );
}

function NewArrivals({ vehicles }: { vehicles: CatalogVehicle[] }) {
  return (
    <section aria-labelledby="arrivals-heading" className="border-t border-platinum bg-platinum/30 py-8 md:py-10 lg:py-10">
      <div className="shell grid gap-6 lg:grid-cols-12 lg:gap-8">
        <div data-reveal className="lg:col-span-3">
          <span aria-hidden className="mb-3 block h-1 w-10 bg-crimson" />
          <h2 id="arrivals-heading" className="display-md font-serif font-medium">New arrivals.</h2>
          <p className="mt-3 max-w-xs text-sm leading-6 text-slate">Discover the latest additions to our collection.</p>
          <TextLink href={routes.inventory} className="mt-5">View all inventory</TextLink>
        </div>
        {vehicles.length > 0 ? (
          <ul data-reveal className="grid gap-6 sm:grid-cols-2 lg:col-span-9 lg:grid-cols-3">
            {vehicles.map((vehicle) => (
              <li key={vehicle.id} className="min-w-0">
                <VehicleCard
                  vehicle={vehicle}
                  headingLevel={3}
                  sizes="(min-width: 1024px) 26vw, (min-width: 640px) 45vw, 100vw"
                  ratio="aspect-[2/1]"
                  showAvailable
                  showViewAction
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate lg:col-span-9">There are no additional new arrivals to show right now.</p>
        )}
      </div>
    </section>
  );
}

function SourcingCallout() {
  return (
    <section id="sourcing" aria-labelledby="sourcing-heading" className="scroll-mt-20 relative isolate overflow-hidden bg-charcoal py-8 text-white md:py-10 lg:min-h-[290px] lg:py-12">
      <div className="absolute inset-0">
        <Image
          src="/home/nb.jpg"
          alt="Black luxury sports car in a modern glass showroom"
          fill
          sizes="100vw"
          className="object-cover object-center"
        />
      </div>
      <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/45 to-black/10" />
      <div className="shell relative grid gap-5 lg:grid-cols-12 lg:items-end">
        <div data-reveal className="lg:col-span-8">
          <p className="eyebrow text-white/65">Your vehicle. Our search.</p>
          <h2 id="sourcing-heading" className="display-md mt-2 max-w-3xl font-serif font-medium text-white">
            Don&apos;t see what you&apos;re looking for? No problem. We&apos;ve got you covered.
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-5 text-white/80">
            Tell us what you have in mind. We work through professional sourcing relationships to look for vehicles beyond the collection shown here.
          </p>
        </div>
        <div data-reveal className="lg:col-span-4 lg:justify-self-end">
          <PillButton href="#enquiry" variant="primary" size="md">Tell Us What You Need</PillButton>
        </div>
      </div>
    </section>
  );
}

function WhyChoose({ aboutPublished }: { aboutPublished: boolean }) {
  const reasons = [
    { icon: "check" as const, number: "01", title: "Carefully selected vehicles", detail: "Browse published listings with vehicle details and photographs." },
    { icon: "search" as const, number: "02", title: "Extended sourcing access", detail: "Tell us what you are looking for beyond the vehicles shown online." },
    { icon: "guidance" as const, number: "03", title: "Personal guidance throughout", detail: "Discuss a vehicle, quotation or your next steps with the team." },
    { icon: "globe" as const, number: "04", title: "International reach", detail: "Ask us about your destination and the options available." },
  ];
  return (
    <section id="about" aria-labelledby="why-heading" className="scroll-mt-20 py-8 md:py-10 lg:py-8">
      <div className="shell grid gap-6 lg:grid-cols-12 lg:items-center lg:gap-8">
        <div data-reveal className="lg:col-span-3">
          <span aria-hidden className="mb-2 block h-1 w-10 bg-crimson" />
          <h2 id="why-heading" className="display-md font-serif font-medium">Why Choose Raptors?</h2>
          <p className="mt-2 text-sm leading-5 text-slate">A personalised experience, backed by professional sourcing capabilities.</p>
          <TextLink href={aboutPublished ? routes.about : routes.contact} className="mt-3 text-sm">Learn More</TextLink>
        </div>
        <ul data-reveal className="grid gap-4 sm:grid-cols-2 lg:col-span-5 xl:grid-cols-4">
          {reasons.map((reason) => (
            <li key={reason.number} className="border-t border-silver pt-2">
              <div className="flex items-center gap-2">
                <LineIcon name={reason.icon} className="h-4 w-4 shrink-0 text-charcoal" />
                <span className="font-mono text-[0.65rem] text-slate">{reason.number}</span>
              </div>
              <h3 className="mt-2 font-display text-xs font-semibold leading-4">{reason.title}</h3>
              <p className="mt-1 text-xs leading-4 text-slate">{reason.detail}</p>
            </li>
          ))}
        </ul>
        <div className="relative aspect-[2/1] overflow-hidden bg-platinum lg:col-span-4">
          <Image
            src="/home/rr.jpg"
            alt="Light leather interior with carefully finished luxury seating"
            fill
            sizes="(min-width: 1024px) 32vw, 100vw"
            className="object-cover object-center"
          />
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  const steps = [
    { number: "01", icon: "car" as const, title: "Explore", copy: "Browse our collection or tell us what vehicle you are looking for." },
    { number: "02", icon: "message" as const, title: "Request", copy: "Share your requirements and request a quotation. Our team will help with the next steps." },
    { number: "03", icon: "route" as const, title: "Your journey", copy: "Once the vehicle and arrangements are confirmed, we coordinate the process and keep you informed through delivery." },
  ];
  return (
    <section aria-labelledby="steps-heading" className="border-t border-platinum bg-platinum/30 py-8 md:py-10 lg:py-9">
      <div className="shell">
        <div data-reveal className="mx-auto max-w-2xl text-center">
          <p className="eyebrow text-slate">The process</p>
          <h2 id="steps-heading" className="display-md mt-1 font-serif font-medium">A simpler way to find your next vehicle.</h2>
        </div>
        <div className="mt-6 grid gap-6 lg:grid-cols-12 lg:items-center lg:gap-8">
          <div className="relative lg:col-span-8">
            <span aria-hidden className="absolute left-[16%] right-[16%] top-6 hidden h-px bg-silver sm:block" />
            <ol data-reveal className="grid gap-5 sm:grid-cols-3">
              {steps.map((step) => (
                <li key={step.number} className="relative">
                  <span className="relative z-10 inline-flex h-12 w-12 items-center justify-center rounded-full border border-silver bg-white">
                    <LineIcon name={step.icon} className="h-5 w-5 text-charcoal" />
                  </span>
                  <p className="mt-3 font-mono text-xs text-slate">{step.number}</p>
                  <h3 className="mt-1 font-display text-lg font-semibold">{step.title}</h3>
                  <p className="mt-1 max-w-xs text-xs leading-5 text-slate">{step.copy}</p>
                </li>
              ))}
            </ol>
          </div>
          <div className="relative aspect-[2/1] overflow-hidden bg-charcoal lg:col-span-4">
            <Image
              src="/home/www.jpeg"
              alt="Close-up of a luxury watch in a softly lit setting"
              fill
              sizes="(min-width: 1024px) 32vw, 100vw"
              className="object-cover object-center"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

function RecentAdditions({ vehicles }: { vehicles: CatalogVehicle[] }) {
  return (
    <section aria-labelledby="recent-heading" className="bg-charcoal py-6 text-white md:py-8">
      <div className="shell grid gap-6 lg:grid-cols-12 lg:items-center lg:gap-8">
        <div data-reveal className="lg:col-span-3">
          <p className="eyebrow text-white/60">Latest listings</p>
          <h2 id="recent-heading" className="display-md mt-2 font-serif font-medium text-white">Recently added.</h2>
          <p className="mt-3 max-w-xs text-sm leading-6 text-white/70">Explore our latest additions to the collection.</p>
          <TextLink href={routes.inventory} tone="light" className="mt-5">View All Collection</TextLink>
        </div>
        {vehicles.length > 0 ? (
          <ul data-reveal className="grid gap-4 sm:grid-cols-2 lg:col-span-9 lg:grid-cols-4">
            {vehicles.map((vehicle) => (
              <li key={vehicle.id} className="min-w-0">
                <Link href={routes.vehicle(vehicle.slug)} className="group block">
                  <VehiclePhoto
                    mediaId={vehicle.coverId}
                    make={vehicle.make}
                    model={vehicle.model}
                    alt={`${vehicleTitle(vehicle)}, photographed for its published listing`}
                    sizes="(min-width: 1024px) 22vw, (min-width: 640px) 45vw, 100vw"
                    zoom
                    className="aspect-[2/1] w-full"
                  />
                  <p className="mt-2 text-[0.65rem] text-white/65">Available</p>
                  <h3 className="mt-0.5 font-display text-sm font-semibold text-white underline-offset-4 group-hover:underline">{vehicleTitle(vehicle)}</h3>
                  {vehicle.approved_at && <p className="mt-1 text-xs text-white/55">Published {formatDate(vehicle.approved_at)}</p>}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-white/70 lg:col-span-9">New listings will appear here when they are published.</p>
        )}
      </div>
    </section>
  );
}

function CustomerExperience({ aboutPublished }: { aboutPublished: boolean }) {
  return (
    <section aria-labelledby="experience-heading" className="bg-white">
      <div className="grid lg:min-h-[220px] lg:grid-cols-12">
        <div className="relative min-h-[220px] bg-charcoal sm:min-h-[260px] lg:col-span-7 lg:min-h-[220px]">
          <Image
            src="/home/cc.jpg"
            alt="Editorial view of a luxury vehicle with a city skyline in the distance"
            fill
            sizes="(min-width: 1024px) 58vw, 100vw"
            className="object-cover object-center"
          />
        </div>
        <div data-reveal className="flex flex-col justify-center bg-platinum px-6 py-8 sm:px-10 lg:col-span-5 lg:px-12 lg:py-6">
          <span aria-hidden className="mb-2 block h-1 w-10 bg-crimson" />
          <p className="eyebrow text-slate">Personal service</p>
          <h2 id="experience-heading" className="display-md mt-1 font-serif font-medium">Our clients. Our priority.</h2>
          <p className="mt-2 max-w-md text-sm leading-5 text-charcoal">Trusted by discerning clients worldwide.</p>
          <TextLink href={aboutPublished ? routes.about : routes.contact} className="mt-3 text-sm">Learn More</TextLink>
        </div>
      </div>
    </section>
  );
}

function FaqSection({ faqs }: { faqs: Home["faqs"] }) {
  return (
    <section aria-labelledby="faq-heading" className="bg-platinum/50 py-8 md:py-10 lg:py-10">
      <div className="shell grid gap-6 lg:grid-cols-12 lg:gap-8">
        <div data-reveal className="lg:col-span-3">
          <span aria-hidden className="mb-2 block h-1 w-10 bg-crimson" />
          <h2 id="faq-heading" className="display-md font-serif font-medium">Frequently Asked Questions.</h2>
          <p className="mt-2 text-sm leading-5 text-slate">Find quick answers to the most common questions.</p>
          {faqs.length > 0 && <TextLink href={routes.faqs} className="mt-3 text-sm">View FAQ</TextLink>}
        </div>
        {faqs.length > 0 ? (
          <div data-reveal className="grid content-start gap-x-8 lg:col-span-9 lg:grid-cols-2">
            {faqs.slice(0, 6).map((faq) => (
              <details key={faq.id} className="group border-b border-silver">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-3 font-display text-sm font-semibold text-charcoal marker:hidden [&::-webkit-details-marker]:hidden">
                  <span>{faq.question}</span>
                  <span aria-hidden className="text-xl font-normal text-crimson transition-transform group-open:rotate-45">+</span>
                </summary>
                <div className="pb-4 text-sm leading-6 text-slate">{faq.answer}</div>
              </details>
            ))}
          </div>
        ) : (
          <div className="flex flex-col justify-center border-t border-silver py-5 lg:col-span-9 lg:min-h-[110px] lg:flex-row lg:items-center lg:justify-between lg:gap-8">
            <p className="max-w-lg text-sm leading-6 text-slate">For answers about vehicles, quotations or sourcing, contact our team.</p>
            <TextLink href={routes.contact} className="mt-3 text-sm lg:mt-0">Contact our team</TextLink>
          </div>
        )}
      </div>
    </section>
  );
}

function RoadIsYours() {
  return (
    <section aria-labelledby="closing-heading" className="relative isolate overflow-hidden bg-charcoal py-10 text-white md:py-12 lg:py-14">
      <div className="absolute inset-0">
        <Image
          src="/home/nb.jpg"
          alt=""
          fill
          sizes="100vw"
          className="object-cover object-[58%_center]"
        />
      </div>
      <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/45 to-black/10" />
      <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-black/10" />
      <div className="shell relative">
        <div data-reveal className="max-w-2xl">
          <span aria-hidden className="mb-3 block h-1 w-10 bg-crimson" />
          <h2 id="closing-heading" className="display-lg font-serif font-medium text-white">The road is yours.</h2>
          <p className="mt-3 max-w-xl text-sm leading-5 text-white/80 md:text-base">
            Discover what&apos;s available or let us help you find something exceptional.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <PillButton href={routes.inventory} variant="primary" size="md">Explore Collection</PillButton>
            <PillButton href="#enquiry" variant="light" size="md">Enquire Now</PillButton>
          </div>
        </div>
      </div>
    </section>
  );
}

function TrustSection({ legalName, trust }: { legalName: string; trust: { label: string; value: string }[] }) {
  return (
    <section aria-labelledby="trust-heading" className="border-t border-platinum bg-white py-10 md:py-12">
      <div className="shell grid gap-8 md:grid-cols-12 md:items-center">
        <div className="md:col-span-4">
          <p className="eyebrow text-slate">Company information</p>
          <h2 id="trust-heading" className="mt-2 font-serif text-xl font-semibold">{legalName}</h2>
          <TextLink href={routes.contact} className="mt-4">Contact the team</TextLink>
        </div>
        {trust.length > 0 ? (
          <dl className="grid gap-5 border-t border-platinum pt-5 sm:grid-cols-2 md:col-span-8 md:border-l md:border-t-0 md:pl-8 md:pt-0 lg:grid-cols-4">
            {trust.map((item) => (
              <div key={item.label}>
                <dt className="text-xs text-slate">{item.label}</dt>
                <dd className="mt-1 font-display text-lg font-semibold text-charcoal">{item.value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="border-t border-platinum pt-5 text-sm leading-6 text-slate md:col-span-8 md:border-l md:border-t-0 md:pl-8 md:pt-0">
            Find verified company contact details and customer support options on our contact page.
          </p>
        )}
      </div>
    </section>
  );
}

type IconName = "diamond" | "globe" | "guidance" | "shield" | "check" | "search" | "car" | "message" | "route";

function LineIcon({ name, className }: { name: IconName; className?: string }) {
  const drawings: Record<IconName, React.ReactNode> = {
    diamond: <path d="M4 7 7 3h10l3 4-8 12L4 7Z M4 7h16 M7 3l5 16 5-16" />,
    globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18 M12 3a14 14 0 0 1 0 18 M12 3a14 14 0 0 0 0 18" /></>,
    guidance: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v7a2.5 2.5 0 0 1-2.5 2.5H10l-5 4v-4.5a2.5 2.5 0 0 1-1-2V5.5Z" /><path d="M8 8h8M8 11h5" /></>,
    shield: <><path d="M12 3 20 6v5c0 5-3.5 8-8 10-4.5-2-8-5-8-10V6l8-3Z" /><path d="m8.5 12 2.2 2.2 4.8-5" /></>,
    check: <><circle cx="12" cy="12" r="9" /><path d="m8 12 2.5 2.5L16 9" /></>,
    search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></>,
    car: <><path d="m4 14 1.5-5h13L20 14v5h-2v-2H6v2H4v-5Z" /><path d="M7 9 9 5h6l2 4M7 13h.01M17 13h.01" /></>,
    message: <><path d="M4 5h16v11H9l-5 4V5Z" /><path d="M8 9h8M8 12h5" /></>,
    route: <><circle cx="6" cy="18" r="2" /><circle cx="18" cy="6" r="2" /><path d="M8 18h5a3 3 0 0 0 3-3v-2a3 3 0 0 1 3-3M6 16V8a2 2 0 0 1 2-2h8" /></>,
  };
  return (
    <svg aria-hidden focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className}>
      {drawings[name]}
    </svg>
  );
}

function uniqueVehicles(vehicles: CatalogVehicle[]) {
  const seen = new Set<string>();
  return vehicles.filter((vehicle) => {
    if (seen.has(vehicle.id)) return false;
    seen.add(vehicle.id);
    return true;
  });
}

function trustFigures(
  settings: { licence: string | null; year_started: number | null } | null,
  shippedTo: number,
) {
  const items: { label: string; value: string }[] = [];
  if (settings?.licence?.trim()) items.push({ label: "US dealer licence", value: settings.licence.trim() });
  items.push({ label: "Based in", value: `${RAG_COMPANY.businessAddressParts.addressLocality}, ${RAG_COMPANY.businessAddressParts.addressRegion}` });
  if (settings?.year_started) items.push({ label: "Operating since", value: String(settings.year_started) });
  if (shippedTo > 0) items.push({ label: "Shipped to", value: `${shippedTo} ${shippedTo === 1 ? "place" : "places"}` });
  return items;
}
