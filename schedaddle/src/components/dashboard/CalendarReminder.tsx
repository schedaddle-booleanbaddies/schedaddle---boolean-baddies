"use client";

import Image from "next/image";
import { useTransition } from "react";

/**
 * PB-23 (Figma "Dashboard - Calendar Not Connected"): the Dashboard's second
 * chance to connect a calendar after skipping it at sign-in. Connect starts
 * PB-07's connection flow (AC 2) and brings them back here, where the banner
 * is gone once the calendar is connected (AC 3). Dismiss hides it (AC 4).
 */
export default function CalendarReminder({
  calendarName,
  dismiss,
}: {
  /** "Google Calendar" or "Outlook", for the Connect button's accessible name. */
  calendarName: string;
  dismiss: () => Promise<{ ok: boolean }>;
}) {
  const [dismissing, startDismissing] = useTransition();

  return (
    <section
      aria-labelledby="calendar-reminder-heading"
      className="flex w-full flex-wrap items-center gap-[16px] rounded-[12px] border border-[#ecd9a8] bg-[#fbf0da] px-[20px] py-[16px]"
    >
      <Image src="/figma/icon-warning.svg" alt="" width={20} height={20} className="size-[20px] shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
        <h2 id="calendar-reminder-heading" className="text-[14px] font-semibold text-[#6b4500]">
          Connect your calendar to catch conflicts
        </h2>
        <p className="text-[13px] text-[#876729]">
          Schedaddle can&apos;t warn you about double-bookings until Google Calendar or Outlook is connected.
        </p>
      </div>
      <div className="flex items-center gap-[8px]">
        {/* A plain <a>: this route redirects off-site, which client-side navigation can't follow. */}
        <a
          href="/api/calendar/connect?force=1&next=%2Fdashboard"
          aria-label={`Connect ${calendarName}`}
          className="rounded-[8px] border border-[#c9a24a] bg-white px-[16px] py-[9px] text-[14px] font-medium text-[#6b4500] hover:bg-[#fffaf0]"
        >
          Connect
        </a>
        <button
          type="button"
          disabled={dismissing}
          onClick={() =>
            startDismissing(async () => {
              await dismiss();
            })
          }
          className="rounded-[8px] px-[12px] py-[9px] text-[14px] font-medium text-[#876729] hover:bg-[#f6e6c2] disabled:opacity-60"
        >
          Not now
        </button>
      </div>
    </section>
  );
}
