import type { DeadlineFlag, ShipmentBoardRow, ShipmentDocumentKind, ShipmentStage } from "@/lib/db/types";

export const SHIPMENT_STAGES: ShipmentStage[] = [
  "preparing_documents",
  "at_port",
  "loaded",
  "at_sea",
  "arrived",
  "released",
];

export const SHIPMENT_STAGE_LABEL: Record<ShipmentStage, string> = {
  preparing_documents: "Preparing documents",
  at_port: "At port",
  loaded: "Loaded",
  at_sea: "At sea",
  arrived: "Arrived",
  released: "Released",
};

export const SHIPMENT_DOCUMENT_KIND_LABEL: Record<ShipmentDocumentKind, string> = {
  booking: "Booking",
  bill_of_lading: "Bill of lading",
  export_filing: "Export filing / ITN",
  other: "Other",
};

export type BoardItem = ShipmentBoardRow & { vehicleLabel?: string; destinationLabel?: string };

export const DELAY_REASON_OPTIONS = [
  "Port congestion",
  "Vessel rescheduled or rolled",
  "Customs hold",
  "Weather",
  "Documentation pending",
  "Transshipment delay",
  "Strike",
  "Other",
] as const;

export const STALE_AFTER_MS = 3 * 24 * 60 * 60 * 1000;
export const SOON_WITHIN_MS = 3 * 24 * 60 * 60 * 1000;
export const HOURS_72_MS = 72 * 60 * 60 * 1000;

/** 72-hour export deadline is always cut-off minus 72 hours (Part 1 §4.7). */
export function deadline72hFromCutoff(cutoffIso: string): string {
  return new Date(Date.parse(cutoffIso) - HOURS_72_MS).toISOString();
}

export function deadlineFlag(cutoffIso: string | null, stage: ShipmentStage, nowMs: number): DeadlineFlag {
  if (!cutoffIso) return "none";
  if (stage === "arrived" || stage === "released") return "ok";
  const deadline = Date.parse(cutoffIso) - HOURS_72_MS;
  if (deadline < nowMs) return "missed";
  if (deadline <= nowMs + SOON_WITHIN_MS) return "soon";
  return "ok";
}

export function isStale(lastActivityIso: string, stage: ShipmentStage, nowMs: number): boolean {
  if (stage === "released") return false;
  return nowMs - Date.parse(lastActivityIso) >= STALE_AFTER_MS;
}

export function toDatetimeLocal(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromDatetimeLocal(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}
