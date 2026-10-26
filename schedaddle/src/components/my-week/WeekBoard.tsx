import { DateTime } from "luxon";
import { itemsOnDay, type WeekItem } from "@/lib/my-week/week";
import { weekDays } from "@/lib/scheduling/schedule-week";
import DayColumn from "./DayColumn";

/**
 * Figma 463:23 — seven day cards on a tinted board, with the member's
 * shifts, bookings and calendar events together (PB-15).
 */
export default function WeekBoard({
  weekStart,
  items,
  eventIcon,
}: {
  weekStart: DateTime;
  items: WeekItem[];
  eventIcon: string;
}) {
  const today = DateTime.now().setZone(weekStart.zone);

  return (
    <div className="w-full overflow-x-auto rounded-[12px] bg-[#f4f8f5] shadow-[0px_1px_3px_1px_rgba(20,32,26,0.04),0px_1px_2px_0px_rgba(20,32,26,0.06)]">
      <ol aria-label={`Week of ${weekStart.toFormat("d MMMM")}`} className="flex items-start gap-[10px] p-[18px]">
        {weekDays(weekStart).map((day) => (
          <DayColumn
            key={day.toISODate()}
            day={day}
            isToday={day.hasSame(today, "day")}
            items={itemsOnDay(items, day)}
            eventIcon={eventIcon}
          />
        ))}
      </ol>
    </div>
  );
}
