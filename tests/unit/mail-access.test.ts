import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StaffUser } from "@/lib/db/types";

vi.mock("@/lib/auth", () => ({
  requireStaff: vi.fn(),
  getStaff: vi.fn(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(),
}));

vi.mock("@/lib/email/send", () => ({
  sendDirectCustomerEmail: vi.fn(),
}));

vi.mock("@/lib/email/render", () => ({
  escapeHtml: vi.fn((value: string) => value),
}));

vi.mock("@/lib/media/files", () => ({
  BUCKETS: { renditions: "media-renditions" },
}));

vi.mock("@/lib/quote-document", () => ({
  ISSUED_BUCKET: "issued-documents",
}));

import { getStaff, requireStaff } from "@/lib/auth";
import { GET as downloadAttachment } from "@/app/api/ceo/mail/attachments/[id]/route";
import { POST as uploadAttachment } from "@/app/api/ceo/mail/attachments/route";
import { attachMailRecordFile, deleteMailDraft, saveMailDraft, sendMailDraft, setMailConversationState } from "@/app/ceo/emails/actions";
import { createAdminClient } from "@/lib/supabase/admin";

const staffRecord: StaffUser = {
  id: "123e4567-e89b-42d3-a456-426614174000",
  email: "sales@example.test",
  name: "Sales User",
  role: "sales",
  status: "active",
  authorisation_id: null,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
};

describe("Raptors Mail authorization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("requires CEO authorization before server actions access mail data", async () => {
    vi.mocked(requireStaff).mockRejectedValue(new Error("Forbidden"));
    const operations = [
      () => saveMailDraft(new FormData()),
      () => deleteMailDraft("123e4567-e89b-42d3-a456-426614174000"),
      () => setMailConversationState("123e4567-e89b-42d3-a456-426614174000", "star"),
      () => sendMailDraft("123e4567-e89b-42d3-a456-426614174000"),
      () => attachMailRecordFile("123e4567-e89b-42d3-a456-426614174000", "quotation", "123e4567-e89b-42d3-a456-426614174001"),
    ];
    for (const operation of operations) await expect(operation()).rejects.toThrow("Forbidden");
    expect(requireStaff).toHaveBeenCalledTimes(operations.length);
    expect(vi.mocked(requireStaff).mock.calls.every(([roles]) => roles?.includes("ceo"))).toBe(true);
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it("blocks non-CEO access to private attachment downloads", async () => {
    vi.mocked(getStaff).mockResolvedValue(staffRecord);
    const response = await downloadAttachment(new Request("https://raptors.example.test/api/ceo/mail/attachments/123e4567-e89b-42d3-a456-426614174000"), {
      params: Promise.resolve({ id: "123e4567-e89b-42d3-a456-426614174000" }),
    });
    expect(response.status).toBe(403);
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it("requires CEO authorization before attachment uploads", async () => {
    vi.mocked(requireStaff).mockRejectedValue(new Error("Forbidden"));
    const response = uploadAttachment(new Request("https://raptors.example.test/api/ceo/mail/attachments", { method: "POST" }));
    await expect(response).rejects.toThrow("Forbidden");
    expect(requireStaff).toHaveBeenCalledWith(["ceo"]);
    expect(createAdminClient).not.toHaveBeenCalled();
  });
});
