"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { PillButton } from "@/components/ui/Button";
import { Field, TextArea, TextInput } from "@/components/ui/Field";
import { submitContact, type ContactState } from "@/lib/contact-actions";
import { HONEYPOT_FIELD, MIN_FILL_MS, STARTED_FIELD } from "@/lib/enquiries";

export function ContactForm({ sourcePath = "/contact" }: { sourcePath?: string }) {
  const [state, action, pending] = useActionState<ContactState, FormData>(submitContact, {});
  const [started, setStarted] = useState(0);
  const [now, setNow] = useState(0);
  const [preferred, setPreferred] = useState("email");
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const stamp = Date.now();
      setStarted(stamp);
      setNow(stamp);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!started) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [started]);
  useEffect(() => {
    if (!state.field || !formRef.current) return;
    formRef.current.querySelector<HTMLElement>(`[name="${state.field}"]`)?.focus();
  }, [state.field]);

  if (state.done) {
    return (
      <div role="status" className="rounded-card bg-platinum p-6">
        <p className="font-display text-xl font-semibold">Your message is with us.</p>
        {state.reference && <p className="mt-3 text-sm text-slate">Your reference is <span className="font-mono font-medium text-charcoal">{state.reference}</span>. Keep it for any reply.</p>}
        <p className="mt-3 text-sm text-charcoal">A member of the team will reply to you in the way you chose.</p>
      </div>
    );
  }

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="source_path" value={sourcePath} />
      <input type="hidden" name={STARTED_FIELD} value={started || ""} />
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>Leave this empty<input type="text" name={HONEYPOT_FIELD} tabIndex={-1} autoComplete="off" /></label>
      </div>
      <Field label="Full name">{(id) => <TextInput id={id} name="name" autoComplete="name" required />}</Field>
      <Field label="Email address">{(id) => <TextInput id={id} name="email" type="email" autoComplete="email" required />}</Field>
      <Field label="Phone number (optional)">{(id) => <TextInput id={id} name="phone" type="tel" autoComplete="tel" />}</Field>
      <Field label="Subject">{(id) => <TextInput id={id} name="subject" required maxLength={200} />}</Field>
      <fieldset className="flex flex-col gap-2">
        <legend className="eyebrow mb-1.5">How should we reach you?</legend>
        <div className="flex flex-wrap gap-2">
          {([["email", "Email"], ["whatsapp", "WhatsApp"], ["phone", "Phone"]] as const).map(([value, label]) => (
            <label key={value} className={`inline-flex h-10 cursor-pointer items-center rounded-full border px-4 text-sm font-medium ${preferred === value ? "border-charcoal bg-charcoal text-white" : "border-silver bg-white text-charcoal"}`}>
              <input type="radio" name="preferred" value={value} checked={preferred === value} onChange={() => setPreferred(value)} className="sr-only" />{label}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Message">{(id) => <TextArea id={id} name="message" required maxLength={2000} />}</Field>
      {state.error && <p role="alert" className="rounded-panel bg-crimson/10 px-4 py-3 text-sm font-medium text-crimson">{state.error}</p>}
      <div><PillButton type="submit" variant="dark" disabled={pending || !started || now - started < MIN_FILL_MS}>{pending ? "Sending…" : "Send message"}</PillButton></div>
      <p className="text-xs text-slate">We use these details only to reply to you.</p>
    </form>
  );
}
