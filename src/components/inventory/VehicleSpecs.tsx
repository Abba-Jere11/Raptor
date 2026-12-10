import type { PublicVehicle } from "@/lib/db/types";
import { titleStatusLabel } from "@/lib/inventory";
import { VehicleSpecTabs, type VehicleSpecGroup } from "./VehicleSpecTabs";

type PublicVehicleDetails = Omit<PublicVehicle, "vin">;
type Spec = { label: string; value: string; mono?: boolean };

function keep(rows: Array<{ label: string; value: string | null; mono?: boolean } | false | null | undefined>): Spec[] {
  return rows.filter((row): row is Spec => Boolean(row && row.value));
}

function groups(vehicle: PublicVehicleDetails, publicDocumentCount: number): VehicleSpecGroup[] {
  return [
    {
      id: "identity",
      title: "Identity",
      rows: keep([
        { label: "Make", value: vehicle.make },
        { label: "Model", value: vehicle.model },
        { label: "Trim", value: vehicle.trim },
        { label: "Body", value: vehicle.body === "Others" && vehicle.body_description
          ? `Others - ${vehicle.body_description}`
          : vehicle.body },
        { label: "Exterior", value: vehicle.exterior },
        { label: "Interior", value: vehicle.interior },
        { label: "Stock reference", value: vehicle.stock_number, mono: true },
      ]),
    },
    {
      id: "performance",
      title: "Performance",
      rows: keep([
        { label: "Engine", value: vehicle.engine },
        { label: "Power", value: vehicle.horsepower === null ? vehicle.power : `${vehicle.horsepower} ${vehicle.horsepower_unit}` },
        { label: "Torque", value: vehicle.torque === null ? null : `${vehicle.torque} ${vehicle.torque_unit}` },
        { label: "Transmission", value: vehicle.transmission },
        { label: "Drivetrain", value: vehicle.drivetrain },
        { label: "Fuel", value: vehicle.fuel },
      ]),
    },
    {
      id: "condition",
      title: "Condition & records",
      rows: keep([
        { label: "Vehicle condition", value: vehicle.vehicle_condition === "pre_owned" ? "Pre-owned" : vehicle.vehicle_condition === "new" ? "New" : null },
        { label: "Title", value: titleStatusLabel(vehicle.title_status) },
        { label: "Location", value: vehicle.location },
        { label: "Mileage unit", value: vehicle.mileage_unit === "km" ? "Kilometres" : "Miles" },
        { label: "Availability", value: vehicle.status === "available" ? "Available" : vehicle.status === "reserved" ? "Reserved" : "Sold" },
        vehicle.export_ready && { label: "Export", value: "Export-ready" },
        publicDocumentCount > 0 && { label: "Public documents", value: String(publicDocumentCount) },
      ]),
    },
    ...(vehicle.specifications.length > 0 ? [{
      id: "specifications",
      title: "Specifications",
      rows: vehicle.specifications.map((specification) => ({ label: specification.name, value: specification.value })),
    }] : []),
  ]
    .filter((group) => group.rows.length > 0)
    .map((group) => ({ id: group.id, title: group.title, rows: group.rows }));
}

/** Specification groups for the public vehicle page. */
export function VehicleSpecs({ vehicle, publicDocumentCount }: { vehicle: PublicVehicleDetails; publicDocumentCount: number }) {
  const detail = groups(vehicle, publicDocumentCount);
  if (detail.length === 0) return null;

  return (
    <div data-reveal>
      <VehicleSpecTabs groups={detail} />
    </div>
  );
}
