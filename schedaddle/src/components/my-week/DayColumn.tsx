import Image from "next/image";
import type { DateTime } from "luxon";
import type { CalendarEvent } from "@/lib/calendar/week-events";

/** One day on the week board (Figma 463:24). Today gets the green outline (463:63). */
export default function DayColumn({
  day,
  isToday,
  events,
  eventIcon,
}: {
  day: DateTime;
  isToday: boolean;
  events: CalendarEvent[];
  eventIcon: string;
}) {
  return (
    <li
      aria-current={isToday ? "date" : undefined}
      className={`flex min-w-[112px] flex-1 flex-col items-center gap-[8px] rounded-[10px] px-[8px] pt-[12px] pb-[14px] ${
        isToday ? "border-[1.5px] border-[#2f7d4f] bg-[#e4f0e8]" : "border border-[#dce5df] bg-white"
      }`}
    >
      <span className={`text-[11px] font-medium ${isToday ? "text-[#2f7d4f]" : "text-[#676e7c]"}`}>
        {day.toFormat("ccc")}
      </span>
      <span className={`text-[20px] font-semibold ${isToday ? "text-[#2f7d4f]" : "text-[#1a1d29]"}`}>
        {day.toFormat("d")}
      </span>

      {events.map((event) => (
        // Figma 463:30 — dashed card for an outside-calendar event.
        <div
          key={event.id}
          title={event.title}
          className="flex w-full flex-col gap-[2px] rounded-[7px] border-[1.3px] border-dashed border-[#8aa8c8] bg-white px-[8px] py-[7px]"
        >
          <span className="flex items-center gap-[5px]">
            <Image src={eventIcon} alt="" width={10} height={10} className="size-[10px] shrink-0" />
            <span className="text-[12px] font-semibold text-[#2c4a66]">
              {event.allDay ? "All day" : event.start.toFormat("HH:mm")}
            </span>
          </span>
          <span className="w-full truncate text-[10px] text-[#5b7a98]">{event.title}</span>
        </div>
      ))}
    </li>
  );
}
