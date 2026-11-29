import type { InvoiceDocStatus, OrderOverrideStep, OrderStatus, PaymentKind } from "@/lib/db/types";

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  awaiting_deposit: "Awaiting payment",
  deposit_received: "Part paid",
  paid_in_full: "Paid in full",
  preparing_documents: "Preparing documents",
  export_in_progress: "Export in progress",
  shipped: "Shipped",
  arrived: "Arrived",
  closed: "Closed",
  cancelled: "Cancelled",
};

export const INVOICE_STATUS_LABEL: Record<InvoiceDocStatus, string> = {
  draft: "Draft",
  previewed: "Previewed",
  sent: "Sent",
};

export const PAYMENT_KIND_LABEL: Record<PaymentKind, string> = {
  deposit: "Deposit",
  part_payment: "Part payment",
  balance: "Balance",
  refund: "Refund",
  write_off: "Write-off",
};

export const OVERRIDE_STEP_LABEL: Record<OrderOverrideStep, string> = {
  buy_vehicle: "Buy the vehicle",
  book_shipping: "Book shipping",
  release_documents: "Release documents",
};

export const ORDER_STEPS = ["Invoice sent", "Deposit", "Balance", "Purchase", "Ship"] as const;

export const LATER_ORDER_STATUSES: OrderStatus[] = [
  "preparing_documents",
  "export_in_progress",
  "shipped",
  "arrived",
  "closed",
];

export type MoneyPosition = {
  paidCents: number;
  balanceCents: number;
  shortfallCents: number;
  depositOutstandingCents: number;
  payInFull: boolean;
  paidInFull: boolean;
  depositMet: boolean;
};

/** Paid-to-date, balance and shortfall from integer cents. Deposit of 0 means pay in full. */
export function moneyPosition(paidCents: number, totalCents: number, depositCents: number): MoneyPosition {
  const balanceCents = totalCents - paidCents;
  const shortfallCents = Math.max(0, balanceCents);
  const payInFull = depositCents === 0;
  const depositOutstandingCents = payInFull ? shortfallCents : Math.max(0, depositCents - paidCents);
  return {
    paidCents,
    balanceCents,
    shortfallCents,
    depositOutstandingCents,
    payInFull,
    paidInFull: paidCents >= totalCents && totalCents > 0,
    depositMet: payInFull ? paidCents >= totalCents : paidCents >= depositCents,
  };
}

export function depositSchedule(totalCents: number, depositCents: number): { depositCents: number; balanceCents: number; payInFull: boolean } {
  const deposit = Math.max(0, Math.min(depositCents, totalCents));
  return { depositCents: deposit, balanceCents: totalCents - deposit, payInFull: deposit === 0 };
}

export function orderStepIndex(status: OrderStatus, invoiceSent: boolean, paidCents: number, depositCents: number): number {
  if (status === "cancelled") return 0;
  if (!invoiceSent) return 0;
  if (status === "shipped" || status === "arrived" || status === "closed") return 4;
  if (status === "preparing_documents" || status === "export_in_progress" || status === "paid_in_full") return 3;
  if (depositCents === 0) return paidCents > 0 ? 3 : 1;
  if (paidCents >= depositCents) return 2;
  return 1;
}

export function wireReady(settings: {
  bank_name: string | null;
  account_name: string | null;
  account_number: string | null;
}): boolean {
  return Boolean(settings.bank_name?.trim() && settings.account_name?.trim() && settings.account_number?.trim());
}
