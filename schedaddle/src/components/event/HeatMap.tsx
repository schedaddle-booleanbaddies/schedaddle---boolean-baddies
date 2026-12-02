"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import {
  clockLabel,
  heatStep,
  moveCell,
  shortTimeLabel,
  type EventGrid,
} from "@/lib/scheduling/event-grid";
import {
  gridSize,
  rowGap,
  rowHeight,
  rowLabelled,
  type GridSize,
} from "./gridRows";

/** Figma 581:237-242: white for nobody, darkening to brand green for everyone. */
export const SHADES = [
  "#ffffff",
  "#ddf0e4",
  "#b8e0c8",
  "#8fcda8",
  "#63b888",
  "#2f7d4f",
];

type HeatMapProps = {
  grid: EventGrid;
  /** counts[day][slot] */
  counts: number[][];
  /** Everyone who has added times, the top of the scale. */
  total: number;
  size?: GridSize;
  /** The 0 … N key under the grid. Results draws its own above it (Figma 57:2). */
  legend?: boolean;
  /** Who is counted, for the "3 of 4 people free" line. */
  noun?: string;
  /** Words for a cell's count, when "3 of 4 people free" doesn't fit, e.g. one person's times. */
  countText?: (count: number, total: number) => string;
};

type Cell = [day: number, slot: number];

/**
 * PB-03: everyone's availability stacked into one grid (Figma 581:142).
 *
 * The shade shows how many people are free. Tapping a cell, or moving to it
 * with the arrow keys, shows the exact count in the cell and under the grid
 * (AC 2), so it reads on a phone, where there's no hover.
 */
export default function HeatMap({
  grid,
  counts,
  total,
  size = "event",
  legend = true,
  noun = "people",
  countText = (count, of) => `${count} of ${of} ${noun} free`,
}: HeatMapProps) {
  const height = rowHeight(grid, size);
  const sizes = gridSize(size);
  const container = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<Cell | null>(null);

  // A selection from before the grid changed (slot size, dates) may no longer exist.
  const current =
    selected && selected[0] < grid.days.length && selected[1] < grid.slots.length ? selected : null;
  const focusable: Cell = current ?? [0, 0];

  const countAt = (day: number, slot: number) => counts[day]?.[slot] ?? 0;
  const describe = (day: number, slot: number) =>
    `${grid.days[day].label}, ${clockLabel(grid.slots[slot])}: ${countText(countAt(day, slot), total)}`;

  function move(event: KeyboardEvent<HTMLButtonElement>, day: number, slot: number) {
    const next = moveCell(grid, [day, slot], event.key);
    if (!next) return;
    event.preventDefault();
    setSelected(next);
    container.current
      ?.querySelector<HTMLButtonElement>(`[data-heat="${next[0]}-${next[1]}"]`)
      ?.focus();
  }

  return (
    <>
      <div ref={container} className="flex w-full flex-col">
        <div className="mb-[4px] flex w-full items-center gap-[4px]">
          <div
            className="shrink-0"
            style={{ width: sizes.timeColumn, height: sizes.dayRow }}
          />
          {grid.days.map((day) => (
            <div key={day.key} className="flex min-w-0 flex-1 justify-center">
              <span
                className={`whitespace-nowrap text-[#5e6471] ${size === "event" ? "font-medium" : ""}`}
                style={{ fontSize: sizes.dayText }}
              >
                {day.label}
              </span>
            </div>
          ))}
        </div>

        {grid.slots.map((minute, slotIndex) => (
          <div
            key={minute}
            className="flex w-full items-center gap-[4px]"
            style={{ marginTop: rowGap(grid, slotIndex) }}
          >
            <div
              className="relative shrink-0"
              style={{ width: sizes.timeColumn, height }}
            >
              {rowLabelled(grid, slotIndex) && (
                <span
                  className="absolute top-0 left-0 whitespace-nowrap text-[#5e6471]"
                  style={{
                    fontSize: sizes.timeText,
                    lineHeight: `${sizes.hour}px`,
                  }}
                >
                  {shortTimeLabel(minute)}
                </span>
              )}
            </div>

            {grid.days.map((day, dayIndex) => {
              const count = countAt(dayIndex, slotIndex);
              const step = heatStep(count, total);
              const isSelected = current?.[0] === dayIndex && current?.[1] === slotIndex;
              const label = describe(dayIndex, slotIndex);
              return (
                <button
                  key={day.key}
                  type="button"
                  data-heat={`${dayIndex}-${slotIndex}`}
                  aria-label={label}
                  aria-pressed={isSelected}
                  title={label}
                  // One tab stop for the whole grid; arrow keys move within it.
                  tabIndex={focusable[0] === dayIndex && focusable[1] === slotIndex ? 0 : -1}
                  onClick={() => setSelected(isSelected ? null : [dayIndex, slotIndex])}
                  onKeyDown={(event) => move(event, dayIndex, slotIndex)}
                  className={`flex min-w-0 flex-1 items-center justify-center border text-[10px] leading-none font-semibold focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2f7d4f] ${
                    height >= 20 ? "rounded-[5px]" : "rounded-[3px]"
                  } ${isSelected ? "border-[#1a1d29] border-[1.5px]" : "border-[#dce5df]"} ${
                    step >= 4 ? "text-white" : "text-[#1a1d29]"
                  }`}
                  style={{
                    height,
                    backgroundColor: SHADES[step],
                  }}
                >
                  {isSelected && height >= 12 ? count : null}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <p aria-live="polite" className="w-full text-[12px] text-[#5e6471]">
        {current ? (
          <span className="font-medium text-[#1a1d29]">{describe(current[0], current[1])}</span>
        ) : (
          "Tap a time to see how many are free."
        )}
      </p>

      {legend && (
        <div className="flex w-full items-center gap-[6px]" aria-hidden="true">
          <span className="text-[11px] text-[#5e6471]">0</span>
          {SHADES.map((shade) => (
            <span
              key={shade}
              className="h-[10px] w-[22px] shrink-0 rounded-[2px] border border-[#dce5df]"
              style={{ backgroundColor: shade }}
            />
          ))}
          <span className="text-[11px] text-[#5e6471]">{total}</span>
        </div>
      )}
    </>
  );
}
