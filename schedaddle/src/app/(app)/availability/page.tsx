import type { Metadata } from "next";
import Link from "next/link";
import AppFooter from "@/components/app/AppFooter";
import AppHeader from "@/components/app/AppHeader";
import LoadError from "@/components/availability/LoadError";
import TeamPollsCard from "@/components/availability/TeamPollsCard";
import BookingLinksCard from "@/components/booking/BookingLinksCard";
import { getCurrentUser } from "@/lib/auth/current-user";
import { loadMyAvailability } from "@/lib/availability/availability-data";
import { loadMyBookingLinks, loadMyTimeRequests } from "@/lib/booking/booking-data";
import { publicOrigin } from "@/lib/booking/public-origin";
import { formatHours, summarize, totalMinutes } from "@/lib/availability/weekly";
import { loadTeamPolls } from "@/lib/polls/poll-data";

export const metadata: Metadata = { title: "Availability" };

/**
 * Availability Overview (Figma 11:2).
 *
 * PB-02: your saved hours, reloaded on every visit (AC 2). The two cards
 * below are where those hours get reused:
 *
 *   Team Polls      PB-04
 *   Booking Links   PB-09
 */
export default async function AvailabilityPage() {
  const [availability, polls, bookingLinks, timeRequests, origin, user] = await Promise.all([
    loadMyAvailability(),
    loadTeamPolls(),
    loadMyBookingLinks(),
    loadMyTimeRequests(),
    publicOrigin(),
    getCurrentUser(),
  ]);
  const hasWindows = Boolean(availability && availability.windows.length > 0);

  return (
    <div className="flex min-h-screen flex-col gap-[22px] px-[24px] py-[32px] lg:p-[48px]">
      <AppHeader page="Availability" />

      <div className="flex flex-wrap items-center justify-between gap-[16px]">
        <div className="flex flex-col gap-[5px]">
          <h1 className="text-[34px] font-semibold text-[#1a1d29]">Availability</h1>
          <p className="text-[15px] text-[#5e6471]">Set your hours once. Use them for team polls and for booking links.</p>
        </div>
        <Link
          href="/availability/edit"
          className="rounded-[8px] bg-[#2f7d4f] px-[20px] py-[13px] text-[14px] font-medium text-white hover:bg-[#24603c]"
        >
          + Add Availability
        </Link>
      </div>

      {!availability ? (
        <LoadError />
      ) : (
        <section
          aria-labelledby="your-input-heading"
          className="flex flex-wrap items-center gap-[20px] rounded-[12px] border-[1.5px] border-[#2f7d4f] bg-[#e9f3ec] px-[24px] py-[22px]"
        >
          <div className="flex min-w-0 flex-1 flex-col items-start gap-[5px]">
            <h2 id="your-input-heading" className="text-[19px] font-semibold text-[#1a1d29]">
              {hasWindows
                ? `My availability - ${formatHours(totalMinutes(availability.windows))} hours free this week`
                : "You haven't added your availability yet"}
            </h2>
            <p className="text-[13px] text-[#5e6471]">
              {hasWindows
                ? `${summarize(availability.windows)} · Repeat weekly is on, so you only set this once.`
                : "Add the hours you're usually free. Polls and booking links will use them."}
            </p>
          </div>
          <Link
            href="/availability/edit"
            className="rounded-[8px] bg-[#2f7d4f] px-[16px] py-[12px] text-[13px] font-medium text-white hover:bg-[#24603c]"
          >
            {hasWindows ? "Edit Availability" : "Add Availability"}
          </Link>
        </section>
      )}

      <div className="flex flex-col items-start gap-[20px] lg:flex-row">
        <TeamPollsCard
          polls={polls}
          timeZone={availability?.team.timeZone ?? "UTC"}
          teamId={user.teamId}
          canDelete={!user.isDemo}
        />
        <BookingLinksCard
          data={bookingLinks}
          origin={origin}
          requests={timeRequests}
          teamId={user.teamId}
          canDelete={!user.isDemo}
        />
      </div>

      <div className="flex-1" />
      <AppFooter />
    </div>
  );
}
