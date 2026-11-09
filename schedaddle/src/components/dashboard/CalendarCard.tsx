import { DateTime } from "luxon";
import { DEFAULT_ZONE } from "@/lib/calendar/week-events";
import { monthWeeks } from "@/lib/dashboard/today";

/**
 * This month with today marked (Figma 6:36). No backlog story covers this
 * card yet — see the note in the dashboard page.
 */
export default function CalendarCard() {
  const today = DateTime.now().setZone(DEFAULT_ZONE);
  const weeks = monthWeeks(today);

  return (
    <section className="h-full min-h-[316px] rounded-2xl border border-[#e5e7eb] bg-surface-card p-6">
      <h2 className="text-xl font-semibold text-ink">Calendar</h2>
      <p className="mt-4 text-sm text-ink-muted">{today.toFormat("LLLL yyyy")}</p>
      <div className="mt-4 grid grid-cols-7 gap-y-2 text-center text-xs text-ink">
        {["S", "M", "T", "W", "T", "F", "S"].map((day, index) => (
          <span key={`${day}-${index}`} className="text-ink-muted">
            {day}
          </span>
        ))}
        {weeks.flat().map((day, index) =>
          day === today.day ? (
            <span key={index} aria-current="date" className="rounded-md bg-brand py-1 font-semibold text-white">
              {day}
            </span>
          ) : (
            <span key={index} className="py-1">
              {day ?? ""}
            </span>
          ),
        )}
      </div>
    </section>
  );
}
