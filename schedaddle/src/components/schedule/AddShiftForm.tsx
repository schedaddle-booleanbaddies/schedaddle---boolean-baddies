"use client";

import { startTransition, useActionState, useMemo, useState } from "react";
import { addMinutesToClock } from "@/lib/teams/team-defaults";
import type { ActionResult } from "@/app/(app)/teams/[teamId]/schedule/[managerToken]/actions";
import type { TeamAvailability } from "@/lib/scheduling/availability-source";
import {
  STATUS_LABEL,
  checkMember,
  describeGaps,
  shiftRangeFromForm,
  type Member,
  type Shift,
} from "@/lib/scheduling/schedule-week";
import { validateShiftTimes, type ShiftCheck } from "@/lib/scheduling/shift-conflicts";

type Action = (previous: ActionResult, formData: FormData) => Promise<ActionResult>;

const inputClass =
  "w-full rounded-[8px] border border-[#dce5df] bg-white px-[10px] py-[8px] text-[14px] text-[#1a1d29]";
const labelClass = "text-[12px] font-medium text-[#5e6471]";

/**
 * Add a shift and, optionally, who works it (PB-05 AC 1). The person list
 * re-checks everyone as the times change, so the manager sees who is free
 * before picking (AC 2) and gets told why someone isn't (AC 3).
 */
export default function AddShiftForm({
  days,
  zone,
  defaultShiftMinutes = 180,
  members,
  allShifts,
  availability,
  positions,
  action,
}: {
  days: { value: string; label: string }[];
  zone: string;
  /** The team's default shift length (PB-24), used to fill in the end time. */
  defaultShiftMinutes?: number;
  members: Member[];
  allShifts: Shift[];
  availability: TeamAvailability;
  /** Positions already used, offered as suggestions. */
  positions: string[];
  action: Action;
}) {
  const [day, setDay] = useState(days[0]?.value ?? "");
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState(() => addMinutesToClock("09:00", defaultShiftMinutes));
  // Until someone types an end time, it follows the start by the team's
  // default shift length (PB-24).
  const [endTouched, setEndTouched] = useState(false);
  const [position, setPosition] = useState("");
  const [memberId, setMemberId] = useState("");

  // After a save, clear who and what but keep the day and times, so adding
  // the next shift that day is quick.
  const [result, submit, saving] = useActionState(async (previous: ActionResult, formData: FormData) => {
    const outcome = await action(previous, formData);
    if (outcome?.ok) {
      setPosition("");
      setMemberId("");
    }
    return outcome;
  }, null);

  const range = useMemo(() => shiftRangeFromForm(day, start, end, zone), [day, start, end, zone]);
  const timeError = range ? validateShiftTimes(range.start, range.end) : "Enter a start and end time.";

  const checks = useMemo(() => {
    const byMember: Record<string, ShiftCheck> = {};
    if (!range || timeError) return byMember;
    for (const member of members) {
      byMember[member.id] = checkMember(range, member.id, allShifts, availability);
    }
    return byMember;
  }, [range, timeError, members, allShifts, availability]);

  const chosen = memberId ? members.find((member) => member.id === memberId) : undefined;
  const chosenCheck = chosen ? checks[chosen.id] : undefined;

  let hint: { text: string; tone: "ok" | "warn" | "bad" } | null = null;
  if (chosen && chosenCheck) {
    if (chosenCheck.status === "available") {
      hint = { text: `${chosen.displayName} is available for the whole shift.`, tone: "ok" };
    } else if (chosenCheck.status === "no-availability") {
      hint = { text: `${chosen.displayName} hasn't submitted availability for this week.`, tone: "warn" };
    } else {
      const reasons = [];
      if (chosenCheck.unavailable.length > 0) {
        reasons.push(`isn't available ${describeGaps(chosenCheck.unavailable, zone)}`);
      }
      if (chosenCheck.overlapping.length > 0) reasons.push("is already on a shift at that time");
      hint = {
        text: `Conflict: ${chosen.displayName} ${reasons.join(" and ")}. You can still add it, but the week can't be published until it's fixed.`,
        tone: "bad",
      };
    }
  }

  return (
    <section className="rounded-[16px] bg-[#f4f8f5] p-[24px]" aria-labelledby="add-shift-heading">
      <h2 id="add-shift-heading" className="text-[20px] leading-[28px] font-semibold text-[#1a1d29]">
        Add a shift
      </h2>

      <form
        // Submitted by hand rather than through `action`, because React resets a
        // form after an action, which left the lists out of step with this
        // component's state.
        onSubmit={(event) => {
          event.preventDefault();
          const formData = new FormData(event.currentTarget);
          startTransition(() => submit(formData));
        }}
        className="mt-[16px] grid gap-[12px] sm:grid-cols-2 lg:grid-cols-[1fr_0.8fr_0.8fr_1.2fr_1.6fr_auto] lg:items-end">
        <label className="flex flex-col gap-[4px]">
          <span className={labelClass}>Day</span>
          <select name="day" value={day} onChange={(e) => setDay(e.target.value)} className={inputClass}>
            {days.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-[4px]">
          <span className={labelClass}>Starts</span>
          <input
            type="time"
            name="start"
            required
            value={start}
            onChange={(e) => {
              setStart(e.target.value);
              if (!endTouched) setEnd(addMinutesToClock(e.target.value, defaultShiftMinutes));
            }}
            className={inputClass}
          />
        </label>

        <label className="flex flex-col gap-[4px]">
          <span className={labelClass}>Ends{range?.overnight ? " (next day)" : ""}</span>
          <input
            type="time"
            name="end"
            required
            value={end}
            onChange={(e) => {
              setEnd(e.target.value);
              setEndTouched(true);
            }}
            className={inputClass}
          />
        </label>

        <label className="flex flex-col gap-[4px]">
          <span className={labelClass}>Position</span>
          <input
            name="position"
            required
            maxLength={60}
            value={position}
            onChange={(e) => setPosition(e.target.value)}
            placeholder="Front Desk"
            list="shift-positions"
            className={inputClass}
          />
          <datalist id="shift-positions">
            {positions.map((position) => (
              <option key={position} value={position} />
            ))}
          </datalist>
        </label>

        <label className="flex flex-col gap-[4px]">
          <span className={labelClass}>Assign to</span>
          <select
            name="memberId"
            value={memberId}
            onChange={(e) => setMemberId(e.target.value)}
            className={inputClass}
            aria-describedby="assign-hint"
          >
            <option value="">Nobody yet (open shift)</option>
            {members.map((member) => {
              const check = checks[member.id];
              return (
                <option key={member.id} value={member.id}>
                  {member.displayName}
                  {member.title ? `, ${member.title}` : ""}
                  {check ? ` · ${STATUS_LABEL[check.status]}` : ""}
                </option>
              );
            })}
          </select>
        </label>

        <button
          type="submit"
          disabled={saving || Boolean(timeError)}
          className="rounded-[8px] bg-[#2f7d4f] px-[18px] py-[9px] text-[14px] font-semibold text-white disabled:opacity-50"
        >
          {saving ? "Adding…" : "Add shift"}
        </button>
      </form>

      <div id="assign-hint" aria-live="polite" className="mt-[12px] min-h-[20px] text-[13px] leading-[20px]">
        {timeError && start && end ? (
          <p className="text-[#8a1c1c]">{timeError}</p>
        ) : hint ? (
          <p className={hint.tone === "ok" ? "text-[#24603c]" : hint.tone === "warn" ? "text-[#6b4500]" : "text-[#8a1c1c]"}>
            {hint.text}
          </p>
        ) : null}
        {result && (
          <p role={result.ok ? "status" : "alert"} className={result.ok ? "text-[#24603c]" : "text-[#8a1c1c]"}>
            {result.message}
          </p>
        )}
      </div>
    </section>
  );
}
