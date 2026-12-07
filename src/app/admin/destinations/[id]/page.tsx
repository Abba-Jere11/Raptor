import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { AdminShell } from "@/components/portal/AdminShell";
import { AddRateForm, DestinationDetailsForm, RateList } from "@/components/portal/DestinationRateForms";
import { requireStaff } from "@/lib/auth";
import { loadActiveReferences } from "@/lib/reference-queries";
import { routes } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Administrator · Destination rates" };

type Props = { params: Promise<{ id: string }> };

export default async function AdminDestinationPage({ params }: Props) {
  await requireStaff(["administrator"]);
  const { id } = await params;
  const supabase = await createClient();
  const [{ data: destination }, { data: rates }] = await Promise.all([
    supabase.from("destinations").select("*").eq("id", id).maybeSingle(),
    supabase.from("destination_rates").select("*").eq("destination_id", id).order("valid_from", { ascending: false }),
  ]);
  if (!destination) notFound();
  const references = await loadActiveReferences(["country", "port"]);

  return (
    <AdminShell title={`${destination.port}, ${destination.country}`} active="Destinations">
      <p className="mb-4 text-sm text-slate">
        <Link href={routes.admin.destinations} className="font-semibold underline underline-offset-4">
          All destinations
        </Link>
        . Status is the CEO&apos;s decision. Dated rates you add here appear on the website only while this port is Open and the dates are
        current.
      </p>
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <Card className="p-6">
          <h2 className="mb-4 font-display text-base font-semibold">Dated freight rates</h2>
          <RateList destinationId={destination.id} rates={rates ?? []} canEdit />
        </Card>
        <div className="grid gap-6">
          <Card className="p-6">
            <h2 className="mb-4 font-display text-base font-semibold">Add a rate</h2>
            <AddRateForm destinationId={destination.id} />
          </Card>
          <Card className="p-6">
            <h2 className="mb-4 font-display text-base font-semibold">Port details</h2>
            <DestinationDetailsForm destination={destination} canSetStatus={false} references={references} />
          </Card>
        </div>
      </div>
    </AdminShell>
  );
}
