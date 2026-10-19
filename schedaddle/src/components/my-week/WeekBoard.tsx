import { DateTime } from "luxon";
import { weekDays } from "@/lib/scheduling/schedule-week";
import { eventsOnDay, type CalendarEvent } from "@/lib/calendar/week-events";
import DayColumn from "./DayColumn";

/**
 * Figma 463:23 — seven day cards on a tinted board.
 *
 * Only calendar events for now. Schedaddle shifts (the green cards in the
 * Figma) need shifts linked to signed-in accounts first.
 */
export default function WeekBoard({
  weekStart,
  events,
  eventIcon,
}: {
  weekStart: DateTime;
  events: CalendarEvent[];
  eventIcon: string;
}) {
  const today = DateTime.now().setZone(weekStart.zone);

  return (
    <div className="w-full overflow-x-auto rounded-[12px] bg-[#f4f8f5] shadow-[0px_1px_3px_1px_rgba(20,32,26,0.04),0px_1px_2px_0px_rgba(20,32,26,0.06)]">
      <ol aria-label="This week" className="flex items-start gap-[10px] p-[18px]">
        {weekDays(weekStart).map((day) => (
          <DayColumn
            key={day.toISODate()}
            day={day}
            isToday={day.hasSame(today, "day")}
            events={eventsOnDay(events, day)}
            eventIcon={eventIcon}
          />
        ))}
      </ol>
    </div>
  );
}
