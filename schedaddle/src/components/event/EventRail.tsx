import Image from "next/image";
import {
  clockLabel,
  shortTimeLabel,
  type BestTime,
  type EventGrid,
} from "@/lib/scheduling/event-grid";

type EventRailProps = {
  grid: EventGrid;
  best: BestTime | null;
  /** Everyone who has added times, in the order they turned up. */
  names: string[];
};

function bestTimeDetail(grid: EventGrid, best: BestTime, total: number): string {
  const who =
    best.count === total
      ? total === 1
        ? "The 1 person so far is free."
        : `All ${total} people so far are free.`
      : `${best.count} of ${total} people so far are free.`;

  if (!best.alternative) return who;
  const { day, slot } = best.alternative;
  return `${who} ${grid.days[day].label} at ${shortTimeLabel(grid.slots[slot])} works too.`;
}

/** PB-03: suggested best time and who has added times (Figma 581:244). */
export default function EventRail({ grid, best, names }: EventRailProps) {
  return (
    <div className="flex w-full shrink-0 flex-col gap-[16px] lg:w-[280px]">
      <section
        aria-live="polite"
        className="flex w-full flex-col gap-[7px] rounded-[12px] border-[1.5px] border-[#2f7d4f] bg-[#e9f3ec] p-[18px]"
      >
        <h2 className="text-[10px] font-semibold text-[#2f7d4f]">BEST TIME</h2>
        {best ? (
          <>
            <p className="text-[19px] font-semibold text-[#1a1d29]">
              {grid.days[best.day].label}, {clockLabel(grid.slots[best.slot])}
            </p>
            <p className="text-[12px] text-[#676e7c]">
              {bestTimeDetail(grid, best, names.length)}
            </p>
          </>
        ) : (
          <>
            <p className="text-[19px] font-semibold text-[#1a1d29]">No times yet</p>
            <p className="text-[12px] text-[#676e7c]">
              Once people mark when they are free, the time that suits the most
              of them shows up here.
            </p>
          </>
        )}
      </section>

      <section className="flex w-full flex-col gap-[10px] rounded-[12px] border border-[#dce5df] bg-white p-[18px]">
        <h2 className="text-[10px] font-semibold text-[#676e7c]">WHO’S ADDED TIMES</h2>
        {names.length > 0 ? (
          <ul className="flex flex-col gap-[10px]">
            {names.map((name, index) => (
              <li key={`${index}-${name}`} className="flex items-center gap-[9px]">
                <Image src="/figma/dot-in.svg" alt="" width={8} height={8} className="shrink-0" />
                <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-[#1a1d29]">
                  {name}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[13px] font-medium text-[#1a1d29]">Nobody yet</p>
        )}
        <p className="text-[12px] text-[#676e7c]">
          Anyone with the link can add theirs - we only know who has turned up so far.
        </p>
      </section>
    </div>
  );
}
