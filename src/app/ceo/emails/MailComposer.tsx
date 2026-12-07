"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { MailAttachment, MailDraft } from "@/lib/db/types";
import { attachMailRecordFile, deleteMailDraft, saveMailDraft, sendMailDraft, type MailAttachmentSource } from "@/app/ceo/emails/actions";

type ComposerAttachment = Pick<MailAttachment, "id" | "filename" | "mime_type" | "byte_size">;

type Props = {
  draft?: MailDraft | null;
  attachments?: ComposerAttachment[];
  attachmentSources?: MailAttachmentSource[];
  enquiryId?: string | null;
  customerName?: string | null;
  customerEmail?: string | null;
  defaultSubject?: string;
  returnHref?: string;
};

function Icon({ path }: { path: string }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg>;
}

export function MailComposer({
  draft,
  attachments: initialAttachments = [],
  attachmentSources = [],
  enquiryId = null,
  customerName = null,
  customerEmail = null,
  defaultSubject = "",
  returnHref = "/ceo/emails",
}: Props) {
  const router = useRouter();
  const draftIdRef = useRef<string | null>(draft?.id ?? null);
  const [to, setTo] = useState((draft?.to_emails ?? (customerEmail ? [customerEmail] : [])).join(", "));
  const [cc, setCc] = useState((draft?.cc_emails ?? []).join(", "));
  const [bcc, setBcc] = useState((draft?.bcc_emails ?? []).join(", "));
  const [subject, setSubject] = useState(draft?.subject || defaultSubject);
  const [message, setMessage] = useState(draft?.text_body ?? "");
  const [attachments, setAttachments] = useState<ComposerAttachment[]>(initialAttachments);
  const [sourceKey, setSourceKey] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const saveTimerRef = useRef<number | null>(null);

  const cancelScheduledSave = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
  }, []);

  const save = useCallback(async () => {
    const form = new FormData();
    if (draftIdRef.current) form.set("draft_id", draftIdRef.current);
    if (enquiryId) form.set("enquiry_id", enquiryId);
    form.set("to", to);
    form.set("cc", cc);
    form.set("bcc", bcc);
    form.set("subject", subject);
    form.set("message", message);
    try {
      const result = await saveMailDraft(form);
      if (result.error) {
        setError(result.error);
        setStatus("");
        return null;
      }
      if (result.draftId) {
        const isNewDraft = draftIdRef.current === null;
        draftIdRef.current = result.draftId;
        if (isNewDraft) {
          const url = new URL(window.location.href);
          url.searchParams.set("draft", result.draftId);
          url.searchParams.set("compose", "1");
          router.replace(`${url.pathname}${url.search}`, { scroll: false });
        }
      }
      setError("");
      setStatus("Saved");
      return result.draftId ?? draftIdRef.current;
    } catch (saveError) {
      setError(saveError instanceof Error ? `Draft save failed: ${saveError.message}` : "Draft save failed.");
      setStatus("");
      return null;
    }
  }, [bcc, cc, enquiryId, message, router, subject, to]);

  useEffect(() => {
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      startTransition(async () => { await save(); });
    }, 750);
    return cancelScheduledSave;
  }, [cancelScheduledSave, save]);

  const upload = async (file: File) => {
    setError("");
    cancelScheduledSave();
    try {
      const id = await save();
      if (!id) return;
      const form = new FormData();
      form.set("draft_id", id);
      form.set("file", file);
      const response = await fetch("/api/ceo/mail/attachments", { method: "POST", body: form });
      const result = await response.json() as { attachment?: ComposerAttachment; error?: string };
      const attachment = result.attachment;
      if (!response.ok || !attachment) {
        setError(result.error ?? "The attachment could not be uploaded.");
        return;
      }
      setAttachments((current) => [...current, attachment]);
      setStatus("Attachment uploaded");
    } catch (uploadError) {
      setError(uploadError instanceof Error ? `Attachment upload failed: ${uploadError.message}` : "Attachment upload failed.");
    }
  };

  const removeAttachment = (id: string) => {
    setError("");
    startTransition(async () => {
      try {
        const response = await fetch("/api/ceo/mail/attachments", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ attachmentId: id }),
        });
        const result = await response.json() as { error?: string };
        if (!response.ok) {
          setError(result.error ?? "The attachment could not be removed.");
          return;
        }
        setAttachments((current) => current.filter((file) => file.id !== id));
        setStatus("Attachment removed");
      } catch (removeError) {
        setError(removeError instanceof Error ? `Attachment removal failed: ${removeError.message}` : "Attachment removal failed.");
      }
    });
  };

  const attachRecord = () => {
    const [kind, id] = sourceKey.split(":", 2);
    if (!id || (kind !== "quotation" && kind !== "invoice" && kind !== "vehicle_image")) {
      setError("Choose a quotation, invoice, or inventory photo to attach.");
      return;
    }
    setError("");
    cancelScheduledSave();
    startTransition(async () => {
      try {
        const draftId = await save();
        if (!draftId) return;
        const result = await attachMailRecordFile(draftId, kind, id);
        const attachment = result.attachment;
        if (result.error || !attachment) {
          setError(result.error ?? "The record file could not be attached.");
          return;
        }
        setAttachments((current) => [...current, attachment]);
        setStatus("Record attachment added");
      } catch (attachError) {
        setError(attachError instanceof Error ? `Record attachment failed: ${attachError.message}` : "Record attachment failed.");
      }
    });
  };

  const discard = () => {
    cancelScheduledSave();
    const id = draftIdRef.current;
    if (!id) {
      router.push(returnHref);
      return;
    }
    startTransition(async () => {
      try {
        const result = await deleteMailDraft(id);
        if (result.error) {
          setError(result.error);
          return;
        }
        router.push(returnHref);
        router.refresh();
      } catch (deleteError) {
        setError(deleteError instanceof Error ? `Draft discard failed: ${deleteError.message}` : "Draft discard failed.");
      }
    });
  };

  const send = () => {
    cancelScheduledSave();
    setError("");
    startTransition(async () => {
      try {
        const id = await save();
        if (!id) return;
        const result = await sendMailDraft(id);
        if (result.error) {
          setError(result.error);
          return;
        }
        if (result.conversationId) {
          router.push(`/ceo/emails?folder=sent&conversation=${encodeURIComponent(result.conversationId)}`);
        } else {
          router.push(returnHref);
        }
        router.refresh();
      } catch (sendError) {
        setError(sendError instanceof Error ? `Send could not be completed: ${sendError.message}` : "Send could not be completed.");
      }
    });
  };

  const close = () => {
    cancelScheduledSave();
    startTransition(async () => {
      const id = await save();
      if (!id) return;
      router.push(returnHref);
      router.refresh();
    });
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#15171a]/55 p-3 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="mail-compose-title">
      <section className="flex max-h-[min(90vh,900px)] w-full max-w-[760px] flex-col overflow-hidden rounded-xl border border-[#dfe2e7] bg-white shadow-2xl">
        <header className="flex items-center justify-between bg-[#24272b] px-5 py-4 text-white">
          <div>
            <h2 id="mail-compose-title" className="font-display text-lg font-semibold">New Message</h2>
            {customerName && <p className="mt-0.5 text-xs text-white/65">To {customerName}{enquiryId ? " · linked to enquiry" : ""}</p>}
          </div>
          <button type="button" onClick={close} disabled={busy} aria-label="Close compose" className="rounded-md p-2 text-white/80 hover:bg-white/10 hover:text-white disabled:opacity-50">
            <Icon path="M6 6l12 12M18 6 6 18" />
          </button>
        </header>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-5">
          <label className="grid grid-cols-[52px_1fr] items-center gap-3 border-b border-[#e5e7eb] pb-2 text-sm">
            <span className="text-slate">To</span>
            <input value={to} onChange={(event) => { setTo(event.target.value); setStatus("Saving…"); }} placeholder="name@example.com, another@example.com" className="min-w-0 bg-transparent py-2 outline-none" autoComplete="email" />
          </label>
          <label className="grid grid-cols-[52px_1fr] items-center gap-3 border-b border-[#e5e7eb] pb-2 text-sm">
            <span className="text-slate">Cc</span>
            <input value={cc} onChange={(event) => { setCc(event.target.value); setStatus("Saving…"); }} placeholder="Optional" className="min-w-0 bg-transparent py-2 outline-none" />
          </label>
          <label className="grid grid-cols-[52px_1fr] items-center gap-3 border-b border-[#e5e7eb] pb-2 text-sm">
            <span className="text-slate">Bcc</span>
            <input value={bcc} onChange={(event) => { setBcc(event.target.value); setStatus("Saving…"); }} placeholder="Optional" className="min-w-0 bg-transparent py-2 outline-none" />
          </label>
          <label className="grid grid-cols-[52px_1fr] items-center gap-3 border-b border-[#e5e7eb] pb-2 text-sm">
            <span className="text-slate">Subject</span>
            <input value={subject} onChange={(event) => { setSubject(event.target.value); setStatus("Saving…"); }} maxLength={200} className="min-w-0 bg-transparent py-2 outline-none" />
          </label>
          <label className="block text-sm">
            <span className="sr-only">Message</span>
            <textarea value={message} onChange={(event) => { setMessage(event.target.value); setStatus("Saving…"); }} maxLength={10000} placeholder="Write your message..." className="min-h-48 w-full resize-y bg-transparent py-3 leading-6 outline-none" />
          </label>
          {attachmentSources.length > 0 && (
            <div className="flex flex-col gap-2 border-t border-[#e5e7eb] pt-3 sm:flex-row">
              <label className="min-w-0 flex-1">
                <span className="sr-only">Attach an existing business record</span>
                <select value={sourceKey} onChange={(event) => setSourceKey(event.target.value)} className="h-10 w-full rounded-lg border border-[#dfe2e7] bg-white px-3 text-sm">
                  <option value="">Attach existing quotation, invoice, or vehicle image</option>
                  {attachmentSources.map((source) => (
                    <option key={`${source.kind}:${source.id}`} value={`${source.kind}:${source.id}`}>{source.label} — {source.details}</option>
                  ))}
                </select>
              </label>
              <button type="button" onClick={attachRecord} disabled={busy || !sourceKey} className="rounded-lg border border-[#dfe2e7] px-4 py-2 text-sm font-semibold hover:bg-[#f4f5f6] disabled:opacity-50">
                Attach record
              </button>
            </div>
          )}
          {attachments.length > 0 && (
            <ul aria-label="Attachments" className="space-y-2 border-t border-[#e5e7eb] pt-3">
              {attachments.map((file) => (
                <li key={file.id} className="flex items-center gap-3 rounded-lg bg-[#f1f2f5] px-3 py-2 text-sm">
                  <Icon path="M5 3h9l5 5v13H5V3Zm9 0v5h5" />
                  <a href={`/api/ceo/mail/attachments/${file.id}`} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate font-medium hover:underline">{file.filename}</a>
                  <span className="shrink-0 text-xs text-slate">{Math.max(1, Math.round(file.byte_size / 1024))} KB</span>
                  <button type="button" onClick={() => removeAttachment(file.id)} disabled={busy} aria-label={`Remove ${file.filename}`} className="rounded px-2 py-1 text-slate hover:bg-white hover:text-crimson disabled:opacity-50">Remove</button>
                </li>
              ))}
            </ul>
          )}
          {error && <p role="alert" className="text-sm text-crimson">{error}</p>}
        </div>
        <footer className="flex flex-wrap items-center gap-3 border-t border-[#e5e7eb] px-5 py-4">
          <button type="button" onClick={send} disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-crimson px-5 py-3 text-sm font-semibold text-white hover:bg-crimson-dark disabled:opacity-50">
            <Icon path="m3 3 18 9-18 9 3-9-3-9Zm3 9h15" /> {busy ? "Working…" : "Send"}
          </button>
          <button type="button" onClick={() => inputRef.current?.click()} disabled={busy} className="inline-flex items-center gap-2 rounded-lg border border-[#dfe2e7] px-4 py-3 text-sm font-semibold hover:bg-[#f4f5f6] disabled:opacity-50">
            <Icon path="m8 12 6-6a3 3 0 0 1 4 4l-8 8a5 5 0 0 1-7-7l8-8" /> Attach
          </button>
          <input ref={inputRef} type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void upload(file);
            event.target.value = "";
          }} />
          <button type="button" onClick={() => startTransition(async () => { await save(); })} disabled={busy} className="rounded-lg border border-[#dfe2e7] px-4 py-3 text-sm font-semibold hover:bg-[#f4f5f6] disabled:opacity-50">Save draft</button>
          <button type="button" onClick={discard} disabled={busy} className="ml-auto rounded-lg px-3 py-3 text-sm font-medium text-slate hover:bg-[#f4f5f6] disabled:opacity-50">Discard</button>
          <span aria-live="polite" className="w-full text-right text-xs text-slate">{busy ? "Saving…" : status}</span>
        </footer>
      </section>
    </div>
  );
}
