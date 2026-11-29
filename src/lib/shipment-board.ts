import type { Destination, ShipmentBoardRow, Vehicle } from "@/lib/db/types";
import { vehicleTitle } from "@/lib/inventory";
import type { BoardItem } from "@/lib/shipments";

export function decorateBoard(
  rows: ShipmentBoardRow[],
  vehicles: Pick<Vehicle, "id" | "year" | "make" | "model">[],
  destinations: Pick<Destination, "id" | "country" | "port">[],
): BoardItem[] {
  const vehicleMap = new Map(vehicles.map((v) => [v.id, vehicleTitle(v)]));
  const destMap = new Map(destinations.map((d) => [d.id, `${d.port}, ${d.country}`]));
  return rows.map((row) => ({
    ...row,
    vehicleLabel: vehicleMap.get(row.vehicle_id),
    destinationLabel: row.destination_id ? destMap.get(row.destination_id) : undefined,
  }));
}
