import type { Metadata } from "next";
import Link from "next/link";
import AppFooter from "@/components/app/AppFooter";
import AppHeader from "@/components/app/AppHeader";
import LoadError from "@/components/availability/LoadError";
import WidgetSlot from "@/components/dashboard/WidgetSlot";
import { loadMyAvailability } from "@/lib/availability/availability-data";
import { formatHours, summarize, totalMinutes } from "@/lib/availability/weekly";

export const metadata: Metadata = { title: "Availability" };

/**
 * Availability Overview (Figma "Availability Overview").
 *
 * PB-02: your saved hours, reloaded on every visit (AC 2). The two cards
 * below are where those hours get reused:
 *
 *   Team Polls      PB-04   (slot until PB-04 lands)
 *   Booking Links   PB-09   (slot for Kimberly)
 */
export default async function AvailabilityPage() {
  const availability = await loadMyAvailability();
  const hasWindows = Boolean(availability && availability.windows.length > 0);

  return (
    <div className="flex min-h-screen flex-col px-[24px] py-[32px] lg:px-[56px] lg:py-[56px]">
      <AppHeader page="Availability" />

      <div className="mt-[24px] flex flex-wrap items-start justify-between gap-[16px]">
        <div className="flex flex-col gap-[5px]">
          <h1 className="text-[34px] font-semibold text-ink">Availability</h1>
          <p className="text-[15px] text-ink-muted">
            Set your hours once. Use them for team polls and for booking links.
          </p>
        </div>
        <Link
          href="/availability/edit"
          className="rounded-[10px] bg-brand px-[20px] py-[11px] text-[15px] font-semibold text-white hover:bg-brand-strong"
        >
          + Add Availability
        </Link>
      </div>

      <div className="mt-[24px]">
        {!availability ? (
          <LoadError />
        ) : (
          <section
            aria-labelledby="your-input-heading"
            className="rounded-[16px] border-[1.5px] border-brand bg-brand-subtle p-[24px]"
          >
            <div className="flex flex-wrap items-start justify-between gap-[16px]">
              <div className="flex flex-col gap-[6px]">
                <span className="self-start rounded-[999px] bg-white px-[9px] py-[2px] text-[11px] font-semibold tracking-[0.08em] text-brand-strong">
                  YOUR INPUT
                </span>
                <h2 id="your-input-heading" className="text-[20px] leading-[28px] font-semibold text-ink">
                  {hasWindows
                    ? `My availability – ${formatHours(totalMinutes(availability.windows))} hours free this week`
                    : "You haven't added your availability yet"}
                </h2>
                <p className="text-[14px] text-ink-muted">
                  {hasWindows
                    ? `${summarize(availability.windows)} · Repeats every week, so you only set this once.`
                    : "Add the hours you're usually free. Polls and booking links will use them."}
                </p>
              </div>
              <Link
                href="/availability/edit"
                className="rounded-[10px] bg-brand px-[18px] py-[10px] text-[14px] font-semibold text-white hover:bg-brand-strong"
              >
                {hasWindows ? "Edit Availability" : "Add Availability"}
              </Link>
            </div>
          </section>
        )}
      </div>

      <div className="mt-[24px] grid gap-[24px] lg:grid-cols-2">
        <WidgetSlot
          title="Team Polls"
          figmaNode="Availability Overview"
          story="PB-04"
          contains="Ask a group when they are free. Each poll with how many have responded, open or closed, and a New Poll button."
        />
        <WidgetSlot
          title="Booking Links"
          figmaNode="Availability Overview"
          story="PB-09"
          contains="Share a link. People pick a slot from your free hours. Each link with Preview and Copy, and a New Booking Link button."
        />
      </div>

      <div className="flex-1" />
      <div className="mt-[32px]">
        <AppFooter />
      </div>
    </div>
  );
}
