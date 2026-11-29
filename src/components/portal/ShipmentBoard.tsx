import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import type { ShipmentBoardRow, ShipmentStage } from "@/lib/db/types";
import { formatDateTime } from "@/lib/format";
import { type BoardItem, SHIPMENT_STAGE_LABEL, SHIPMENT_STAGES } from "@/lib/shipments";

export function ShipmentFlags({ row }: { row: ShipmentBoardRow }) {
  return (
    <div className="mt-2 flex flex-wrap gap-1">
      {row.deadline_flag === "missed" && <Chip tone="brand">Deadline missed</Chip>}
      {row.deadline_flag === "soon" && <Chip tone="warning">Deadline soon</Chip>}
      {row.stale && <Chip tone="warning">No update 3+ days</Chip>}
      {row.delayed && <Chip tone="outline">Delay</Chip>}
    </div>
  );
}

export function ShipmentBoard({
  rows,
  hrefFor,
  empty = "No shipments yet.",
}: {
  rows: BoardItem[];
  hrefFor: (id: string) => string;
  empty?: string;
}) {
  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        <Chip tone="brand">72-hour deadline missed</Chip>
        <Chip tone="warning">Deadline within 3 days</Chip>
        <Chip tone="warning">No update for 3 days</Chip>
        <Chip tone="outline">Delay reported</Chip>
      </div>
      <div className="flex gap-4 overflow-x-auto pb-4">
        {SHIPMENT_STAGES.map((col) => {
          const items = rows.filter((s) => s.stage === col);
          return (
            <section key={col} aria-label={SHIPMENT_STAGE_LABEL[col]} className="w-72 shrink-0">
              <h2 className="eyebrow mb-3 flex justify-between !text-charcoal">
                {SHIPMENT_STAGE_LABEL[col]} <span className="tabular">{items.length}</span>
              </h2>
              <ul className="flex flex-col gap-3">
                {items.map((s) => (
                  <li key={s.id}>
                    <ShipmentCard row={s} href={hrefFor(s.id)} />
                  </li>
                ))}
                {items.length === 0 && (
                  <li className="rounded-panel border border-dashed border-silver p-4 text-sm text-slate">None</li>
                )}
              </ul>
            </section>
          );
        })}
      </div>
      {rows.length === 0 && <p className="text-sm text-slate">{empty}</p>}
    </>
  );
}

function ShipmentCard({ row, href }: { row: BoardItem; href: string }) {
  return (
    <Card className="relative p-4">
      <Link href={href} className="font-mono text-sm font-semibold after:absolute after:inset-0 hover:underline">
        {row.reference}
      </Link>
      {row.vehicleLabel && <p className="mt-1 text-sm font-medium">{row.vehicleLabel}</p>}
      {row.destinationLabel && <p className="text-sm text-slate">{row.destinationLabel}</p>}
      {row.vessel_cutoff_at && (
        <p className="mt-2 text-xs">
          Cut-off {formatDateTime(row.vessel_cutoff_at)}
          {row.deadline_72h_at && (
            <>
              {" "}
              · 72 h: <span className="font-semibold">{formatDateTime(row.deadline_72h_at)}</span>
            </>
          )}
        </p>
      )}
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-platinum" aria-hidden>
        <div
          className="h-full bg-charcoal"
          style={{ width: `${row.checklist_total ? (row.checklist_done / row.checklist_total) * 100 : 0}%` }}
        />
      </div>
      <p className="mt-1 text-xs text-slate">
        Checklist {row.checklist_done}/{row.checklist_total} · updated {formatDateTime(row.last_activity_at)}
      </p>
      <ShipmentFlags row={row} />
    </Card>
  );
}

export function exceptionRows(rows: BoardItem[]) {
  return rows.filter((s) => s.deadline_flag === "missed" || s.deadline_flag === "soon" || s.stale || s.delayed);
}

export function stageLabel(stage: ShipmentStage) {
  return SHIPMENT_STAGE_LABEL[stage];
}
