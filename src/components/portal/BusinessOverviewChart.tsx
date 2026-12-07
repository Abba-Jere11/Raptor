"use client";

import Link from "next/link";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { routes } from "@/lib/routes";

const palette = {
  general: "#C62838",
  vehicle: "#24272B",
  sourcing: "#B7BCC2",
  quote: "#9B78C5",
};

const categories = [
  { key: "general", label: "General enquiries", href: `${routes.ceo.enquiries}?category=general` },
  { key: "vehicle", label: "Vehicle enquiries", href: `${routes.ceo.enquiries}?category=vehicle` },
  { key: "sourcing", label: "Sourcing requests", href: `${routes.ceo.enquiries}?category=sourcing` },
  { key: "quote", label: "Quote requests", href: `${routes.ceo.enquiries}?category=quote` },
] as const;

export function BusinessOverviewChart({
  counts,
  total,
  activeQuotes,
  activeOrders,
  balanceOrders,
  canViewEnquiries,
}: {
  counts: { general: number; vehicle: number; sourcing: number; quote: number };
  total: number;
  activeQuotes: number;
  activeOrders: number | null;
  balanceOrders: number | null;
  canViewEnquiries: boolean;
}) {
  const data = categories.map((category) => ({
    key: category.key,
    label: category.label,
    value: counts[category.key],
    color: palette[category.key],
  }));

  return (
    <section className="rounded-panel border border-platinum bg-white p-4 shadow-soft sm:p-5" aria-labelledby="overview-heading">
      <h2 id="overview-heading" className="border-l-[3px] border-crimson pl-3 font-serif text-lg font-semibold">Business Overview</h2>
      {canViewEnquiries ? (
        <>
          <p className="mt-1 text-[11px] text-slate">Enquiry categories · each submission counted once</p>
          <div className="mt-3 flex flex-col items-center gap-3 sm:flex-row sm:items-center">
            <div className="relative h-[172px] w-[172px] shrink-0" role="img" aria-label={`${total} enquiries across four distinct categories`}>
              {total > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Tooltip
                      formatter={(value) => [`${value ?? 0} records`, "Enquiries"]}
                      contentStyle={{ border: "1px solid #e1e3e5", borderRadius: 6, fontSize: 11 }}
                    />
                    <Pie data={data} dataKey="value" nameKey="label" innerRadius={55} outerRadius={78} paddingAngle={2} stroke="white" strokeWidth={2}>
                      {data.map((entry) => <Cell key={entry.key} fill={entry.color} />)}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="absolute inset-2 rounded-full border-[18px] border-[#eceef0]" />
              )}
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-serif text-2xl font-bold tabular-nums">{total.toLocaleString("en-US")}</span>
                <span className="text-[9px] uppercase tracking-wide text-slate">Total enquiries</span>
              </div>
            </div>
            <ul className="w-full space-y-2">
              {categories.map((category) => {
                const value = counts[category.key];
                const share = total ? Math.round((value / total) * 100) : 0;
                return (
                  <li key={category.key}>
                    <Link href={category.href} className="flex items-center gap-2 text-[11px] hover:underline">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: palette[category.key] }} />
                      <span className="min-w-0 flex-1 truncate">{category.label}</span>
                      <span className="font-mono tabular-nums">{value.toLocaleString("en-US")}</span>
                      <span className="w-8 text-right font-mono text-slate">{share}%</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
          <p className="mt-2 text-[9px] leading-4 text-slate">Formal quotations and orders are separate workflows and are not included in this enquiry total.</p>
        </>
      ) : (
        <p className="mt-3 text-sm text-slate">Enquiry details are not available for this role.</p>
      )}
      <div className="mt-3 grid grid-cols-2 gap-2 border-t border-platinum pt-3">
        <Link href={routes.ceo.quotes} className="rounded-md bg-[#f7f8f8] px-3 py-2 hover:bg-[#eff0f1]">
          <span className="block text-[9px] uppercase tracking-wide text-slate">Active quotations</span>
          <span className="mt-0.5 block font-serif text-lg font-semibold tabular-nums">{activeQuotes}</span>
        </Link>
        {activeOrders !== null && (
          <Link href={routes.ceo.orders} className="rounded-md bg-[#f7f8f8] px-3 py-2 hover:bg-[#eff0f1]">
            <span className="block text-[9px] uppercase tracking-wide text-slate">Active orders</span>
            <span className="mt-0.5 block font-serif text-lg font-semibold tabular-nums">{activeOrders}</span>
          </Link>
        )}
        {balanceOrders !== null && (
          <Link href={routes.ceo.orders} className="col-span-2 flex items-center justify-between rounded-md border border-platinum px-3 py-2 hover:border-slate">
            <span className="text-[10px] text-slate">Open orders with a recorded balance</span>
            <span className="font-mono text-sm font-semibold tabular-nums">{balanceOrders}</span>
          </Link>
        )}
      </div>
    </section>
  );
}
