import Link from "next/link";
import { DateTime } from "luxon";
import { DEFAULT_ZONE } from "@/lib/calendar/week-events";
import { loadMyWeek } from "@/lib/my-week/my-week-data";
import { itemsOnDay, selectedWeek, timeRange, weekItems } from "@/lib/my-week/week";
import { weekDays } from "@/lib/scheduling/schedule-week";

/**
 * PB-15 — this week's shifts and bookings on the Dashboard (Figma 6:2).
 * Calendar events are only on My Week, so the Dashboard doesn't wait on
 * Google or Outlook.
 */
export default async function WeekAtAGlance() {
  const weekStart = selectedWeek(undefined, DEFAULT_ZONE);
  const myWeek = await loadMyWeek(weekStart);
  const items = weekItems(myWeek?.shifts ?? [], myWeek?.bookings ?? [], [], DEFAULT_ZONE);
  const today = DateTime.now().setZone(DEFAULT_ZONE);
  const weekEnd = weekStart.plus({ days: 6 });
  const range =
    weekStart.month === weekEnd.month
      ? `${weekStart.toFormat("MMMM d")} – ${weekEnd.toFormat("d")}`
      : `${weekStart.toFormat("MMMM d")} – ${weekEnd.toFormat("MMMM d")}`;

  return (
    <section className="rounded-2xl bg-surface-card p-6 shadow-[0px_1px_3px_1px_rgba(20,32,26,0.04),0px_1px_2px_0px_rgba(20,32,26,0.06)]">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-baseline gap-3">
          <h2 className="text-xl font-semibold text-ink">This Week at a Glance</h2>
          <span className="text-sm text-ink-muted">{range}</span>
        </div>
        <Link href="/my-week" className="shrink-0 text-sm font-medium whitespace-nowrap text-brand-strong">
          View My Week →
        </Link>
      </div>

      {!myWeek && <p className="mt-3 text-sm text-ink-muted">Your shifts couldn&apos;t be loaded. Refresh to try again.</p>}

      <ol className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {weekDays(weekStart).map((day) => {
          const isToday = day.hasSame(today, "day");
          const onDay = itemsOnDay(items, day);
          const shifts = onDay.filter((item) => item.kind === "shift");
          const bookings = onDay.filter((item) => item.kind === "booking").length;

          return (
            <li
              key={day.toISODate()}
              aria-current={isToday ? "date" : undefined}
              className={`flex flex-col gap-1.5 rounded-xl border p-3 text-center ${isToday ? "border-brand bg-brand-subtle" : "border-line bg-white"}`}
            >
              <p className="text-xs text-ink-muted">{day.toFormat("ccc")}</p>
              <p className={`text-xl font-semibold ${isToday ? "text-brand-text" : "text-ink"}`}>{day.toFormat("d")}</p>
              {!myWeek ? null : shifts.length === 0 ? (
                <p className="rounded-lg bg-[#eef1ef] px-2 py-1.5 text-xs font-medium text-ink-muted">Off</p>
              ) : (
                shifts.map((shift) => (
                  <p key={shift.id} title={shift.title} className="rounded-lg bg-[#7ac792] px-2 py-1.5 text-xs font-medium text-[#1d5335]">
                    {timeRange(shift)}
                  </p>
                ))
              )}
              {bookings > 0 && (
                <p className="rounded-lg bg-[#fbf0da] px-2 py-1 text-[11px] font-medium text-[#6b4b0f]">
                  {bookings} booking{bookings === 1 ? "" : "s"}
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
