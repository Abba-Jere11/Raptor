"use client";

import { useActionState } from "react";
import type { DocumentActionState } from "@/app/ceo/documents/actions";
import { PillButton } from "@/components/ui/Button";

export function DocumentForm({
  action,
  submitLabel,
  children,
  variant = "primary",
}: {
  action: (previous: DocumentActionState, form: FormData) => Promise<DocumentActionState>;
  submitLabel: string;
  children?: React.ReactNode;
  variant?: "primary" | "outline";
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="space-y-4">
      {children}
      {state.error ? <p role="alert" className="text-sm text-crimson">{state.error}</p> : null}
      {state.ok ? <p className="text-sm text-slate">{state.ok}</p> : null}
      <PillButton type="submit" variant={variant} size="sm" arrow={variant === "primary"} disabled={pending}>
        {pending ? "Working…" : submitLabel}
      </PillButton>
    </form>
  );
}
