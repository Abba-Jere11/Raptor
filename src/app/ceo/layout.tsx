import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";

export const metadata: Metadata = { robots: { index: false, follow: false, nocache: true } };

export default async function CeoLayout({ children }: { children: React.ReactNode }) {
  const { staff } = await requireStaff(["ceo", "sales", "finance"]);
  return (
    <div>
      {children}
      <span className="sr-only">Signed in as {staff.name}</span>
    </div>
  );
}
