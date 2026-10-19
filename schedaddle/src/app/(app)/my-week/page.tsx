import type { Metadata } from "next";
import Image from "next/image";
import AppFooter from "@/components/app/AppFooter";
import AppHeader from "@/components/app/AppHeader";
import ConnectCalendar from "@/components/calendar/ConnectCalendar";
import { CALENDAR_LABELS } from "@/components/my-week/providers";
import WeekBoard from "@/components/my-week/WeekBoard";
import { getCalendarConnection } from "@/lib/calendar/calendar-access";
import { loadWeekCalendar } from "@/lib/calendar/week-events";

export const metadata: Metadata = { title: "My Week" };

/**
 * My Week (Figma 10:2).
 *
 * PB-07 AC 2: this week's events from the calendar the user signed in with —
 * Google Calendar or Outlook. Schedaddle shifts join the board once shifts are
 * linked to signed-in accounts. The Team tab is not built yet.
 */
export default async function MyWeekPage() {
  const [calendar, connection] = await Promise.all([loadWeekCalendar(), getCalendarConnection()]);
  const { weekStart } = calendar;
  const weekEnd = weekStart.plus({ days: 6 });
  const range =
    weekStart.month === weekEnd.month
      ? `${weekStart.toFormat("cccc d")} – ${weekEnd.toFormat("cccc d MMMM")}`
      : `${weekStart.toFormat("cccc d MMMM")} – ${weekEnd.toFormat("cccc d MMMM")}`;

  const label = calendar.status === "not-connected" ? null : CALENDAR_LABELS[calendar.provider];

  return (
    <div className="flex min-h-screen flex-col gap-[22px] px-[24px] py-[32px] lg:p-[48px]">
      <AppHeader page="My Week" />

      <div className="flex flex-wrap items-center justify-between gap-[16px]">
        <div className="flex flex-col gap-[5px]">
          <h1 className="text-[34px] font-semibold text-[#1a1d29]">My Week</h1>
          <p className="text-[15px] text-[#676e7c]">{range} · your shifts and your calendar in one place</p>
        </div>

        {calendar.status === "connected" && label && (
          // Figma 463:6
          <span className="flex items-center gap-[9px] rounded-[999px] border border-[#dce5df] bg-white px-[14px] py-[10px]">
            <Image src={label.badgeIcon} alt="" width={14} height={14} className="size-[14px]" />
            <span className="text-[13px] font-medium text-[#1a1d29]">{label.name} connected</span>
            <Image src="/figma/week-connected-dot.svg" alt="" width={7} height={7} className="size-[7px]" />
          </span>
        )}
      </div>

      {/* Figma 463:11 — only My Week exists so far. */}
      <div className="flex gap-[4px] self-start rounded-[10px] bg-[#edf2ef] p-[4px]">
        <span className="rounded-[8px] bg-white px-[20px] py-[9px] text-[14px] font-medium text-[#1a1d29] shadow-[0px_1px_3px_1px_rgba(20,32,26,0.04),0px_1px_2px_0px_rgba(20,32,26,0.06)]">
          My Week
        </span>
        <span className="rounded-[8px] px-[20px] py-[9px] text-[14px] font-medium text-[#676e7c]">Team</span>
      </div>

      {calendar.status === "not-connected" && (
        <ConnectCalendar
          connection={connection}
          next="/my-week"
          message={
            connection
              ? "Connect your calendar to see your events here."
              : "Sign in with Google or Outlook to see your calendar here."
          }
        />
      )}
      {calendar.status === "error" && label && (
        <ConnectCalendar
          connection={connection}
          next="/my-week"
          message={`We couldn't load your ${label.name}. Try again, or sign out and back in.`}
        />
      )}

      {label && (
        // Figma 463:16
        <div className="flex items-center gap-[8px]">
          <span className="h-[12px] w-[16px] rounded-[3px] border-[1.4px] border-dashed border-[#8aa8c8] bg-white" />
          <span className="text-[13px] text-[#676e7c]">{label.name} event</span>
        </div>
      )}

      <WeekBoard
        weekStart={weekStart}
        events={calendar.status === "connected" ? calendar.events : []}
        eventIcon={label?.eventIcon ?? CALENDAR_LABELS.google.eventIcon}
      />

      <div className="flex-1" />
      <AppFooter />
    </div>
  );
}
