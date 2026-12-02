"use client";

import { useId, useState } from "react";
import {
  addBlock,
  blocksForDay,
  boundaryMinute,
  describeBlock,
  removeBlock,
  validateBlock,
  type Block,
} from "@/lib/availability/grid-input";
import { clockLabel, type EventGrid } from "@/lib/scheduling/event-grid";

type ManualEntryProps = {
  grid: EventGrid;
  cells: Set<string>;
  disabled: boolean;
  onChange: (cells: Set<string>) => void;
  /**
   * "card" is Add Availability's own panel (Figma 56:2). "inline" sits inside
   * another panel, such as the event page's or the landing page creator's.
   */
  variant?: "card" | "inline";
  /** How each day is named. Weekly hours use "cccc" ("Monday"); dated grids add the date. */
  dayNameFormat?: string;
};

const CARD =
  "rounded-[16px] border border-[#e5e7eb] bg-[#f4f8f5] shadow-[0px_1px_3px_1px_rgba(20,32,26,0.04),0px_1px_2px_0px_rgba(20,32,26,0.06)]";

/**
 * PB-11: add a time block by day, for anyone who can't drag (Figma 56:2,
 * "Add Manually"). An end before the start, or an overlap with a time
 * already marked, is refused with a reason.
 */
export default function ManualEntry({
  grid,
  cells,
  disabled,
  onChange,
  variant = "card",
  dayNameFormat = "cccc",
}: ManualEntryProps) {
  const id = useId();
  const [openDay, setOpenDay] = useState<number | null>(null);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(2);
  const [error, setError] = useState("");
  const boundaries = grid.slots.length;
  const inline = variant === "inline";

  function open(day: number) {
    setOpenDay(day);
    setStart(0);
    setEnd(Math.min(boundaries, Math.round(60 / grid.slotMinutes)));
    setError("");
  }

  function add() {
    if (openDay === null) return;
    const block: Block = { day: openDay, start, end };
    const problem = validateBlock(grid, cells, block);
    if (problem) {
      setError(problem);
      return;
    }
    onChange(addBlock(cells, block));
    setOpenDay(null);
  }

  return (
    <section className={inline ? "flex flex-col gap-[10px]" : `${CARD} flex flex-col gap-[12px] p-[20px]`}>
      {!inline && (
        <>
          <h2 className="text-[14px] leading-[20px] font-medium text-[#1a1d29]">Add Manually</h2>
          <p className="text-[12px] leading-[16px] text-[#5e6471]">
            If drag-select doesn&apos;t work, add a time block by day.
          </p>
        </>
      )}

      <ul className="flex flex-col gap-[10px]">
        {grid.days.map((day, dayIndex) => {
          const blocks = blocksForDay(grid, cells, dayIndex);
          const dayName = day.date.toFormat(dayNameFormat);
          return (
            <li key={day.key} className="flex flex-col gap-[6px]">
              <div className="flex items-center gap-[8px]">
                <span className="text-[12px] leading-[16px] text-[#1a1d29]">{dayName}</span>
                <span className="flex-1" />
                {openDay !== dayIndex && (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => open(dayIndex)}
                    aria-label={`Add a time on ${dayName}`}
                    className="rounded-[6px] border border-[#1a1d29] px-[10px] py-[4px] text-[12px] leading-[16px] text-[#1a1d29] hover:bg-white disabled:opacity-40"
                  >
                    + Add Time
                  </button>
                )}
              </div>

              {blocks.length > 0 && (
                <ul className="flex flex-wrap gap-[6px]">
                  {blocks.map((block) => (
                    <li
                      key={block.start}
                      className={`flex items-center gap-[6px] rounded-full px-[10px] py-[3px] text-[12px] text-[#1a1d29] ${
                        inline ? "bg-[#e9f3ec]" : "bg-white"
                      }`}
                    >
                      {describeBlock(grid, block)}
                      {!disabled && (
                        <button
                          type="button"
                          onClick={() => onChange(removeBlock(cells, block))}
                          aria-label={`Remove ${dayName} ${describeBlock(grid, block)}`}
                          className="text-[#5e6471] hover:text-[#8a1c1c]"
                        >
                          ×
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              {openDay === dayIndex && (
                <div
                  className={`flex flex-col gap-[6px] rounded-[10px] p-[10px] ${
                    inline ? "border border-[#dce5df] bg-[#f8faf8]" : "bg-white"
                  }`}
                >
                  <div className="flex items-center gap-[6px] text-[12px]">
                    <label className="sr-only" htmlFor={`${id}-start-${dayIndex}`}>
                      Start time
                    </label>
                    <select
                      id={`${id}-start-${dayIndex}`}
                      value={start}
                      onChange={(event) => setStart(Number(event.target.value))}
                      className="min-w-0 flex-1 rounded-[6px] border border-[#dce5df] bg-white px-[6px] py-[4px]"
                    >
                      {Array.from({ length: boundaries }, (_, index) => (
                        <option key={index} value={index}>
                          {clockLabel(boundaryMinute(grid, index))}
                        </option>
                      ))}
                    </select>
                    <span className="text-[#5e6471]">to</span>
                    <label className="sr-only" htmlFor={`${id}-end-${dayIndex}`}>
                      End time
                    </label>
                    <select
                      id={`${id}-end-${dayIndex}`}
                      value={end}
                      onChange={(event) => setEnd(Number(event.target.value))}
                      className="min-w-0 flex-1 rounded-[6px] border border-[#dce5df] bg-white px-[6px] py-[4px]"
                    >
                      {Array.from({ length: boundaries }, (_, index) => (
                        <option key={index + 1} value={index + 1}>
                          {clockLabel(boundaryMinute(grid, index + 1))}
                        </option>
                      ))}
                    </select>
                  </div>
                  {error && (
                    <p role="alert" className="text-[12px] text-[#8a1c1c]">
                      {error}
                    </p>
                  )}
                  <div className="flex justify-end gap-[6px]">
                    <button
                      type="button"
                      onClick={() => setOpenDay(null)}
                      className="rounded-[6px] px-[10px] py-[4px] text-[12px] text-[#5e6471]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={add}
                      className="rounded-[6px] bg-[#2f7d4f] px-[10px] py-[4px] text-[12px] font-medium text-white"
                    >
                      Add
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
