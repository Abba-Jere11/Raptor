"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { MailAttachment, MailDraft } from "@/lib/db/types";
import { attachMailRecordFile, saveMailDraft, sendMailDraft, type MailAttachmentSource } from "@/app/ceo/emails/actions";
import { searchDocumentsForMail } from "@/app/ceo/documents/actions";

type ComposerAttachment = Pick<MailAttachment, "id" | "filename" | "mime_type" | "byte_size">;
type ComposeMode = MailDraft["compose_mode"];

type Props = {
  draft?: MailDraft | null;
  attachments?: ComposerAttachment[];
  attachmentSources?: MailAttachmentSource[];
  enquiryId?: string | null;
  conversationId?: string | null;
  customerName?: string | null;
  customerEmail?: string | null;
  defaultSubject?: string;
  defaultTo?: string[];
  defaultCc?: string[];
  defaultBcc?: string[];
  initialHtmlBody?: string;
  initialTextBody?: string;
  inReplyTo?: string | null;
  referencesHeader?: string | null;
  mode?: ComposeMode;
  returnHref?: string;
  initialRecordSources?: MailAttachmentSource[];
};

function plainTextHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/\r\n|\r|\n/g, "<br>");
}

function Icon({ path }: { path: string }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg>;
}

const FORMATS = [
  { command: "bold", label: "Bold", icon: <strong>B</strong> },
  { command: "italic", label: "Italic", icon: <em>I</em> },
  { command: "underline", label: "Underline", icon: <u>U</u> },
  { command: "insertUnorderedList", label: "Bulleted list", icon: "• List" },
  { command: "insertOrderedList", label: "Numbered list", icon: "1. List" },
] as const;

const MODE_TITLE: Record<ComposeMode, string> = {
  compose: "New Message",
  reply: "Reply",
  replyAll: "Reply All",
  forward: "Forward",
};

export function MailComposer({
  draft,
  attachments: initialAttachments = [],
  attachmentSources = [],
  enquiryId = null,
  conversationId = null,
  customerName = null,
  customerEmail = null,
  defaultSubject = "",
  defaultTo = [],
  defaultCc = [],
  defaultBcc = [],
  initialHtmlBody = "",
  initialTextBody = "",
  inReplyTo = null,
  referencesHeader = null,
  mode = "compose",
  returnHref = "/ceo/emails",
  initialRecordSources = [],
}: Props) {
  const router = useRouter();
  const composeMode = draft?.compose_mode ?? mode;
  const draftIdRef = useRef<string | null>(draft?.id ?? null);
  const editorRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const editorInitializedRef = useRef(false);
  const initialHtml = draft
    ? draft.html_body || plainTextHtml(draft.text_body)
    : initialHtmlBody;
  const initialHtmlRef = useRef(initialHtml);
  const initialTo = draft
    ? draft.to_emails
    : composeMode === "reply" || composeMode === "replyAll"
      ? defaultTo.length ? defaultTo : (customerEmail ? [customerEmail] : [])
      : defaultTo;
  const initialCc = draft ? draft.cc_emails : composeMode === "replyAll" ? defaultCc : [];
  const initialBcc = draft ? draft.bcc_emails : composeMode === "replyAll" ? defaultBcc : [];
  const [to, setTo] = useState(initialTo.join(", "));
  const [cc, setCc] = useState(initialCc.join(", "));
  const [bcc, setBcc] = useState(initialBcc.join(", "));
  const [subject, setSubject] = useState(draft ? draft.subject : defaultSubject);
  const [message, setMessage] = useState(draft ? draft.text_body : composeMode === "compose" ? "" : initialTextBody);
  const [htmlBody, setHtmlBody] = useState(initialHtml);
  const [attachments, setAttachments] = useState<ComposerAttachment[]>(initialAttachments);
  const [sourceKey, setSourceKey] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);
  const [closePrompt, setClosePrompt] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<{ key: string; file: File }[]>([]);
  const [removedAttachmentIds, setRemovedAttachmentIds] = useState<string[]>([]);
  const [pendingRecordSources, setPendingRecordSources] = useState<MailAttachmentSource[]>(initialRecordSources);
  const [documentQuery, setDocumentQuery] = useState("");
  const [documentHits, setDocumentHits] = useState<{ id: string; label: string; details: string }[]>([]);
  const [busy, startTransition] = useTransition();
  const baselineRef = useRef({
    to: initialTo.join(", "),
    cc: initialCc.join(", "),
    bcc: initialBcc.join(", "),
    subject: draft ? draft.subject : defaultSubject,
    message: draft ? draft.text_body : composeMode === "compose" ? "" : initialTextBody,
    htmlBody: initialHtml,
    attachmentIds: initialAttachments.map((file) => file.id),
  });
  const savedInReplyTo = draft ? draft.in_reply_to ?? "" : inReplyTo ?? "";
  const savedReferencesHeader = draft ? draft.references_header ?? "" : referencesHeader ?? "";
  const setEditorElement = useCallback((editor: HTMLDivElement | null) => {
    editorRef.current = editor;
    if (editor && !editorInitializedRef.current) {
      editor.innerHTML = initialHtmlRef.current;
      editorInitializedRef.current = true;
    }
  }, []);

  useEffect(() => {
    const baseline = baselineRef.current;
    const changed =
      to !== baseline.to ||
      cc !== baseline.cc ||
      bcc !== baseline.bcc ||
      subject !== baseline.subject ||
      message !== baseline.message ||
      htmlBody !== baseline.htmlBody ||
      pendingFiles.length > 0 ||
      removedAttachmentIds.length > 0 ||
      pendingRecordSources.length > 0;
    setDirty(changed);
  }, [attachments, bcc, cc, htmlBody, message, pendingFiles, pendingRecordSources, removedAttachmentIds, subject, to]);

  const updateBody = () => {
    const editor = editorRef.current;
    if (!editor) return;
    setHtmlBody(editor.innerHTML);
    setMessage(editor.innerText.replace(/\u00a0/g, " "));
    setDirty(true);
    setStatus("");
  };

  const save = useCallback(async () => {
    const form = new FormData();
    if (draftIdRef.current) form.set("draft_id", draftIdRef.current);
    if (enquiryId) form.set("enquiry_id", enquiryId);
    if (conversationId) form.set("conversation_id", conversationId);
    form.set("compose_mode", composeMode);
    form.set("in_reply_to", savedInReplyTo);
    form.set("references_header", savedReferencesHeader);
    form.set("to", to);
    form.set("cc", cc);
    form.set("bcc", bcc);
    form.set("subject", subject);
    form.set("message", message);
    form.set("html_body", htmlBody);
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
  }, [bcc, cc, composeMode, conversationId, enquiryId, htmlBody, message, router, savedInReplyTo, savedReferencesHeader, subject, to]);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setError("");
    try {
      const selectedFiles = Array.from(files);
      const currentTotal = attachments
        .filter((file) => !removedAttachmentIds.includes(file.id))
        .reduce((total, file) => total + file.byte_size, 0)
        + pendingFiles.reduce((total, item) => total + item.file.size, 0);
      const selectedTotal = selectedFiles.reduce((total, file) => total + file.size, 0);
      if (currentTotal + selectedTotal > 20 * 1024 * 1024) {
        setError("Combined attachments must be 20 MB or smaller.");
        return;
      }
      setPendingFiles((current) => [
        ...current,
        ...selectedFiles.map((file) => ({ key: `${file.name}:${file.size}:${file.lastModified}:${crypto.randomUUID()}`, file })),
      ]);
      setDirty(true);
      setStatus("");
    } catch (uploadError) {
      setError(uploadError instanceof Error ? `Attachment upload failed: ${uploadError.message}` : "Attachment upload failed.");
    }
  };

  const removeAttachment = (id: string) => {
    setError("");
    setRemovedAttachmentIds((current) => current.includes(id) ? current : [...current, id]);
    setDirty(true);
    setStatus("");
  };

  const attachRecord = () => {
    const [kind, id] = sourceKey.split(":", 2);
    if (!id || (kind !== "quotation" && kind !== "invoice" && kind !== "vehicle_image")) {
      setError("Choose a quotation, invoice, or inventory photo to attach.");
      return;
    }
    const source = attachmentSources.find((item) => item.kind === kind && item.id === id);
    if (!source) {
      setError("The selected record file could not be found.");
      return;
    }
    if (pendingRecordSources.some((item) => item.kind === kind && item.id === id)) {
      setSourceKey("");
      return;
    }
    setPendingRecordSources((current) => [...current, source]);
    setSourceKey("");
    setDirty(true);
    setStatus("");
  };

  const findDocuments = () => {
    startTransition(async () => {
      const hits = await searchDocumentsForMail(documentQuery);
      setDocumentHits(hits);
      if (!hits.length) setError("No stored documents matched that search.");
    });
  };

  const attachOfficeDocument = (hit: { id: string; label: string; details: string }) => {
    if (pendingRecordSources.some((item) => item.kind === "business_document" && item.id === hit.id)) return;
    setPendingRecordSources((current) => [...current, { id: hit.id, kind: "business_document", label: hit.label, details: hit.details }]);
    setDirty(true);
    setError("");
    setStatus("");
  };

  const persistAttachmentChanges = async (draftId: string) => {
    for (const attachmentId of removedAttachmentIds) {
      const response = await fetch("/api/ceo/mail/attachments", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attachmentId }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "The attachment could not be removed.");
    }
    if (removedAttachmentIds.length > 0) {
      setAttachments((current) => current.filter((file) => !removedAttachmentIds.includes(file.id)));
    }
    for (const item of pendingFiles) {
      const form = new FormData();
      form.set("draft_id", draftId);
      form.set("file", item.file);
      const response = await fetch("/api/ceo/mail/attachments", { method: "POST", body: form });
      const result = await response.json() as { attachment?: ComposerAttachment; error?: string };
      if (!response.ok || !result.attachment) {
        throw new Error(result.error ?? `The attachment "${item.file.name}" could not be uploaded.`);
      }
      setAttachments((current) => [...current, result.attachment!]);
    }
    for (const source of pendingRecordSources) {
      const result = await attachMailRecordFile(draftId, source.kind, source.id);
      if (result.error || !result.attachment) {
        throw new Error(result.error ?? "The record file could not be attached.");
      }
      setAttachments((current) => [...current, result.attachment!]);
    }
  };

  const persist = async () => {
    const draftId = await save();
    if (!draftId) return null;
    await persistAttachmentChanges(draftId);
    setPendingFiles([]);
    setRemovedAttachmentIds([]);
    setPendingRecordSources([]);
    baselineRef.current = {
      to,
      cc,
      bcc,
      subject,
      message,
      htmlBody,
      attachmentIds: attachments
        .filter((file) => !removedAttachmentIds.includes(file.id))
        .map((file) => file.id),
    };
    setDirty(false);
    setStatus("Draft saved");
    return draftId;
  };

  const discard = () => {
    setError("");
    if (dirty) setClosePrompt(true);
    else {
      router.replace(returnHref, { scroll: false });
      router.refresh();
    }
  };

  const send = () => {
    setError("");
    startTransition(async () => {
      try {
        const id = await persist();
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
    if (dirty) {
      setClosePrompt(true);
      return;
    }
    router.replace(returnHref, { scroll: false });
    router.refresh();
  };

  const saveAndClose = () => {
    setError("");
    setClosePrompt(false);
    startTransition(async () => {
      try {
        const saved = await persist();
        if (!saved) {
          setClosePrompt(true);
          return;
        }
        router.replace(returnHref, { scroll: false });
        router.refresh();
      } catch (persistError) {
        setError(persistError instanceof Error ? persistError.message : "The draft could not be saved.");
        setClosePrompt(true);
      }
    });
  };

  const discardAndClose = () => {
    setClosePrompt(false);
    router.replace(returnHref, { scroll: false });
    router.refresh();
  };

  const applyFormat = (command: string) => {
    editorRef.current?.focus();
    document.execCommand(command, false);
    updateBody();
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#15171a]/55 p-3 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="mail-compose-title">
      <section className="flex max-h-[min(90vh,900px)] w-full max-w-[760px] flex-col overflow-hidden rounded-xl border border-[#dfe2e7] bg-white shadow-2xl">
        <header className="flex items-center justify-between bg-[#24272b] px-5 py-4 text-white">
          <div>
            <h2 id="mail-compose-title" className="font-display text-lg font-semibold">{MODE_TITLE[composeMode]}</h2>
            {customerName && <p className="mt-0.5 text-xs text-white/65">{composeMode === "compose" ? `To ${customerName}` : `${composeMode === "forward" ? "Forwarding" : "To"} ${customerName}`}{enquiryId || conversationId ? " · linked to conversation" : ""}</p>}
          </div>
          <button type="button" onClick={close} aria-label="Close compose" className="rounded-md p-2 text-white/80 hover:bg-white/10 hover:text-white">
            <Icon path="M6 6l12 12M18 6 6 18" />
          </button>
        </header>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-5">
          <label className="grid grid-cols-[52px_1fr] items-center gap-3 border-b border-[#e5e7eb] pb-2 text-sm">
            <span className="text-slate">To</span>
            <input value={to} onChange={(event) => { setTo(event.target.value); setDirty(true); setStatus(""); }} placeholder="name@example.com, another@example.com" className="min-w-0 bg-transparent py-2 outline-none" autoComplete="email" />
          </label>
          <label className="grid grid-cols-[52px_1fr] items-center gap-3 border-b border-[#e5e7eb] pb-2 text-sm">
            <span className="text-slate">Cc</span>
            <input value={cc} onChange={(event) => { setCc(event.target.value); setDirty(true); setStatus(""); }} placeholder="Optional" className="min-w-0 bg-transparent py-2 outline-none" />
          </label>
          <label className="grid grid-cols-[52px_1fr] items-center gap-3 border-b border-[#e5e7eb] pb-2 text-sm">
            <span className="text-slate">Bcc</span>
            <input value={bcc} onChange={(event) => { setBcc(event.target.value); setDirty(true); setStatus(""); }} placeholder="Optional" className="min-w-0 bg-transparent py-2 outline-none" />
          </label>
          <label className="grid grid-cols-[52px_1fr] items-center gap-3 border-b border-[#e5e7eb] pb-2 text-sm">
            <span className="text-slate">Subject</span>
            <input value={subject} onChange={(event) => { setSubject(event.target.value); setDirty(true); setStatus(""); }} maxLength={200} className="min-w-0 bg-transparent py-2 outline-none" />
          </label>
          <div className="flex flex-wrap gap-1 border-b border-[#e5e7eb] pb-2" role="toolbar" aria-label="Message formatting">
            {FORMATS.map((format) => (
              <button key={format.command} type="button" title={format.label} aria-label={format.label} onMouseDown={(event) => event.preventDefault()} onClick={() => applyFormat(format.command)}
                className="min-w-9 rounded-md px-2 py-1.5 text-sm text-charcoal hover:bg-canvas">
                {format.icon}
              </button>
            ))}
          </div>
          <div
            ref={setEditorElement}
            role="textbox"
            aria-label="Message"
            aria-multiline="true"
            contentEditable={!busy}
            suppressContentEditableWarning
            suppressHydrationWarning
            data-placeholder="Write your message..."
            data-empty={!message.trim()}
            onInput={updateBody}
            dangerouslySetInnerHTML={{ __html: initialHtml }}
            className="mail-composer-editor min-h-48 whitespace-pre-wrap break-words rounded-md py-3 text-sm leading-6 outline-none [&_blockquote]:my-3 [&_blockquote]:border-l-2 [&_blockquote]:border-silver [&_blockquote]:pl-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6"
          />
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
          <div className="flex flex-col gap-2 border-t border-[#e5e7eb] pt-3 sm:flex-row">
            <label className="min-w-0 flex-1">
              <span className="sr-only">Search documents to attach</span>
              <input value={documentQuery} onChange={(event) => setDocumentQuery(event.target.value)} placeholder="Search documents to attach" className="h-10 w-full rounded-lg border border-[#dfe2e7] bg-white px-3 text-sm" />
            </label>
            <button type="button" onClick={findDocuments} disabled={busy} className="rounded-lg border border-[#dfe2e7] px-4 py-2 text-sm font-semibold hover:bg-[#f4f5f6] disabled:opacity-50">
              Attach from Documents
            </button>
          </div>
          {documentHits.length > 0 && (
            <ul aria-label="Document search results" className="space-y-1">
              {documentHits.map((hit) => (
                <li key={hit.id}>
                  <button type="button" onClick={() => attachOfficeDocument(hit)} className="w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-[#f4f5f6]">
                    <span className="font-semibold">{hit.label}</span>
                    <span className="ml-2 text-slate">{hit.details}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {(attachments.some((file) => !removedAttachmentIds.includes(file.id)) || pendingFiles.length > 0 || pendingRecordSources.length > 0) && (
            <ul aria-label="Attachments" className="space-y-2 border-t border-[#e5e7eb] pt-3">
              {attachments.filter((file) => !removedAttachmentIds.includes(file.id)).map((file) => (
                <li key={file.id} className="flex items-center gap-3 rounded-lg bg-[#f1f2f5] px-3 py-2 text-sm">
                  <Icon path="M5 3h9l5 5v13H5V3Zm9 0v5h5" />
                  <a href={`/api/ceo/mail/attachments/${file.id}`} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate font-medium hover:underline">{file.filename}</a>
                  <span className="shrink-0 text-xs text-slate">{Math.max(1, Math.round(file.byte_size / 1024))} KB</span>
                  <button type="button" onClick={() => removeAttachment(file.id)} disabled={busy} aria-label={`Remove ${file.filename}`} className="rounded px-2 py-1 text-slate hover:bg-white hover:text-crimson disabled:opacity-50">Remove</button>
                </li>
              ))}
              {pendingFiles.map((item) => (
                <li key={item.key} className="flex items-center gap-3 rounded-lg bg-[#f1f2f5] px-3 py-2 text-sm">
                  <Icon path="M5 3h9l5 5v13H5V3Zm9 0v5h5" />
                  <span className="min-w-0 flex-1 truncate font-medium">{item.file.name}</span>
                  <span className="shrink-0 text-xs text-slate">{Math.max(1, Math.round(item.file.size / 1024))} KB</span>
                  <button type="button" onClick={() => { setPendingFiles((current) => current.filter((file) => file.key !== item.key)); setDirty(true); }} disabled={busy} aria-label={`Remove ${item.file.name}`} className="rounded px-2 py-1 text-slate hover:bg-white hover:text-crimson disabled:opacity-50">Remove</button>
                </li>
              ))}
              {pendingRecordSources.map((source) => (
                <li key={`${source.kind}:${source.id}`} className="flex items-center gap-3 rounded-lg bg-[#f1f2f5] px-3 py-2 text-sm">
                  <Icon path="M5 3h9l5 5v13H5V3Zm9 0v5h5" />
                  <span className="min-w-0 flex-1 truncate font-medium">{source.label} - {source.details}</span>
                  <button type="button" onClick={() => { setPendingRecordSources((current) => current.filter((item) => !(item.kind === source.kind && item.id === source.id))); setDirty(true); }} disabled={busy} aria-label={`Remove ${source.label}`} className="rounded px-2 py-1 text-slate hover:bg-white hover:text-crimson disabled:opacity-50">Remove</button>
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
          <input ref={inputRef} type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => {
            void upload(event.target.files);
            event.target.value = "";
          }} />
          <button type="button" onClick={discard} disabled={busy} className="ml-auto rounded-lg px-3 py-3 text-sm font-medium text-slate hover:bg-[#f4f5f6] disabled:opacity-50">Discard</button>
          <span aria-live="polite" className="w-full text-right text-xs text-slate">{busy ? "Saving…" : status}</span>
        </footer>
      </section>
      {closePrompt && (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-[#15171a]/35 p-4" role="dialog" aria-modal="true" aria-labelledby="save-draft-title" aria-describedby="save-draft-message">
          <div className="w-full max-w-md rounded-xl border border-[#dfe2e7] bg-white p-6 shadow-2xl">
            <h3 id="save-draft-title" className="font-display text-lg font-semibold text-charcoal">Save this email as a draft?</h3>
            <p id="save-draft-message" className="mt-2 text-sm leading-6 text-slate">You have an unsaved email. Would you like to save it before closing?</p>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setClosePrompt(false)} disabled={busy} className="rounded-lg border border-[#dfe2e7] px-4 py-2.5 text-sm font-semibold hover:bg-[#f4f5f6] disabled:opacity-50">Cancel</button>
              <button type="button" onClick={discardAndClose} disabled={busy} className="rounded-lg px-4 py-2.5 text-sm font-semibold text-slate hover:bg-[#f4f5f6] disabled:opacity-50">Discard</button>
              <button type="button" onClick={saveAndClose} disabled={busy} className="rounded-lg bg-crimson px-4 py-2.5 text-sm font-semibold text-white hover:bg-crimson-dark disabled:opacity-50">{busy ? "Saving…" : "Save Draft"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
