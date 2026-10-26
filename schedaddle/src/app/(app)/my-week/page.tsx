import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import AppFooter from "@/components/app/AppFooter";
import AppHeader from "@/components/app/AppHeader";
import ConnectCalendar from "@/components/calendar/ConnectCalendar";
import { ITEM_STYLES } from "@/components/my-week/DayColumn";
import { CALENDAR_LABELS } from "@/components/my-week/providers";
import WeekBoard from "@/components/my-week/WeekBoard";
import { getCalendarConnection } from "@/lib/calendar/calendar-access";
import { loadWeekCalendar } from "@/lib/calendar/week-events";
import { loadMyWeek } from "@/lib/my-week/my-week-data";
import { weekItems, weekNavigation, weekRangeLabel } from "@/lib/my-week/week";

export const metadata: Metadata = { title: "My Week" };

const NAV_LINK = "rounded-[8px] border border-[#dce5df] bg-white px-[12px] py-[7px] text-[13px] text-[#1a1d29] hover:bg-[#f8faf8]";

/**
 * My Week (Figma 10:2). PB-15: the member's published shifts (AC 1), the
 * bookings on their booking links (AC 2) and their own calendar's events
 * (AC 3, from PB-07) on one board, a week at a time (AC 4, ?week=).
 *
 * The Team tab is not built yet.
 */
export default async function MyWeekPage({ searchParams }: PageProps<"/my-week">) {
  const { week } = await searchParams;
  const weekParam = typeof week === "string" ? week : undefined;

  const [calendar, connection] = await Promise.all([loadWeekCalendar(weekParam), getCalendarConnection()]);
  const { weekStart } = calendar;
  const myWeek = await loadMyWeek(weekStart);
  const navigation = weekNavigation(weekStart);

  const label = calendar.status === "not-connected" ? null : CALENDAR_LABELS[calendar.provider];
  const items = weekItems(
    myWeek?.shifts ?? [],
    myWeek?.bookings ?? [],
    calendar.status === "connected" ? calendar.events : [],
    weekStart.zoneName ?? "UTC",
  );

  return (
    <div className="flex min-h-screen flex-col gap-[22px] px-[24px] py-[32px] lg:p-[48px]">
      <AppHeader page="My Week" />

      <div className="flex flex-wrap items-center justify-between gap-[16px]">
        <div className="flex flex-col gap-[5px]">
          <h1 className="text-[34px] font-semibold text-[#1a1d29]">My Week</h1>
          <p className="text-[15px] text-[#676e7c]">
            {weekRangeLabel(weekStart)} · your shifts and your calendar in one place
          </p>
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

      <div className="flex flex-wrap items-center justify-between gap-[12px]">
        {/* Figma 463:11 — only My Week exists so far. */}
        <div className="flex gap-[4px] rounded-[10px] bg-[#edf2ef] p-[4px]">
          <span className="rounded-[8px] bg-white px-[20px] py-[9px] text-[14px] font-medium text-[#1a1d29] shadow-[0px_1px_3px_1px_rgba(20,32,26,0.04),0px_1px_2px_0px_rgba(20,32,26,0.06)]">
            My Week
          </span>
          <span className="rounded-[8px] px-[20px] py-[9px] text-[14px] font-medium text-[#676e7c]">Team</span>
        </div>

        {/* PB-15 AC 4. Not in the Figma; the same controls as the PB-05 schedule. */}
        <nav aria-label="Week" className="flex flex-wrap gap-[8px]">
          <Link className={NAV_LINK} href={`/my-week?week=${navigation.previous}`}>
            ← Previous week
          </Link>
          <Link
            className={`${NAV_LINK} ${navigation.isThisWeek ? "border-[#2f7d4f] font-medium text-[#2f7d4f]" : ""}`}
            aria-current={navigation.isThisWeek ? "page" : undefined}
            href="/my-week"
          >
            This week
          </Link>
          <Link className={NAV_LINK} href={`/my-week?week=${navigation.next}`}>
            Next week →
          </Link>
        </nav>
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
      {!myWeek && (
        <p role="alert" className="rounded-[10px] border border-[#dce5df] bg-[#f4f8f5] px-[16px] py-[12px] text-[14px] text-[#676e7c]">
          We couldn&apos;t load your shifts and bookings. Refresh to try again. If it keeps happening, the database may
          be missing migration 016.
        </p>
      )}

      {/* Figma 463:16, plus bookings. */}
      <ul aria-label="Key" className="flex flex-wrap items-center gap-x-[20px] gap-y-[8px]">
        <li className="flex items-center gap-[8px]">
          <span className={`h-[12px] w-[16px] rounded-[3px] ${ITEM_STYLES.shift}`} />
          <span className="text-[13px] text-[#676e7c]">Schedaddle shift</span>
        </li>
        <li className="flex items-center gap-[8px]">
          <span className={`h-[12px] w-[16px] rounded-[3px] ${ITEM_STYLES.booking}`} />
          <span className="text-[13px] text-[#676e7c]">Booking</span>
        </li>
        {label && (
          <li className="flex items-center gap-[8px]">
            <span className={`h-[12px] w-[16px] rounded-[3px] ${ITEM_STYLES.event}`} />
            <span className="text-[13px] text-[#676e7c]">{label.name} event</span>
          </li>
        )}
      </ul>

      <WeekBoard
        weekStart={weekStart}
        items={items}
        eventIcon={label?.eventIcon ?? CALENDAR_LABELS.google.eventIcon}
      />

      <div className="flex-1" />
      <AppFooter />
    </div>
  );
}
