"use client";

import { useRef, type PointerEvent } from "react";
import {
  cellKey,
  clockLabel,
  shortTimeLabel,
  type EventGrid,
} from "@/lib/scheduling/event-grid";
import { gridSize, rowGap, rowHeight, rowLabelled, type GridSize } from "./gridRows";

type PaintGridProps = {
  grid: EventGrid;
  cells: Set<string>;
  /** Locked until the guest has added their name (Figma 505:42). */
  locked: boolean;
  /** Called on every change while painting, so the heat map follows along. */
  onChange: (cells: Set<string>) => void;
  /** Called once a drag or a key press finishes, which is when to save. */
  onCommit: (cells: Set<string>) => void;
  /**
   * What a drag does. "auto" (the event page) fills, or erases if it starts
   * on a filled cell. Add Availability picks with Available / Not Available.
   */
  mode?: "auto" | "paint" | "erase";
  size?: GridSize;
  /** How a cell's day is read out. Saved weekly hours have no real date, so they pass "cccc". */
  dayNameFormat?: string;
};

type Drag = {
  anchor: [number, number];
  /** Whether the drag fills cells or erases them. */
  paint: boolean;
  before: Set<string>;
  current: Set<string>;
};

function cellAt(x: number, y: number): [number, number] | null {
  const element = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-cell]");
  if (!element?.dataset.cell) return null;
  const [day, slot] = element.dataset.cell.split("-").map(Number);
  return [day, slot];
}

/**
 * PB-10: drag across the week to paint the times you are free (Figma 581:42).
 *
 * Dragging fills the rectangle between where you started and where you are,
 * so one drag can cover several hours on several days. Holding Shift extends
 * from the last cell you touched (Figma 56:2's tip). Cells are the event's
 * slot size (PB-12), so 11:30 can be marked on a 30-minute event. Each cell
 * is also a toggle button, so the grid works from the keyboard.
 */
export default function PaintGrid({
  grid,
  cells,
  locked,
  onChange,
  onCommit,
  mode = "auto",
  size = "event",
  dayNameFormat = "cccc d LLLL",
}: PaintGridProps) {
  const drag = useRef<Drag | null>(null);
  const lastCell = useRef<[number, number] | null>(null);

  function fill(to: [number, number]) {
    const current = drag.current;
    if (!current) return;

    const [fromDay, fromSlot] = current.anchor;
    const next = new Set(current.before);

    for (let day = Math.min(fromDay, to[0]); day <= Math.max(fromDay, to[0]); day++) {
      for (let slot = Math.min(fromSlot, to[1]); slot <= Math.max(fromSlot, to[1]); slot++) {
        if (current.paint) next.add(cellKey(day, slot));
        else next.delete(cellKey(day, slot));
      }
    }

    current.current = next;
    onChange(next);
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (locked || event.button !== 0) return;
    const start = cellAt(event.clientX, event.clientY);
    if (!start) return;

    // Keeps the drag going when the pointer leaves the cell it started on,
    // and stops touch screens from scrolling instead of painting.
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);

    const anchor = event.shiftKey && lastCell.current ? lastCell.current : start;
    drag.current = {
      anchor,
      paint: mode === "auto" ? !cells.has(cellKey(anchor[0], anchor[1])) : mode === "paint",
      before: new Set(cells),
      current: cells,
    };
    remember(start);
    fill(start);
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    const over = cellAt(event.clientX, event.clientY);
    if (over) fill(over);
  }

  function remember(cell: [number, number]) {
    lastCell.current = cell;
  }

  function handlePointerUp() {
    if (!drag.current) return;
    const finished = drag.current.current;
    drag.current = null;
    onCommit(finished);
  }

  function toggle(day: number, slot: number) {
    remember([day, slot]);
    const next = new Set(cells);
    const key = cellKey(day, slot);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    onChange(next);
    onCommit(next);
  }

  const labelTone = locked ? "text-[#676e7c]/50" : "text-[#676e7c]";
  const height = rowHeight(grid, size);
  const sizes = gridSize(size);

  return (
    <div
      className="flex w-full touch-none select-none flex-col"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      <div className="mb-[4px] flex w-full items-center gap-[4px]">
        <div className="shrink-0" style={{ width: sizes.timeColumn, height: sizes.dayRow }} />
        {grid.days.map((day) => (
          <div key={day.key} className="flex min-w-0 flex-1 flex-col items-center justify-center">
            {size === "hero" ? (
              // Figma 504:11: "Mon" over a bold "20".
              <>
                <span className={`text-[10px] font-medium ${labelTone}`}>{day.date.toFormat("ccc")}</span>
                <span className="text-[12px] font-semibold text-[#1a1d29]">{day.date.toFormat("d")}</span>
              </>
            ) : (
              <span
                className={`whitespace-nowrap ${size === "event" ? "font-medium" : ""} ${labelTone}`}
                style={{ fontSize: sizes.dayText }}
              >
                {day.label}
              </span>
            )}
          </div>
        ))}
      </div>

      {grid.slots.map((minute, slotIndex) => (
        <div
          key={minute}
          className="flex w-full items-center gap-[4px]"
          style={{ marginTop: rowGap(grid, slotIndex) }}
        >
          <div className="relative shrink-0" style={{ width: sizes.timeColumn, height }}>
            {rowLabelled(grid, slotIndex) && (
              <span
                className={`absolute top-0 left-0 whitespace-nowrap ${labelTone}`}
                style={{ fontSize: sizes.timeText, lineHeight: `${sizes.hour}px` }}
              >
                {shortTimeLabel(minute)}
              </span>
            )}
          </div>

          {grid.days.map((day, dayIndex) => {
            const marked = cells.has(cellKey(dayIndex, slotIndex));
            return (
              <button
                key={day.key}
                type="button"
                data-cell={cellKey(dayIndex, slotIndex)}
                disabled={locked}
                aria-pressed={marked}
                aria-label={`${day.date.toFormat(dayNameFormat)}, ${clockLabel(minute)}`}
                // Pointer drags are handled above; this is the keyboard path
                // (Enter or Space), where the click has no pointer behind it.
                onClick={(event) => {
                  if (event.detail === 0) toggle(dayIndex, slotIndex);
                }}
                style={{ height }}
                className={`min-w-0 flex-1 cursor-pointer border focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2f7d4f] disabled:cursor-not-allowed ${
                  height >= 20 ? "rounded-[5px]" : "rounded-[3px]"
                } ${
                  locked
                    ? "border-[#dce5df] bg-[#f4f6f5]"
                    : marked
                      ? "border-[#5fa97a] bg-[#7fc894]"
                      : "border-[#dce5df] bg-white hover:bg-[#f4f8f5]"
                }`}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}
