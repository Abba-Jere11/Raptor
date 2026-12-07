"use client";

import { useState, useTransition } from "react";
import { setMailConversationState, type MailStateAction } from "@/app/ceo/emails/actions";

const ICONS: Record<MailStateAction, string> = {
  read: "M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  unread: "M3 5h18v14H3zM3 6l9 7 9-7",
  star: "m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9L12 3Z",
  unstar: "m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9L12 3Z",
  snooze: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-16v6l4 2",
  unsnooze: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-16v6l4 2",
  archive: "M3 4h18v4H3zM5 8v12h14V8M9 12h6",
  trash: "M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13",
  spam: "M12 3 3 8v8l9 5 9-5V8l-9-5Zm0 5v5m0 3h.01",
  restore: "M4 4v6h6M5 10a8 8 0 1 1-1 5",
};

function ActionButton({
  action,
  label,
  onClick,
  disabled,
  active = false,
  compact = false,
}: {
  action: MailStateAction;
  label: string;
  onClick: () => void;
  disabled: boolean;
  active?: boolean;
  compact?: boolean;
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} title={label} aria-label={label}
      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors disabled:opacity-50 ${active ? "border-[#efc5ca] bg-[#fbe8ea] text-crimson" : "border-[#dfe2e7] text-charcoal hover:bg-[#f4f5f6]"} ${compact ? "px-2 py-1.5" : ""}`}>
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={ICONS[action]} /></svg>
      {!compact && label}
    </button>
  );
}

export function MailConversationActions({
  conversationId,
  isRead,
  isStarred,
  snoozed,
  archived,
  trashed,
  spam,
}: {
  conversationId: string;
  isRead: boolean;
  isStarred: boolean;
  snoozed: boolean;
  archived: boolean;
  trashed: boolean;
  spam: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const run = (action: MailStateAction) => startTransition(async () => {
    setError("");
    try {
      const result = await setMailConversationState(conversationId, action);
      if (result.error) setError(result.error);
    } catch (actionError) {
      setError(actionError instanceof Error ? `Mail action failed: ${actionError.message}` : "Mail action failed.");
    }
  });
  const restore = archived || trashed || spam;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {error && <span role="alert" className="w-full text-right text-xs text-crimson">{error}</span>}
      <ActionButton action={isRead ? "unread" : "read"} label={isRead ? "Mark unread" : "Mark read"} onClick={() => run(isRead ? "unread" : "read")} disabled={pending} />
      <ActionButton action={isStarred ? "unstar" : "star"} label={isStarred ? "Unstar" : "Star"} onClick={() => run(isStarred ? "unstar" : "star")} disabled={pending} active={isStarred} compact />
      <ActionButton action={snoozed ? "unsnooze" : "snooze"} label={snoozed ? "Unsnooze" : "Snooze 24 hours"} onClick={() => run(snoozed ? "unsnooze" : "snooze")} disabled={pending} compact />
      {restore
        ? <ActionButton action="restore" label="Restore to inbox" onClick={() => run("restore")} disabled={pending} />
        : <ActionButton action="archive" label="Archive" onClick={() => run("archive")} disabled={pending} compact />}
      {!restore && <ActionButton action="trash" label="Move to Trash" onClick={() => run("trash")} disabled={pending} compact />}
      {!restore && <ActionButton action="spam" label="Mark as Spam" onClick={() => run("spam")} disabled={pending} compact />}
    </div>
  );
}

export function MailStarButton({ conversationId, isStarred }: { conversationId: string; isStarred: boolean }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  return (
    <button type="button" aria-label={isStarred ? "Unstar conversation" : "Star conversation"} aria-pressed={isStarred}
      title={error || (isStarred ? "Unstar" : "Star")} disabled={pending}
      onClick={() => startTransition(async () => {
        setError("");
        try {
          const result = await setMailConversationState(conversationId, isStarred ? "unstar" : "star");
          if (result.error) setError(result.error);
        } catch (actionError) {
          setError(actionError instanceof Error ? `Mail action failed: ${actionError.message}` : "Mail action failed.");
        }
      })}
      className={`grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-white ${isStarred ? "text-[#e59a2d]" : "text-[#aeb4be]"} disabled:opacity-50`}>
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill={isStarred ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={ICONS[isStarred ? "unstar" : "star"]} /></svg>
    </button>
  );
}
