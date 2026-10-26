import Image from "next/image";
import type { DateTime } from "luxon";
import { timeRange, type WeekItem } from "@/lib/my-week/week";

/** Colours for each kind, shared with the key on My Week. Corners are set where they're used. */
export const ITEM_STYLES = {
  // Figma 463:28 — solid green Schedaddle shift.
  shift: "bg-[#7ac792]",
  // Not in the Figma: PB-15 adds bookings, in the stat tiles' amber.
  booking: "border border-[#e8cf9b] bg-[#fbf0da]",
  // Figma 463:30 — dashed card for an outside-calendar event.
  event: "border-[1.3px] border-dashed border-[#8aa8c8] bg-white",
} as const;

function Item({ item, eventIcon }: { item: WeekItem; eventIcon: string }) {
  if (item.kind === "shift") {
    return (
      <div title={`${timeRange(item)} ${item.title}`} className={`flex w-full flex-col gap-[2px] rounded-[7px] px-[8px] py-[7px] ${ITEM_STYLES.shift}`}>
        <span className="text-[12px] font-semibold text-[#1d5335]">{timeRange(item)}</span>
        <span className="w-full truncate text-[10px] text-[#1d5335]">{item.title}</span>
      </div>
    );
  }

  if (item.kind === "booking") {
    return (
      <div
        title={`${timeRange(item)} ${item.title} · ${item.detail}`}
        className={`flex w-full flex-col gap-[2px] rounded-[7px] px-[8px] py-[7px] ${ITEM_STYLES.booking}`}
      >
        <span className="text-[12px] font-semibold text-[#6b4b0f]">{timeRange(item)}</span>
        <span className="w-full truncate text-[10px] text-[#6b4b0f]">{item.title}</span>
        <span className="w-full truncate text-[10px] text-[#8a6a2a]">{item.detail}</span>
      </div>
    );
  }

  return (
    <div title={item.title} className={`flex w-full flex-col gap-[2px] rounded-[7px] px-[8px] py-[7px] ${ITEM_STYLES.event}`}>
      <span className="flex items-center gap-[5px]">
        <Image src={eventIcon} alt="" width={10} height={10} className="size-[10px] shrink-0" />
        <span className="text-[12px] font-semibold text-[#2c4a66]">
          {item.allDay ? "All day" : item.start.toFormat("HH:mm")}
        </span>
      </span>
      <span className="w-full truncate text-[10px] text-[#5b7a98]">{item.title}</span>
    </div>
  );
}

/** One day on the week board (Figma 463:24). Today gets the green outline (463:63). */
export default function DayColumn({
  day,
  isToday,
  items,
  eventIcon,
}: {
  day: DateTime;
  isToday: boolean;
  items: WeekItem[];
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

      {items.map((item) => (
        <Item key={item.id} item={item} eventIcon={eventIcon} />
      ))}
      {items.length === 0 && <span className="sr-only">Nothing scheduled</span>}
    </li>
  );
}
