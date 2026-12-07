import { enquiryCategory, SOURCING_FIELDS, type EnquiryCategory } from "@/lib/enquiries";
import type { Customer, Enquiry, SourcingDetails, Vehicle } from "@/lib/db/types";
import { vehicleTitle } from "@/lib/quotes";

export type MailEnquiry = {
  enquiry: Enquiry;
  customer: Customer;
  vehicle: Pick<Vehicle, "id" | "year" | "make" | "model" | "trim" | "stock_number"> | null;
  sourcing: SourcingDetails | null;
};

export function filterMailEnquiries(rows: MailEnquiry[], category: EnquiryCategory | "all" | "other", query: string): MailEnquiry[] {
  const search = query.trim().toLocaleLowerCase();
  return rows.filter(({ enquiry, customer, vehicle, sourcing }) => {
    if (category === "other") return false;
    if (category !== "all" && enquiryCategory(enquiry) !== category) return false;
    if (!search) return true;
    const text = [
      customer.name, customer.email, enquiry.reference, enquiry.subject, enquiry.message,
      enquiry.vehicle_snapshot, enquiry.vehicle_stock_snapshot,
      vehicle && vehicleTitle(vehicle), vehicle?.stock_number,
      ...(sourcing ? SOURCING_FIELDS.map(([key]) => sourcing[key]) : []),
    ].filter(Boolean).join(" ").toLocaleLowerCase();
    return text.includes(search);
  });
}
