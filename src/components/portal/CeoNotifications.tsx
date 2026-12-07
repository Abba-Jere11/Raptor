"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { markDashboardNotificationRead } from "@/app/ceo/actions";
import type { DashboardNotification } from "@/lib/ceo-notifications";
import { routes } from "@/lib/routes";

function ReadNotificationButton({
  notification,
}: {
  notification: DashboardNotification;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (!notification.unread) return <span className="text-[10px] text-slate">Read</span>;

  return (
    <span className="flex shrink-0 flex-col items-end gap-1">
      <button
        type="button"
        disabled={pending}
        onClick={() => startTransition(async () => {
          setError(null);
          const result = await markDashboardNotificationRead(notification.sourceType, notification.sourceId);
          if (result.error) setError(result.error);
        })}
        className="text-[10px] font-semibold text-crimson underline-offset-2 hover:underline disabled:opacity-50"
      >
        {pending ? "Saving…" : "Mark read"}
      </button>
      {error && <span role="alert" className="max-w-32 text-right text-[10px] text-crimson">{error}</span>}
    </span>
  );
}

export function CeoNotifications({
  notifications,
  unreadCount,
}: {
  notifications: DashboardNotification[];
  unreadCount: number;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  return (
    <div className="relative">
      <button
        type="button"
        aria-label={`${unreadCount} unread notifications`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="relative grid h-9 w-9 shrink-0 place-items-center rounded-md border border-[#d9dcdf] hover:border-charcoal"
      >
        <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M15 7a5 5 0 0 0-10 0c0 6-2 6-2 8h14c0-2-2-2-2-8M8 17h4" />
        </svg>
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-crimson px-1 text-center text-[9px] font-bold leading-4 text-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>
      {open && (
        <>
          <button
            type="button"
            aria-label="Close notifications"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-40 cursor-default"
          />
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Recent notifications"
            className="absolute right-0 top-full z-50 mt-2 w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-[#e1e3e5] bg-white text-left shadow-xl"
          >
            <header className="flex items-start justify-between gap-3 border-b border-platinum px-4 py-3">
              <div>
                <h2 className="font-serif text-base font-semibold">Notifications</h2>
                <p className="mt-0.5 text-[11px] text-slate">
                  {unreadCount ? `${unreadCount} unread requiring attention` : "No unread notifications"}
                </p>
              </div>
              <button type="button" aria-label="Close notifications" onClick={() => setOpen(false)} className="grid h-7 w-7 place-items-center rounded-md text-slate hover:bg-[#f3f4f5]">
                <svg aria-hidden viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="m4 4 8 8m0-8-8 8" strokeLinecap="round" />
                </svg>
              </button>
            </header>
            <ul className="max-h-[min(60vh,26rem)] divide-y divide-platinum overflow-y-auto">
              {notifications.length ? notifications.map((notification) => (
                <li key={`${notification.sourceType}:${notification.sourceId}`} className={`px-4 py-3 ${notification.unread ? "bg-[#fffdfd]" : ""}`}>
                  <div className="flex items-start gap-2.5">
                    <span
                      aria-label={notification.unread ? "Unread" : "Read"}
                      title={notification.unread ? "Unread" : "Read"}
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${notification.unread ? "bg-crimson" : "border border-silver bg-white"}`}
                    />
                    <Link href={notification.href} onClick={() => setOpen(false)} className="min-w-0 flex-1 hover:underline">
                      <span className="block text-xs font-semibold">{notification.title}</span>
                      <span className="mt-0.5 block line-clamp-2 text-[11px] leading-4 text-slate">{notification.description}</span>
                      <time dateTime={notification.occurredAt} className="mt-1 block text-[10px] text-slate">
                        {new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(notification.occurredAt))}
                      </time>
                    </Link>
                    <ReadNotificationButton notification={notification} />
                  </div>
                </li>
              )) : (
                <li className="px-4 py-8 text-center text-xs text-slate">No current notifications.</li>
              )}
            </ul>
            <footer className="border-t border-platinum px-4 py-3 text-right">
              <Link href={routes.ceo.inbox} onClick={() => setOpen(false)} className="text-xs font-semibold text-crimson hover:underline">
                View All Notifications
              </Link>
            </footer>
          </section>
        </>
      )}
    </div>
  );
}
