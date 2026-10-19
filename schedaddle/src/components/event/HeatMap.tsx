import {
  heatStep,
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
};

/** PB-03: everyone's availability stacked into one grid (Figma 581:142). */
export default function HeatMap({
  grid,
  counts,
  total,
  size = "event",
  legend = true,
}: HeatMapProps) {
  const height = rowHeight(grid, size);
  const sizes = gridSize(size);

  return (
    <>
      <div className="flex w-full flex-col">
        <div className="mb-[4px] flex w-full items-center gap-[4px]">
          <div
            className="shrink-0"
            style={{ width: sizes.timeColumn, height: sizes.dayRow }}
          />
          {grid.days.map((day) => (
            <div key={day.key} className="flex min-w-0 flex-1 justify-center">
              <span
                className={`whitespace-nowrap text-[#676e7c] ${size === "event" ? "font-medium" : ""}`}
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
                  className="absolute top-0 left-0 whitespace-nowrap text-[#676e7c]"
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
              const count = counts[dayIndex]?.[slotIndex] ?? 0;
              const label = `${day.label}, ${shortTimeLabel(minute)}: ${count} of ${total} free`;
              return (
                <div
                  key={day.key}
                  role="img"
                  aria-label={label}
                  title={label}
                  className={`min-w-0 flex-1 border border-[#dce5df] ${
                    height >= 20 ? "rounded-[5px]" : "rounded-[3px]"
                  }`}
                  style={{
                    height,
                    backgroundColor: SHADES[heatStep(count, total)],
                  }}
                />
              );
            })}
          </div>
        ))}
      </div>

      {legend && (
        <div className="flex w-full items-center gap-[6px]" aria-hidden="true">
          <span className="text-[11px] text-[#676e7c]">0</span>
          {SHADES.map((shade) => (
            <span
              key={shade}
              className="h-[10px] w-[22px] shrink-0 rounded-[2px] border border-[#dce5df]"
              style={{ backgroundColor: shade }}
            />
          ))}
          <span className="text-[11px] text-[#676e7c]">{total}</span>
        </div>
      )}
    </>
  );
}
