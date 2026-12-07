"use client";

import { useActionState, useEffect, useState } from "react";
import { PillButton } from "@/components/ui/Button";
import { Field, TextArea, TextInput } from "@/components/ui/Field";
import { sendManualReply } from "@/app/ceo/enquiries/actions";
import { renderManualEmail, type VehicleEmailImage } from "@/lib/email/render";

function Message({ state }: { state: { ok?: string; error?: string } }) {
  if (state.error) return <p className="text-sm text-crimson" role="alert">{state.error}</p>;
  if (state.ok) return <p className="text-sm text-success">{state.ok}</p>;
  return null;
}

export function ReplyForm({
  id,
  recipient,
  defaultSubject,
  siteUrl,
  customerName,
  vehicleTitle,
  vehicleReference,
  vehiclePrice,
  vehicleStatus,
  vehicleImageUrl,
  vehicleGalleryImages,
  vehicleUrl,
  footer,
}: {
  id: string;
  recipient: string;
  defaultSubject: string;
  siteUrl: string;
  customerName: string;
  vehicleTitle?: string | null;
  vehicleReference?: string | null;
  vehiclePrice?: string | null;
  vehicleStatus?: string | null;
  vehicleImageUrl?: string | null;
  vehicleGalleryImages?: VehicleEmailImage[];
  vehicleUrl?: string | null;
  footer?: string;
}) {
  const [recipientValue, setRecipientValue] = useState(recipient);
  const [subject, setSubject] = useState(defaultSubject);
  const [message, setMessage] = useState("");
  const [previewEmail, setPreviewEmail] = useState<{ html: string; recipient: string; subject: string } | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setIdempotencyKey(crypto.randomUUID()), 0);
    return () => window.clearTimeout(timer);
  }, []);
  const [state, action, pending] = useActionState(async (previous: { error?: string; ok?: string }, form: FormData) => {
    const result = await sendManualReply(id, previous, form);
    if (result.ok) {
      setIdempotencyKey(crypto.randomUUID());
      setMessage("");
      setPreviewEmail(null);
    }
    return result;
  }, {});

  const preview = () => {
    const rendered = renderManualEmail({
      customerName,
      subject,
      message,
      siteUrl,
      vehicleImageUrl,
      vehicleGalleryImages,
      vehicleTitle,
      vehicleReference,
      vehiclePrice,
      vehicleStatus,
      vehicleUrl,
      footer,
    });
    setPreviewEmail({ html: rendered.html, recipient: recipientValue, subject });
  };

  return (
    <div className="grid gap-4">
      <form action={action} className="grid gap-4">
        <input type="hidden" name="idempotency_key" value={idempotencyKey} />
        <Field label="Recipient">
          {(fid) => <TextInput id={fid} name="recipient" type="email" value={recipientValue} onChange={(event) => setRecipientValue(event.target.value)} required />}
        </Field>
        <p className="text-xs text-slate">Confirm the recipient before sending, especially if you change the address.</p>
        <Field label="Subject">
          {(fid) => <TextInput id={fid} name="subject" value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={200} required />}
        </Field>
        <Field label="Message">
          {(fid) => <TextArea id={fid} name="message" value={message} onChange={(event) => setMessage(event.target.value)} maxLength={10000} required className="min-h-36" />}
        </Field>
        <div className="flex flex-wrap gap-2">
          <PillButton type="button" variant="outline" size="sm" arrow={false} onClick={preview} disabled={!subject.trim() || !message.trim()}>
            Preview email
          </PillButton>
          <PillButton type="submit" variant="dark" size="sm" disabled={pending || !idempotencyKey || !recipientValue.trim() || !subject.trim() || !message.trim()}>
            {pending ? "Sending…" : "Send email"}
          </PillButton>
        </div>
        <Message state={state} />
      </form>

      {previewEmail && (
        <div className="overflow-hidden rounded-panel border border-platinum bg-platinum/40">
          <div className="flex items-center justify-between border-b border-platinum px-4 py-3">
            <p className="text-sm font-semibold">Email preview</p>
            <button type="button" onClick={() => setPreviewEmail(null)} className="text-xs font-semibold underline underline-offset-4">Close preview</button>
          </div>
          <div className="px-4 py-2 text-sm"><p>To: {previewEmail.recipient}</p><p>Subject: {previewEmail.subject}</p></div>
          <iframe title="Customer email preview" srcDoc={previewEmail.html} className="h-[560px] w-full border-0 bg-white" sandbox="" />
        </div>
      )}
    </div>
  );
}
