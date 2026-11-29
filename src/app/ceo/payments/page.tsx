import type { Metadata } from "next";
import Link from "next/link";
import { DataTable } from "@/components/ui/Table";
import { CeoShell } from "@/components/portal/CeoShell";
import { requireStaff } from "@/lib/auth";
import { formatDate, formatMoney } from "@/lib/format";
import { PAYMENT_KIND_LABEL } from "@/lib/orders";
import { routes } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "CEO · Payments" };

export default async function PaymentsPage() {
  await requireStaff(["ceo", "finance"]);
  const supabase = await createClient();
  const { data: payments, error } = await supabase.from("payments").select("*").order("recorded_at", { ascending: false }).limit(200);
  if (error) throw new Error(error.message);
  const rows = payments ?? [];
  const orderIds = [...new Set(rows.map((p) => p.order_id))];
  const paymentIds = rows.map((p) => p.id);
  const [{ data: orders }, { data: receipts }] = await Promise.all([
    orderIds.length ? supabase.from("orders").select("id, reference, payment_ref").in("id", orderIds) : Promise.resolve({ data: [] }),
    paymentIds.length ? supabase.from("receipts").select("id, number, payment_id, order_id").in("payment_id", paymentIds) : Promise.resolve({ data: [] }),
  ]);
  const orderById = new Map((orders ?? []).map((o) => [o.id, o]));
  const receiptByPayment = new Map((receipts ?? []).map((r) => [r.payment_id, r]));

  return (
    <CeoShell title="Payments" active="Payments">
      <p className="mb-4 text-sm text-slate">
        Every row was recorded after the bank-confirmation tick. Payments cannot be edited; a correction is a new linked entry.
      </p>
      {rows.length === 0 ? (
        <p className="rounded-panel border border-dashed border-silver p-6 text-sm text-slate">No payments recorded yet.</p>
      ) : (
        <DataTable
          caption="Payments, newest first"
          rowKey={(r) => r.id}
          rows={rows}
          columns={[
            {
              key: "o",
              header: "Order",
              render: (r) => {
                const order = orderById.get(r.order_id);
                return (
                  <Link href={routes.ceo.order(r.order_id)} className="hover:underline">
                    <span className="block font-mono text-sm font-semibold">{order?.reference ?? "Order"}</span>
                    <span className="text-xs text-slate">{order?.payment_ref ?? ""}</span>
                  </Link>
                );
              },
            },
            { key: "k", header: "Applies to", render: (r) => PAYMENT_KIND_LABEL[r.kind] },
            {
              key: "a",
              header: "Amount",
              align: "right",
              render: (r) => `${formatMoney({ cents: r.amount_cents, currency: "USD" })} USD`,
            },
            { key: "d", header: "Received", render: (r) => formatDate(r.received_on) },
            { key: "b", header: "Bank reference", render: (r) => <span className="font-mono text-sm">{r.bank_reference}</span> },
            {
              key: "r",
              header: "Receipt",
              render: (r) => {
                const receipt = receiptByPayment.get(r.id);
                if (!receipt?.number) return "—";
                return (
                  <Link href={`${routes.ceo.order(r.order_id)}/receipts/${receipt.id}/pdf`} className="font-mono text-sm underline underline-offset-4">
                    {receipt.number}
                  </Link>
                );
              },
            },
          ]}
        />
      )}
    </CeoShell>
  );
}
