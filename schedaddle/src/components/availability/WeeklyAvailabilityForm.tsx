"use client";

import Link from "next/link";
import { startTransition, useActionState, useMemo, useRef, useState } from "react";
import type { SaveResult } from "@/app/(app)/availability/edit/actions";
import {
  MAX_WINDOWS,
  WEEKDAYS,
  formatHours,
  parseClock,
  toClock,
  totalMinutes,
  validateWindows,
  windowFromInputs,
  type Weekday,
  type WeeklyWindow,
} from "@/lib/availability/weekly";

type Action = (previous: SaveResult, formData: FormData) => Promise<SaveResult>;

type Row = { key: number; weekday: Weekday; start: string; end: string };

const inputClass =
  "w-full rounded-[8px] border border-line bg-white px-[10px] py-[8px] text-[14px] text-ink";

/**
 * PB-02: enter the weekly hours you're free, saved once and reused by polls,
 * the shift schedule and booking links.
 *
 * INTERIM input. PB-10 (drag-select grid) and PB-11 (manual entry) replace
 * this component; anything that produces WeeklyWindow[] can post to the same
 * saveAvailability action without changing how it is stored.
 */
export default function WeeklyAvailabilityForm({
  initial,
  timeZone,
  action,
}: {
  initial: WeeklyWindow[];
  /** The team's zone, which the times are in. */
  timeZone: string;
  action: Action;
}) {
  const nextKey = useRef(initial.length);
  const [rows, setRows] = useState<Row[]>(() =>
    initial.map((window, index) => ({
      key: index,
      weekday: window.weekday,
      start: toClock(window.startMinute),
      end: toClock(window.endMinute),
    })),
  );
  const [result, submit, saving] = useActionState(action, null);

  const windows = useMemo(
    () => rows.map((row) => windowFromInputs(row.weekday, row.start, row.end)),
    [rows],
  );
  const complete = windows.filter((window): window is WeeklyWindow => window !== null);
  const problem =
    complete.length < windows.length ? "Enter a start and end time for every block." : validateWindows(complete);

  function addRow(weekday: Weekday) {
    // Start the new block where the day's last one ends, so it doesn't overlap.
    const sameDay = rows.filter((row) => row.weekday === weekday);
    const lastEnd = sameDay.length > 0 ? parseClock(sameDay[sameDay.length - 1].end) : null;
    const start = lastEnd !== null && lastEnd > 0 && lastEnd < 23 * 60 ? lastEnd : 9 * 60;
    const end = sameDay.length > 0 ? start + 60 : 17 * 60;
    const key = nextKey.current++;
    setRows((current) => [...current, { key, weekday, start: toClock(start), end: toClock(end) }]);
  }

  function updateRow(key: number, change: Partial<Row>) {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...change } : row)));
  }

  function removeRow(key: number) {
    setRows((current) => current.filter((row) => row.key !== key));
  }

  return (
    <form
      // Submitted by hand rather than through `action`, as in PB-05's
      // AddShiftForm, so React doesn't reset the inputs out from under state.
      onSubmit={(event) => {
        event.preventDefault();
        if (problem) return;
        const formData = new FormData();
        formData.set("windows", JSON.stringify(complete));
        startTransition(() => submit(formData));
      }}
      className="flex flex-col gap-[24px]"
    >
      <section aria-labelledby="weekly-hours-heading" className="rounded-[16px] bg-surface-card p-[24px]">
        <div className="flex flex-wrap items-baseline justify-between gap-[8px]">
          <h2 id="weekly-hours-heading" className="text-[20px] leading-[28px] font-semibold text-ink">
            Your weekly hours
          </h2>
          <p className="text-[13px] text-ink-muted">Times are in {timeZone.replace(/_/g, " ")}</p>
        </div>
        <p className="mt-[4px] text-[14px] text-ink-muted">
          Repeats every week. Add a block for each stretch of time you&apos;re free.
        </p>

        <ul className="mt-[16px] flex flex-col divide-y divide-line">
          {WEEKDAYS.map((day) => {
            const dayRows = rows.filter((row) => row.weekday === day.value);
            return (
              <li key={day.value} className="flex flex-col gap-[10px] py-[14px] sm:flex-row sm:items-start">
                <h3 className="w-[120px] shrink-0 pt-[8px] text-[15px] font-medium text-ink">{day.long}</h3>

                <div className="flex flex-1 flex-col gap-[8px]">
                  {dayRows.length === 0 && <p className="pt-[8px] text-[14px] text-ink-muted">Not available</p>}

                  {dayRows.map((row, index) => {
                    const label = `${day.long} block ${index + 1}`;
                    return (
                      <div key={row.key} className="flex flex-wrap items-center gap-[8px]">
                        <input
                          type="time"
                          aria-label={`${label} start`}
                          value={row.start}
                          onChange={(event) => updateRow(row.key, { start: event.target.value })}
                          className={`${inputClass} w-[130px]`}
                        />
                        <span aria-hidden="true" className="text-ink-muted">
                          –
                        </span>
                        <input
                          type="time"
                          aria-label={`${label} end`}
                          value={row.end}
                          onChange={(event) => updateRow(row.key, { end: event.target.value })}
                          className={`${inputClass} w-[130px]`}
                        />
                        <button
                          type="button"
                          onClick={() => removeRow(row.key)}
                          aria-label={`Remove ${label}`}
                          className="rounded-[8px] px-[10px] py-[7px] text-[13px] text-ink-muted hover:bg-white hover:text-ink"
                        >
                          Remove
                        </button>
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => addRow(day.value)}
                  disabled={rows.length >= MAX_WINDOWS}
                  aria-label={`Add time on ${day.long}`}
                  className="self-start rounded-[8px] border border-ink px-[10px] py-[5px] text-[13px] text-ink disabled:opacity-50"
                >
                  + Add Time
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-[16px]">
        <div aria-live="polite" className="min-h-[20px] text-[14px]">
          {problem ? (
            <p className="text-[#8a1c1c]">{problem}</p>
          ) : result && !result.ok ? (
            <p role="alert" className="text-[#8a1c1c]">
              {result.message}
            </p>
          ) : (
            <p className="text-brand-strong">
              {formatHours(totalMinutes(complete))} hours a week
              {complete.length === 0 ? ". Saving now clears your availability." : ""}
            </p>
          )}
        </div>

        <div className="flex gap-[12px]">
          <Link
            href="/availability"
            className="rounded-[10px] border border-line bg-white px-[20px] py-[11px] text-[15px] font-medium text-ink"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={saving || Boolean(problem)}
            className="rounded-[10px] bg-brand px-[22px] py-[11px] text-[15px] font-semibold text-white hover:bg-brand-strong disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save Availability"}
          </button>
        </div>
      </div>
    </form>
  );
}
