"use client";

import Image from "next/image";
import Link from "next/link";
import { startTransition, useActionState, useMemo, useState } from "react";
import PaintGrid from "@/components/event/PaintGrid";
import SuccessModal from "@/components/app/SuccessModal";
import { CALENDAR_LABELS } from "@/components/my-week/providers";
import type { CalendarConflicts } from "@/lib/availability/calendar-conflicts";
import { busyFromStrings, conflictCells, countBusyInView } from "@/lib/availability/conflicts";
import ManualEntry from "./ManualEntry";
import { cellsFromWindows, weeklyGrid, windowsFromCells } from "@/lib/availability/grid-input";
import { MAX_WINDOWS, type WeeklyWindow } from "@/lib/availability/weekly";
import {
  buildGrid,
  cellsFromRanges,
  hoursLabel,
  rangesFromCells,
  timeLostBySlotChange,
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
  /** PB-08: busy times from the user's connected calendar, or nothing when there isn't one. */
  calendarConflicts?: CalendarConflicts | null;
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

/** "1-hour slots", for the message when a switch would drop marked time. */
const SLOT_NAMES: Record<SlotMinutes, string> = { 60: "1-hour", 30: "30-minute", 15: "15-minute" };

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
  // Why the slot size didn't change, when changing it would have lost time.
  const [slotNotice, setSlotNotice] = useState<string | null>(null);
  const [repeatWeekly, setRepeatWeekly] = useState(
    props.kind === "weekly" ? true : props.repeatWeeklyDefault
  );
  const [result, submit, saving] = useActionState(props.action, null);

  // PB-08: the user's calendar busy times over the grid. Without a calendar
  // (AC 3) these are empty and nothing below changes.
  const calendar = props.calendarConflicts ? CALENDAR_LABELS[props.calendarConflicts.provider] : null;
  const busy = useMemo(
    () => (props.calendarConflicts ? busyFromStrings(props.calendarConflicts.busy) : []),
    [props.calendarConflicts],
  );
  const busyCells = useMemo(() => conflictCells(grid, busy), [grid, busy]);
  const conflictCount = useMemo(() => countBusyInView(grid, busy), [grid, busy]);
  const markedBusy = [...cells].filter((cell) => busyCells.has(cell)).length;

  const closed = props.kind === "poll" && props.closed;
  const windows = useMemo(() => windowsFromCells(grid, cells), [grid, cells]);
  const tooMany = windows.length > MAX_WINDOWS;

  function changeSlotSize(next: SlotMinutes) {
    // Keep what's marked: as times, then back onto the new grid. A coarser
    // grid can't show part-filled slots (a 1-hour grid can't show 9:15), so
    // rather than silently dropping that time (PB-12 AC 3), stay on this size
    // and say which times don't fit.
    const nextGrid = makeGrid(props, next);
    const lost = timeLostBySlotChange(grid, cells, nextGrid);
    if (lost.length > 0) {
      const shown = lost.slice(0, 3).join(", ") + (lost.length > 3 ? ` and ${lost.length - 3} more` : "");
      setSlotNotice(
        `${SLOT_NAMES[next]} slots can't show ${shown}. Change or clear ${lost.length === 1 ? "that time" : "those times"} first, or keep ${SLOT_NAMES[slotMinutes]} slots.`,
      );
      return;
    }
    setSlotNotice(null);
    setCells(cellsFromRanges(nextGrid, rangesFromCells(grid, cells)));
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
      {calendar && (
        // PB-08 AC 1 — Figma 593:2's banner.
        <div className="flex w-full flex-wrap items-center gap-[14px] rounded-[12px] border border-[#8fcda8] bg-[#e9f3ec] px-[20px] py-[14px]">
          <Image src="/figma/icon-warning.svg" alt="" width={20} height={20} className="size-[20px] shrink-0" />
          <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
            <p className="text-[14px] font-semibold text-[#6b5313]">
              {calendar.name} connected · {conflictCount} {conflictCount === 1 ? "conflict" : "conflicts"}{" "}
              {props.kind === "weekly" ? "this week" : "on these dates"}
            </p>
            <p className="text-[13px] text-[#6b5313]">
              Busy times from your calendar are blocked out below. You can still mark over them if you need to.
            </p>
          </div>
          <Link
            href="/my-week"
            className="shrink-0 rounded-[8px] border border-[#c9a227] bg-white px-[16px] py-[8px] text-[14px] font-medium text-[#6b5313] hover:bg-[#fdf8ea]"
          >
            Manage
          </Link>
        </div>
      )}

      <div aria-hidden="true" className="flex w-full gap-[8px]">
        <span className="h-[6px] flex-1 rounded-[3px] bg-[#2f7d4f]" />
        <span className="h-[6px] flex-1 rounded-[3px] bg-[#e5e7eb]" />
        <span className="h-[6px] flex-1 rounded-[3px] bg-[#e5e7eb]" />
      </div>

      <div className="flex flex-col gap-[4px]">
        <h1 className="text-[36px] leading-[44px] font-semibold text-[#1a1d29]">{title}</h1>
        <p className="text-[14px] leading-[20px] text-[#5e6471]">
          {props.kind === "weekly"
            ? "Mark when you're usually free. Polls and booking links use these hours, so you only set them once."
            : "Mark when you're free for the upcoming week. Drag across the grid, or add times manually."}
        </p>
        {props.kind === "poll" && props.prefilledFromSaved && !closed && (
          <p className="text-[13px] text-[#2a7047]">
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
              aria-describedby={slotNotice ? "slot-size-notice" : undefined}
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

      <p id="slot-size-notice" aria-live="polite" className="text-[13px] text-[#8a1c1c] empty:hidden">
        {slotNotice}
      </p>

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
            <p className="text-[12px] leading-[16px] text-[#5e6471]">
              {closed ? "It isn't taking any more answers." : "Tip: hold Shift to extend a selection"}
            </p>
          </div>
          <PaintGrid
            grid={grid}
            cells={cells}
            locked={closed}
            // Available: a drag that starts on a marked slot unmarks, as on the
            // event page; otherwise it marks. Not Available always unmarks.
            mode={mode === "paint" ? "auto" : "erase"}
            size="input"
            dayNameFormat={props.kind === "weekly" ? "cccc" : "cccc, LLLL d"}
            busyCells={busyCells}
            onChange={setCells}
            onCommit={setCells}
          />
          <p className="text-[12px] font-medium text-[#2a7047]" aria-live="polite">
            {hoursLabel(cells.size, grid.slotMinutes)} marked
          </p>
          {calendar && (
            <>
              <p className="text-[12px] text-[#5e6471]">
                Green = you are free · Gray = busy in {calendar.name}
              </p>
              {/* PB-08 AC 2: a heads-up, never a block. What's marked is what's saved. */}
              <p className="text-[12px] text-[#6b5313] empty:hidden" aria-live="polite">
                {markedBusy > 0 &&
                  `You've marked ${markedBusy === 1 ? "a busy time" : `${markedBusy} busy times`} as free. That's fine, ${
                    markedBusy === 1 ? "it'll" : "they'll"
                  } be saved.`}
              </p>
            </>
          )}
        </section>

        <div className="flex w-full shrink-0 flex-col gap-[16px] lg:w-[300px]">
          <ManualEntry grid={grid} cells={cells} disabled={closed} onChange={setCells} />

          <div className={`${CARD} flex items-center gap-[12px] px-[20px] py-[16px]`}>
            <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
              <p id="repeat-weekly-label" className="text-[14px] leading-[20px] font-medium text-[#1a1d29]">
                Repeat Weekly
              </p>
              <p className="text-[12px] leading-[16px] text-[#5e6471]">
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
