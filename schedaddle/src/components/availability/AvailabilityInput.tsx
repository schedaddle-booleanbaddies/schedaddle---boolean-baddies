"use client";

import Image from "next/image";
import Link from "next/link";
import { startTransition, useActionState, useMemo, useState } from "react";
import PaintGrid from "@/components/event/PaintGrid";
import SuccessModal from "@/components/app/SuccessModal";
import {
  addBlock,
  blocksForDay,
  boundaryMinute,
  cellsFromWindows,
  describeBlock,
  removeBlock,
  validateBlock,
  weeklyGrid,
  windowsFromCells,
  type Block,
} from "@/lib/availability/grid-input";
import { MAX_WINDOWS, type WeeklyWindow } from "@/lib/availability/weekly";
import {
  buildGrid,
  cellsFromRanges,
  clockLabel,
  hoursLabel,
  rangesFromCells,
  type EventGrid,
  type SlotMinutes,
} from "@/lib/scheduling/event-grid";

/** What a save returns. On success, the copy for the confirmation (Figma 427:2). */
export type AvailabilityInputResult =
  | { ok: false; message: string }
  | {
      ok: true;
      title: string;
      body: string;
      secondary: { label: string; href: string };
      primary: { label: string; href: string };
    }
  | null;

type Action = (previous: AvailabilityInputResult, formData: FormData) => Promise<AvailabilityInputResult>;

type Range = { start: string; end: string };

type CommonProps = {
  dayStartHour: number;
  dayEndHour: number;
  slotMinutes: SlotMinutes;
  timeZone: string;
  action: Action;
};

type PollProps = CommonProps & {
  kind: "poll";
  eventName: string;
  startDate: string;
  endDate: string;
  /** What they sent before, or their saved hours (PB-02) for a first answer. */
  initialRanges: Range[];
  prefilledFromSaved: boolean;
  repeatWeeklyDefault: boolean;
  closed: boolean;
};

type WeeklyProps = CommonProps & {
  kind: "weekly";
  initialWindows: WeeklyWindow[];
  /** Where Skip goes. */
  skipHref: string;
};

type AvailabilityInputProps = PollProps | WeeklyProps;

const SLOT_OPTIONS: { value: SlotMinutes; label: string }[] = [
  { value: 60, label: "1 hour" },
  { value: 30, label: "30 minutes" },
  { value: 15, label: "15 minutes" },
];

const CARD =
  "rounded-[16px] border border-[#e5e7eb] bg-[#f4f8f5] shadow-[0px_1px_3px_1px_rgba(20,32,26,0.04),0px_1px_2px_0px_rgba(20,32,26,0.06)]";

function makeGrid(props: AvailabilityInputProps, slotMinutes: SlotMinutes): EventGrid {
  const hours = { dayStartHour: props.dayStartHour, dayEndHour: props.dayEndHour };
  return props.kind === "weekly"
    ? weeklyGrid(hours, slotMinutes, props.timeZone)
    : buildGrid({
        startDate: props.startDate,
        endDate: props.endDate,
        ...hours,
        slotMinutes,
        timeZone: props.timeZone,
        dayLabel: "ccc",
      });
}

function initialCells(props: AvailabilityInputProps, grid: EventGrid): Set<string> {
  return props.kind === "weekly"
    ? cellsFromWindows(grid, props.initialWindows)
    : cellsFromRanges(
        grid,
        props.initialRanges.map((range) => ({ start: new Date(range.start), end: new Date(range.end) }))
      );
}

/**
 * Add Availability (Figma 56:2): answering a poll (PB-04) or editing saved
 * weekly hours (PB-02). Drag across the grid (PB-10), or add a block by day
 * when dragging doesn't work (PB-11). Slot size changes how finely the grid
 * marks time (PB-12). "Repeat Weekly" on a poll answer also saves it as the
 * person's weekly hours.
 */
export default function AvailabilityInput(props: AvailabilityInputProps) {
  const [slotMinutes, setSlotMinutes] = useState<SlotMinutes>(props.slotMinutes);
  const grid = useMemo(() => makeGrid(props, slotMinutes), [props, slotMinutes]);
  const [cells, setCells] = useState(() => initialCells(props, makeGrid(props, props.slotMinutes)));
  const [mode, setMode] = useState<"paint" | "erase">("paint");
  const [repeatWeekly, setRepeatWeekly] = useState(
    props.kind === "weekly" ? true : props.repeatWeeklyDefault
  );
  const [result, submit, saving] = useActionState(props.action, null);

  const closed = props.kind === "poll" && props.closed;
  const windows = useMemo(() => windowsFromCells(grid, cells), [grid, cells]);
  const tooMany = windows.length > MAX_WINDOWS;

  function changeSlotSize(next: SlotMinutes) {
    // Keep what's marked: as times, then back onto the new grid. Going
    // coarser drops part-filled slots, as a 1-hour grid can't show 9:30.
    const ranges = rangesFromCells(grid, cells);
    const nextGrid = makeGrid(props, next);
    setCells(cellsFromRanges(nextGrid, ranges));
    setSlotMinutes(next);
  }

  function send(skipped: boolean) {
    const chosen = skipped ? new Set<string>() : cells;
    const formData = new FormData();
    formData.set(
      "ranges",
      JSON.stringify(
        rangesFromCells(grid, chosen).map((range) => ({
          start: range.start.toISOString(),
          end: range.end.toISOString(),
        }))
      )
    );
    formData.set("windows", JSON.stringify(windowsFromCells(grid, chosen)));
    formData.set("repeatWeekly", repeatWeekly && !skipped ? "on" : "");
    startTransition(() => submit(formData));
  }

  const markedDays = new Set(windows.map((window) => window.weekday)).size;
  const title =
    props.kind === "weekly" && props.initialWindows.length > 0 ? "Edit Availability" : "Add Availability";

  return (
    <div className="flex w-full flex-col gap-[24px]">
      <div aria-hidden="true" className="flex w-full gap-[8px]">
        <span className="h-[6px] flex-1 rounded-[3px] bg-[#2f7d4f]" />
        <span className="h-[6px] flex-1 rounded-[3px] bg-[#e5e7eb]" />
        <span className="h-[6px] flex-1 rounded-[3px] bg-[#e5e7eb]" />
      </div>

      <div className="flex flex-col gap-[4px]">
        <h1 className="text-[36px] leading-[44px] font-semibold text-[#1a1d29]">{title}</h1>
        <p className="text-[14px] leading-[20px] text-[#676e7c]">
          {props.kind === "weekly"
            ? "Mark when you're usually free. Polls and booking links use these hours, so you only set them once."
            : "Mark when you're free for the upcoming week. Drag across the grid, or add times manually."}
        </p>
        {props.kind === "poll" && props.prefilledFromSaved && !closed && (
          <p className="text-[13px] text-[#2f7d4f]">
            Filled in from your saved hours. Change anything that&apos;s different this week.
          </p>
        )}
      </div>

      <div className="flex w-full flex-col gap-[10px] sm:flex-row sm:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-[6px]">
          <label htmlFor="event-name" className="text-[14px] leading-[20px] font-medium text-[#1a1d29]">
            {props.kind === "poll" ? "Event name" : "Saved as"}
          </label>
          <input
            id="event-name"
            readOnly
            value={props.kind === "poll" ? props.eventName : "My weekly availability"}
            className="w-full rounded-[10px] border border-[#e5e7eb] bg-[#f8f9fb] px-[14px] py-[12px] text-[16px] leading-[24px] text-[#1a1d29]"
          />
        </div>
        <div className="flex shrink-0 flex-col gap-[6px]">
          <label htmlFor="slot-size" className="text-[12px] font-medium text-[#1a1d29]">
            Slot size
          </label>
          <div className="relative">
            <select
              id="slot-size"
              value={slotMinutes}
              disabled={closed}
              onChange={(event) => changeSlotSize(Number(event.target.value) as SlotMinutes)}
              className="appearance-none rounded-[8px] border border-[#dce5df] bg-white py-[12px] pr-[36px] pl-[14px] text-[14px] font-medium text-[#1a1d29]"
            >
              {SLOT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <Image
              src="/figma/icon-chevron-down.svg"
              alt=""
              width={13}
              height={13}
              className="pointer-events-none absolute top-1/2 right-[14px] -translate-y-1/2"
            />
          </div>
        </div>
      </div>

      <div role="radiogroup" aria-label="What dragging marks" className="flex items-center gap-[12px]">
        {(
          [
            { value: "paint", label: "Available", dot: "#6bcf7f" },
            { value: "erase", label: "Not Available", dot: "#e36a6a" },
          ] as const
        ).map((option) => {
          const active = mode === option.value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={closed}
              onClick={() => setMode(option.value)}
              className={`flex items-center gap-[8px] rounded-full px-[18px] py-[10px] text-[14px] leading-[20px] font-medium text-[#1a1d29] ${
                active ? "bg-[#6bcf7f]/90" : "border border-[#e5e7eb] bg-white"
              }`}
            >
              <span className="size-[10px] rounded-[5px]" style={{ backgroundColor: option.dot }} />
              {option.label}
            </button>
          );
        })}
      </div>

      <div className="flex w-full flex-col items-stretch gap-[24px] lg:flex-row">
        <section className={`${CARD} flex min-w-0 flex-1 flex-col gap-[12px] p-[20px]`}>
          <div className="flex flex-wrap items-center justify-between gap-[8px]">
            <h2 className="text-[14px] leading-[20px] font-medium text-[#1a1d29]">
              {closed ? "This poll is closed" : "Drag to select your free hours"}
            </h2>
            <p className="text-[12px] leading-[16px] text-[#676e7c]">
              {closed ? "It isn't taking any more answers." : "Tip: hold Shift to extend a selection"}
            </p>
          </div>
          <PaintGrid
            grid={grid}
            cells={cells}
            locked={closed}
            mode={mode}
            size="input"
            dayNameFormat={props.kind === "weekly" ? "cccc" : "cccc d LLLL"}
            onChange={setCells}
            onCommit={setCells}
          />
          <p className="text-[12px] font-medium text-[#2f7d4f]" aria-live="polite">
            {hoursLabel(cells.size, grid.slotMinutes)} marked
          </p>
        </section>

        <div className="flex w-full shrink-0 flex-col gap-[16px] lg:w-[300px]">
          <ManualEntry grid={grid} cells={cells} disabled={closed} onChange={setCells} />

          <div className={`${CARD} flex items-center gap-[12px] px-[20px] py-[16px]`}>
            <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
              <p id="repeat-weekly-label" className="text-[14px] leading-[20px] font-medium text-[#1a1d29]">
                Repeat Weekly
              </p>
              <p className="text-[12px] leading-[16px] text-[#676e7c]">
                {props.kind === "weekly"
                  ? "These are your hours for every week."
                  : "Apply this availability every week."}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={repeatWeekly}
              aria-labelledby="repeat-weekly-label"
              disabled={props.kind === "weekly" || closed}
              onClick={() => setRepeatWeekly((on) => !on)}
              className={`flex h-[22px] w-[40px] shrink-0 items-center rounded-[11px] px-[2px] disabled:cursor-not-allowed ${
                repeatWeekly ? "justify-end bg-[#2f7d4f]" : "justify-start bg-[#dce5df]"
              }`}
            >
              <span className="size-[18px] rounded-[9px] bg-white" />
            </button>
          </div>
        </div>
      </div>

      {!closed && (
        <div className="flex w-full flex-wrap items-center justify-end gap-[12px]">
          <div aria-live="polite" className="mr-auto text-[14px] text-[#8a1c1c]">
            {tooMany
              ? `You can mark up to ${MAX_WINDOWS} separate blocks. Join some up.`
              : result && !result.ok
                ? result.message
                : null}
          </div>
          {props.kind === "weekly" ? (
            <Link
              href={props.skipHref}
              className="rounded-[10px] border-[1.5px] border-[#1a1d29] px-[28px] py-[14px] text-[14px] leading-[20px] font-medium text-[#1a1d29]"
            >
              Skip
            </Link>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => send(true)}
              title="Send that none of these times work"
              className="rounded-[10px] border-[1.5px] border-[#1a1d29] px-[28px] py-[14px] text-[14px] leading-[20px] font-medium text-[#1a1d29] disabled:opacity-50"
            >
              Skip
            </button>
          )}
          <button
            type="button"
            disabled={saving || tooMany}
            onClick={() => send(false)}
            className="rounded-[10px] bg-[#2f7d4f] px-[28px] py-[14px] text-[14px] leading-[20px] font-medium text-white hover:bg-[#24603c] disabled:opacity-50"
          >
            {saving ? "Submitting..." : "Submit Availability"}
          </button>
        </div>
      )}

      {result?.ok && (
        <SuccessModal
          title={result.title}
          body={result.body}
          recap={`${hoursLabel(cells.size, grid.slotMinutes)} marked available across ${markedDays} ${
            markedDays === 1 ? "day" : "days"
          }`}
          secondary={result.secondary}
          primary={result.primary}
        />
      )}
    </div>
  );
}

/** PB-11: add a time block by day, for anyone who can't drag (Figma 56:2, "Add Manually"). */
function ManualEntry({
  grid,
  cells,
  disabled,
  onChange,
}: {
  grid: EventGrid;
  cells: Set<string>;
  disabled: boolean;
  onChange: (cells: Set<string>) => void;
}) {
  const [openDay, setOpenDay] = useState<number | null>(null);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(2);
  const [error, setError] = useState("");
  const boundaries = grid.slots.length;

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
    <section className={`${CARD} flex flex-col gap-[12px] p-[20px]`}>
      <h2 className="text-[14px] leading-[20px] font-medium text-[#1a1d29]">Add Manually</h2>
      <p className="text-[12px] leading-[16px] text-[#676e7c]">
        If drag-select doesn&apos;t work, add a time block by day.
      </p>

      <ul className="flex flex-col gap-[10px]">
        {grid.days.map((day, dayIndex) => {
          const blocks = blocksForDay(grid, cells, dayIndex);
          const dayName = day.date.toFormat("cccc");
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
                      className="flex items-center gap-[6px] rounded-full bg-white px-[10px] py-[3px] text-[12px] text-[#1a1d29]"
                    >
                      {describeBlock(grid, block)}
                      {!disabled && (
                        <button
                          type="button"
                          onClick={() => onChange(removeBlock(cells, block))}
                          aria-label={`Remove ${dayName} ${describeBlock(grid, block)}`}
                          className="text-[#676e7c] hover:text-[#8a1c1c]"
                        >
                          ×
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              {openDay === dayIndex && (
                <div className="flex flex-col gap-[6px] rounded-[10px] bg-white p-[10px]">
                  <div className="flex items-center gap-[6px] text-[12px]">
                    <label className="sr-only" htmlFor={`manual-start-${dayIndex}`}>
                      Start time
                    </label>
                    <select
                      id={`manual-start-${dayIndex}`}
                      value={start}
                      onChange={(event) => setStart(Number(event.target.value))}
                      className="min-w-0 flex-1 rounded-[6px] border border-[#dce5df] px-[6px] py-[4px]"
                    >
                      {Array.from({ length: boundaries }, (_, index) => (
                        <option key={index} value={index}>
                          {clockLabel(boundaryMinute(grid, index))}
                        </option>
                      ))}
                    </select>
                    <span className="text-[#676e7c]">to</span>
                    <label className="sr-only" htmlFor={`manual-end-${dayIndex}`}>
                      End time
                    </label>
                    <select
                      id={`manual-end-${dayIndex}`}
                      value={end}
                      onChange={(event) => setEnd(Number(event.target.value))}
                      className="min-w-0 flex-1 rounded-[6px] border border-[#dce5df] px-[6px] py-[4px]"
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
                      className="rounded-[6px] px-[10px] py-[4px] text-[12px] text-[#676e7c]"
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
