"use client";

import Link from "next/link";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ActivityPoint, DashboardPeriod } from "@/lib/ceo-dashboard";
import { routes } from "@/lib/routes";

const periods: Array<{ value: DashboardPeriod; label: string }> = [
  { value: "7d", label: "7D" },
  { value: "30d", label: "30D" },
  { value: "90d", label: "90D" },
  { value: "1y", label: "1Y" },
];

const series = [
  { key: "enquiries", label: "Enquiries", color: "#C62838" },
  { key: "sourcing", label: "Sourcing requests", color: "#68717B" },
  { key: "quotations", label: "Formal quotations", color: "#24272B" },
  { key: "orders", label: "Orders", color: "#8C6D54" },
] as const;

export function BusinessActivityChart({
  points,
  period,
  visibleSeries,
}: {
  points: ActivityPoint[];
  period: DashboardPeriod;
  visibleSeries: string[];
}) {
  const hasActivity = points.some((point) => visibleSeries.some((key) => point[key as keyof ActivityPoint] !== 0));

  return (
    <section className="rounded-panel border border-platinum bg-white p-4 sm:p-5" aria-labelledby="activity-heading">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 id="activity-heading" className="border-l-[3px] border-crimson pl-3 font-serif text-xl font-semibold">Business Activity</h2>
          <p className="mt-1 text-xs text-slate">New records created in each period.</p>
        </div>
        <nav aria-label="Business activity period" className="flex flex-wrap gap-1 rounded-md bg-[#f3f4f5] p-1">
          {periods.map((option) => (
            <Link
              key={option.value}
              href={`${routes.ceo.home}?period=${option.value}`}
              aria-current={period === option.value ? "page" : undefined}
              aria-label={option.value === "1y" ? "Activity for one year" : `Activity for ${option.label}`}
              className={`rounded px-2.5 py-1.5 text-[11px] font-semibold sm:px-3 ${period === option.value ? "bg-crimson text-white shadow-sm" : "text-slate hover:bg-white hover:text-charcoal"}`}
            >
              {option.label}
            </Link>
          ))}
        </nav>
      </div>
      {hasActivity ? (
        <div className="mt-3 h-[145px] w-full" role="img" aria-label="Business record activity over time">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={points} margin={{ top: 12, right: 12, bottom: 4, left: -18 }}>
              <CartesianGrid stroke="#e9eaec" strokeDasharray="3 4" vertical={false} />
              <XAxis dataKey="axisLabel" tick={{ fill: "#68717B", fontSize: 10 }} tickLine={false} axisLine={{ stroke: "#d8dade" }} minTickGap={18} />
              <YAxis allowDecimals={false} tick={{ fill: "#68717B", fontSize: 10 }} tickLine={false} axisLine={false} width={34} />
              <Tooltip
                labelFormatter={(_label, payload) => payload?.[0]?.payload?.label ?? _label}
                contentStyle={{ border: "1px solid #e1e3e5", borderRadius: 6, fontSize: 12 }}
                labelStyle={{ color: "#24272B", fontWeight: 600, marginBottom: 4 }}
              />
              <Legend verticalAlign="bottom" height={32} wrapperStyle={{ fontSize: 10, paddingTop: 6 }} />
              {series.filter((item) => visibleSeries.includes(item.key)).map((item) => (
                <Line key={item.key} type="monotone" dataKey={item.key} name={item.label} stroke={item.color} strokeWidth={2} dot={{ r: 2, strokeWidth: 0 }} activeDot={{ r: 4 }} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="mt-4 flex min-h-[145px] flex-col items-center justify-center rounded-md border border-dashed border-platinum bg-[#fafafa] px-5 text-center">
          <svg aria-hidden viewBox="0 0 32 32" className="h-8 w-8 text-silver" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M4 26h24M7 22l6-6 4 3 8-10" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M20 9h5v5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <p className="mt-3 text-sm font-semibold">No activity in this period</p>
          <p className="mt-1 max-w-sm text-xs leading-5 text-slate">When records are created, their actual activity will appear here. No historical values are estimated.</p>
        </div>
      )}
      <p className="mt-2 text-[10px] leading-4 text-slate">Sourcing and quote requests are included in Enquiries; these lines are subsets, not additional records.</p>
    </section>
  );
}
