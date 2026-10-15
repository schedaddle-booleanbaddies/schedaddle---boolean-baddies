"use client";

import { DateTime } from "luxon";
import { startTransition, useActionState, useMemo, useRef, useState } from "react";
import type { SubmitResult } from "@/app/poll/[inviteToken]/actions";
import { toClock, type WeeklyWindow } from "@/lib/availability/weekly";
import {
  MAX_POLL_RANGES,
  pollDays,
  prefillFromSaved,
  rangeFromInputs,
  validatePollRanges,
  type PollBounds,
} from "@/lib/polls/polls";
import type { TimeRange } from "@/lib/scheduling/shift-conflicts";

type Action = (previous: SubmitResult, formData: FormData) => Promise<SubmitResult>;

type Row = { key: number; date: string; start: string; end: string };

const inputClass = "rounded-[8px] border border-line bg-white px-[10px] py-[8px] text-[14px] text-ink";

/** A range as a row of inputs, in the team's zone. */
function toRow(range: TimeRange, zone: string, key: number): Row {
  const start = DateTime.fromJSDate(range.start, { zone });
  const end = DateTime.fromJSDate(range.end, { zone });
  return {
    key,
    date: start.toISODate() ?? "",
    start: start.toFormat("HH:mm"),
    // Midnight at the end of the day shows as 00:00, which rangeFromInputs reads back the same way.
    end: end.toFormat("HH:mm"),
  };
}

/**
 * PB-04 AC 1: answer a poll. "Use my saved availability" fills the answer in
 * from the hours saved under PB-02, which is the point of saving them once.
 *
 * Like PB-02's form, this is a plain list of blocks; the PB-10 grid can
 * replace it, posting the same ranges.
 */
export default function PollResponseForm({
  bounds,
  initial,
  saved,
  hasResponded,
  action,
}: {
  bounds: PollBounds;
  /** What they answered before, as ISO strings. */
  initial: { start: string; end: string }[];
  saved: WeeklyWindow[];
  hasResponded: boolean;
  action: Action;
}) {
  const zone = bounds.timeZone;
  const days = useMemo(() => pollDays(bounds), [bounds]);
  const nextKey = useRef(initial.length);
  const [rows, setRows] = useState<Row[]>(() =>
    initial.map((range, index) => toRow({ start: new Date(range.start), end: new Date(range.end) }, zone, index)),
  );
  const [filledFromSaved, setFilledFromSaved] = useState(false);
  const [result, submit, sending] = useActionState(action, null);

  const ranges = rows.map((row) => rangeFromInputs(row.date, row.start, row.end, zone));
  const complete = ranges.filter((range): range is TimeRange => range !== null);
  const problem =
    complete.length < ranges.length ? "Enter a start and end time for every block." : validatePollRanges(complete, bounds);

  function fillFromSaved() {
    const prefill = prefillFromSaved(saved, bounds);
    setRows(prefill.map((range) => toRow(range, zone, nextKey.current++)));
    setFilledFromSaved(true);
  }

  function addRow() {
    const key = nextKey.current++;
    const start = Math.min(bounds.earliestMinute, 23 * 60);
    setRows((current) => [
      ...current,
      { key, date: days[0]?.toISODate() ?? "", start: toClock(start), end: toClock(Math.min(start + 60, bounds.latestMinute)) },
    ]);
  }

  function updateRow(key: number, change: Partial<Row>) {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...change } : row)));
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (problem) return;
        const formData = new FormData();
        formData.set(
          "ranges",
          JSON.stringify(complete.map((range) => ({ start: range.start.toISOString(), end: range.end.toISOString() }))),
        );
        startTransition(() => submit(formData));
      }}
      className="flex flex-col gap-[16px]"
    >
      <div className="flex flex-wrap items-start justify-between gap-[12px]">
        <div>
          <h2 className="text-[20px] leading-[28px] font-semibold text-ink">Your availability</h2>
          <p className="text-[14px] text-ink-muted">Add a block for each time you&apos;re free.</p>
        </div>
        {saved.length > 0 && (
          <button
            type="button"
            onClick={fillFromSaved}
            className="rounded-[10px] border border-brand bg-white px-[14px] py-[9px] text-[14px] font-medium text-brand-strong"
          >
            Use my saved availability
          </button>
        )}
      </div>

      {filledFromSaved && (
        <p role="status" className="rounded-[10px] bg-brand-subtle px-[14px] py-[8px] text-[13px] text-brand-strong">
          Filled in from your saved hours. Check them, then send.
        </p>
      )}

      {rows.length === 0 ? (
        <p className="rounded-[10px] border border-dashed border-line px-[14px] py-[12px] text-[14px] text-ink-muted">
          No times added. Sending now tells the organizer none of these times work.
        </p>
      ) : (
        <ul className="flex flex-col gap-[8px]">
          {rows.map((row, index) => {
            const label = `Block ${index + 1}`;
            return (
              <li key={row.key} className="flex flex-wrap items-center gap-[8px]">
                <select
                  aria-label={`${label} day`}
                  value={row.date}
                  onChange={(event) => updateRow(row.key, { date: event.target.value })}
                  className={inputClass}
                >
                  {days.map((day) => (
                    <option key={day.toISODate()} value={day.toISODate() ?? ""}>
                      {day.toFormat("cccc d MMMM")}
                    </option>
                  ))}
                </select>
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
                  onClick={() => setRows((current) => current.filter((other) => other.key !== row.key))}
                  aria-label={`Remove ${label}`}
                  className="rounded-[8px] px-[10px] py-[7px] text-[13px] text-ink-muted hover:bg-surface-card hover:text-ink"
                >
                  Remove
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div>
        <button
          type="button"
          onClick={addRow}
          disabled={rows.length >= MAX_POLL_RANGES}
          className="rounded-[8px] border border-ink px-[10px] py-[5px] text-[13px] text-ink disabled:opacity-50"
        >
          + Add Time
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-[12px] border-t border-line pt-[16px]">
        <div aria-live="polite" className="min-h-[20px] text-[14px]">
          {problem ? (
            <p className="text-[#8a1c1c]">{problem}</p>
          ) : result ? (
            <p role={result.ok ? "status" : "alert"} className={result.ok ? "text-brand-strong" : "text-[#8a1c1c]"}>
              {result.message}
            </p>
          ) : null}
        </div>
        <button
          type="submit"
          disabled={sending || Boolean(problem)}
          className="rounded-[10px] bg-brand px-[22px] py-[11px] text-[15px] font-semibold text-white hover:bg-brand-strong disabled:opacity-50"
        >
          {sending ? "Sending…" : hasResponded ? "Update My Answer" : "Send Availability"}
        </button>
      </div>
    </form>
  );
}
