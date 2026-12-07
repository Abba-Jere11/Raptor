import type { DashboardNotificationSource } from "@/lib/db/types";

export type DashboardNotification = {
  sourceType: DashboardNotificationSource;
  sourceId: string;
  title: string;
  description: string;
  occurredAt: string;
  href: string;
  unread: boolean;
};

export function dashboardNotificationKey(sourceType: DashboardNotificationSource, sourceId: string) {
  return `${sourceType}:${sourceId}`;
}
