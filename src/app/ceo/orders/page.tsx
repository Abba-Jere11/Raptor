import type { Metadata } from "next";
import Link from "next/link";
import { StatusChip } from "@/components/ui/Chip";
import { DataTable } from "@/components/ui/Table";
import { CeoShell } from "@/components/portal/CeoShell";
import { requireStaff } from "@/lib/auth";
import { formatMoney } from "@/lib/format";
import { ORDER_STATUS_LABEL } from "@/lib/orders";
import { vehicleTitle } from "@/lib/quotes";
import { routes } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "CEO · Orders" };

export default async function OrdersPage() {
  const { staff } = await requireStaff(["ceo", "sales", "finance"]);
  const supabase = await createClient();
  const { data: orders, error } = await supabase.from("orders").select("*").order("created_at", { ascending: false }).limit(200);
  if (error) throw new Error(error.message);
  const rows = orders ?? [];
  const customerIds = [...new Set(rows.map((o) => o.customer_id))];
  const vehicleIds = [...new Set(rows.map((o) => o.vehicle_id))];
  const [{ data: customers }, { data: vehicles }] = await Promise.all([
    customerIds.length ? supabase.from("customers").select("id, name").in("id", customerIds) : Promise.resolve({ data: [] }),
    vehicleIds.length ? supabase.from("vehicles").select("id, year, make, model, trim, stock_number").in("id", vehicleIds) : Promise.resolve({ data: [] }),
  ]);
  const customerById = new Map((customers ?? []).map((c) => [c.id, c.name]));
  const vehicleById = new Map((vehicles ?? []).map((v) => [v.id, v]));

  return (
    <CeoShell title="Orders" active="Orders" role={staff.role}>
      <p className="mb-4 text-sm text-slate">
        An accepted quotation becomes an order and an invoice draft. Payments are recorded only after the money is seen in the
        bank.
      </p>
      {rows.length === 0 ? (
        <p className="rounded-panel border border-dashed border-silver p-6 text-sm text-slate">
          No orders yet. Record acceptance on a sent quotation.
        </p>
      ) : (
        <DataTable
          caption="Orders, newest first"
          rowKey={(r) => r.id}
          rows={rows}
          columns={[
            {
              key: "n",
              header: "Order",
              render: (r) => (
                <Link href={routes.ceo.order(r.id)} className="hover:underline">
                  <span className="block font-mono text-sm font-semibold">{r.reference ?? "Draft"}</span>
                  <span className="text-xs text-slate">{customerById.get(r.customer_id) ?? "Customer"}</span>
                </Link>
              ),
            },
            {
              key: "v",
              header: "Vehicle",
              render: (r) => {
                const v = vehicleById.get(r.vehicle_id);
                return v ? `${v.stock_number} · ${vehicleTitle(v)}` : "Vehicle";
              },
            },
            {
              key: "t",
              header: "Total",
              align: "right",
              render: (r) => `${formatMoney({ cents: r.total_cents, currency: "USD" })} USD`,
            },
            {
              key: "p",
              header: "Paid",
              align: "right",
              render: (r) => `${formatMoney({ cents: r.paid_cents, currency: "USD" })} USD`,
            },
            { key: "s", header: "Status", render: (r) => <StatusChip status={ORDER_STATUS_LABEL[r.status]} /> },
          ]}
        />
      )}
    </CeoShell>
  );
}
