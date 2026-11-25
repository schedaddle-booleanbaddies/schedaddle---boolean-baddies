"use client";

import Link from "next/link";
import { startTransition, useActionState, useMemo, useState } from "react";
import { DateTime } from "luxon";
import type { SwapActionResult } from "@/app/(app)/shift-swap/[memberToken]/actions";
import type { TeamAvailability } from "@/lib/scheduling/availability-source";
import { describeShift, formatShiftTime, type Member, type Shift } from "@/lib/scheduling/schedule-week";
import { checkSwap, whyNotSwappable } from "@/lib/scheduling/shift-swaps";
import { checkSentence } from "@/lib/scheduling/swap-text";

type Action = (previous: SwapActionResult, formData: FormData) => Promise<SwapActionResult>;

const TONE_CLASS = { ok: "text-[#24603c]", warn: "text-[#6b4500]", bad: "text-[#8a1c1c]" } as const;

/**
 * PB-06 AC 1, following the Figma "Shift Swap" screen: pick your shift, pick a
 * teammate's, give a reason, send it for approval. Both people's availability
 * is checked as you pick, so a swap that would leave someone unavailable is
 * flagged before anyone has to approve it.
 */
export default function SwapPicker({
  meId,
  members,
  days,
  zone,
  weekShifts,
  allShifts,
  availability,
  shiftsInOpenSwaps,
  managerName,
  now,
  action,
}: {
  meId: string;
  /** The member first, then their teammates. */
  members: Member[];
  /** ISO dates, the seven days of the week in order, from the team's week start (PB-24). */
  days: string[];
  zone: string;
  weekShifts: Shift[];
  allShifts: Shift[];
  availability: TeamAvailability;
  shiftsInOpenSwaps: string[];
  managerName: string;
  /** The server's clock, so server and browser agree on what's in the past. */
  now: Date;
  action: Action;
}) {
  const [myShiftId, setMyShiftId] = useState<string | null>(null);
  const [theirShiftId, setTheirShiftId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [sent, setSent] = useState<{ teammate: string } | null>(null);

  const open = useMemo(() => new Set(shiftsInOpenSwaps), [shiftsInOpenSwaps]);
  const byId = useMemo(() => new Map(weekShifts.map((shift) => [shift.id, shift])), [weekShifts]);
  const nameOf = (id: string | null) => members.find((member) => member.id === id)?.displayName ?? "Someone";

  const mine = myShiftId ? byId.get(myShiftId) : undefined;
  const theirs = theirShiftId ? byId.get(theirShiftId) : undefined;
  const pairProblem = mine && theirs ? whyNotSwappable(mine, theirs, open, now) : null;
  const checks = mine && theirs && !pairProblem ? checkSwap(mine, theirs, allShifts, availability) : null;
  const teammateName = nameOf(theirs?.memberId ?? null);

  const [result, submit, sending] = useActionState(async (previous: SwapActionResult, formData: FormData) => {
    const outcome = await action(previous, formData);
    if (outcome?.ok) {
      setSent({ teammate: teammateName });
      setMyShiftId(null);
      setTheirShiftId(null);
      setReason("");
    }
    return outcome;
  }, null);

  /** Why a single shift can't be picked at all, or null if it can. */
  function blockedReason(shift: Shift): string | null {
    if (shift.start <= now) return "This shift has already started.";
    if (open.has(shift.id)) return "This shift is already in a swap request.";
    return null;
  }

  function pick(shift: Shift) {
    if (blockedReason(shift)) return;
    if (shift.memberId === meId) setMyShiftId(shift.id === myShiftId ? null : shift.id);
    else setTheirShiftId(shift.id === theirShiftId ? null : shift.id);
  }

  const canSend = Boolean(mine && theirs && !pairProblem && reason.trim()) && !sending;

  return (
    <div className="grid gap-[24px] lg:grid-cols-[minmax(0,1fr)_320px]">
      <section aria-label="Team shifts this week" className="overflow-x-auto rounded-[16px] border border-[#dce5df] bg-[#f4f8f5] p-[16px]">
        <table className="w-full border-separate border-spacing-[6px] text-left">
          <thead>
            <tr>
              <th scope="col">
                <span className="sr-only">Team member</span>
              </th>
              {days.map((iso) => {
                const day = DateTime.fromISO(iso, { zone });
                return (
                  <th key={iso} scope="col" className="text-center font-normal">
                    <span className="block text-[12px] text-[#676e7c]">{day.toFormat("ccc")}</span>
                    <span className="block text-[20px] font-semibold text-[#1a1d29]">{day.toFormat("d")}</span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {members.map((member) => {
              const isMe = member.id === meId;
              return (
                <tr key={member.id}>
                  <th scope="row" className="min-w-[110px] pr-[6px] align-middle font-normal">
                    <span className="block text-[13px] font-semibold text-[#1a1d29]">
                      {isMe ? "You" : member.displayName}
                    </span>
                    <span className="block text-[12px] text-[#676e7c]">{member.title}</span>
                  </th>
                  {days.map((iso) => {
                    const dayShifts = weekShifts.filter(
                      (shift) =>
                        shift.memberId === member.id &&
                        DateTime.fromJSDate(shift.start, { zone }).toISODate() === iso,
                    );
                    return (
                      <td key={iso} className="h-[52px] min-w-[64px] rounded-[8px] border border-[#dce5df] bg-white p-[3px] align-top">
                        <div className="flex flex-col gap-[3px]">
                          {dayShifts.map((shift) => {
                            const time = formatShiftTime(shift, zone);
                            const selected = shift.id === myShiftId || shift.id === theirShiftId;
                            const blocked = blockedReason(shift);
                            const pending = open.has(shift.id);
                            const owner = isMe ? "Your shift" : `${member.displayName}'s shift`;
                            const start = DateTime.fromJSDate(shift.start, { zone });
                            const endsNextDay = !DateTime.fromJSDate(shift.end, { zone }).hasSame(start, "day");
                            // The label repeats the chip's visible text, so voice control
                            // ("click 11:00–13:00") finds the button (WCAG 2.5.3).
                            const visible = pending ? `${time.short} Swap pending` : time.short;
                            const label = [
                              owner,
                              start.toFormat("cccc, MMMM d"),
                              endsNextDay ? `${visible}, ends the next day` : visible,
                              shift.position,
                            ].join(", ");
                            return (
                              <button
                                key={shift.id}
                                type="button"
                                onClick={() => pick(shift)}
                                disabled={Boolean(blocked)}
                                aria-pressed={selected}
                                title={blocked ?? undefined}
                                aria-label={blocked ? `${label}. ${blocked}` : label}
                                className={`flex flex-col items-center rounded-[6px] px-[4px] py-[5px] text-[12px] leading-[14px] text-[#1a1d29] ${
                                  selected
                                    ? "border-2 border-[#1a1d29] bg-[#6fc485] font-semibold"
                                    : blocked
                                      ? "cursor-not-allowed border border-dashed border-[#9fb8a8] bg-[#eef3ef] text-[#676e7c]"
                                      : "border border-transparent bg-[#a6dab4] hover:border-[#2f7d4f]"
                                }`}
                              >
                                <span>{time.short}</span>
                                {pending && (
                                  // The space keeps the text "09:00–13:00 Swap pending", matching the label.
                                  <>
                                    {" "}
                                    <span className="text-[10px]">Swap pending</span>
                                  </>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {sent ? (
        <section aria-live="polite" className="flex flex-col items-center gap-[12px] rounded-[16px] border border-[#dce5df] bg-white p-[24px] text-center">
          <span aria-hidden="true" className="flex size-[56px] items-center justify-center rounded-[999px] bg-[#e7f1eb] text-[24px] text-[#2f7d4f]">
            ✓
          </span>
          <h2 className="text-[20px] font-semibold text-[#1a1d29]">Swap request sent</h2>
          <p className="text-[14px] text-[#676e7c]">
            {sent.teammate} and {managerName} both need to confirm. Nothing changes on the schedule until then.
          </p>
          <p className="rounded-[8px] bg-[#f4f8f5] px-[14px] py-[8px] text-[13px] text-[#1a1d29]">
            Pending: {sent.teammate}, then {managerName}
          </p>
          <div className="flex flex-wrap justify-center gap-[8px]">
            <Link href="/dashboard" className="rounded-[8px] border border-[#dce5df] px-[14px] py-[8px] text-[14px] text-[#1a1d29]">
              Back to Dashboard
            </Link>
            <button
              type="button"
              onClick={() => setSent(null)}
              className="rounded-[8px] bg-[#2f7d4f] px-[14px] py-[8px] text-[14px] font-semibold text-white"
            >
              Request another swap
            </button>
          </div>
        </section>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const formData = new FormData(event.currentTarget);
            startTransition(() => submit(formData));
          }}
          className="flex flex-col gap-[12px]"
        >
          <input type="hidden" name="myShiftId" value={myShiftId ?? ""} />
          <input type="hidden" name="theirShiftId" value={theirShiftId ?? ""} />

          <Step number={1} title="Pick the shifts" done={Boolean(mine && theirs)}>
            <p>Yours: {mine ? describeShift(mine, zone) : "pick one of your shifts"}</p>
            <p>
              Theirs: {theirs ? `${nameOf(theirs.memberId)}, ${describeShift(theirs, zone)}` : "pick a teammate's shift"}
            </p>
            {pairProblem && <p className="text-[#8a1c1c]">{pairProblem}</p>}
          </Step>

          <Step number={2} title="Reason" done={Boolean(reason.trim())}>
            <label htmlFor="swap-reason" className="sr-only">
              Reason, shown to your teammate and manager
            </label>
            <textarea
              id="swap-reason"
              name="reason"
              required
              maxLength={500}
              rows={3}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Doctor appointment Wed afternoon, can cover Thu instead."
              className="mt-[4px] w-full rounded-[8px] border border-[#dce5df] bg-white px-[10px] py-[8px] text-[14px] text-[#1a1d29]"
            />
          </Step>

          <Step number={3} title="Send for approval" done={false}>
            <p>
              {theirs ? `${teammateName} and ${managerName} both need to confirm.` : `Your teammate and ${managerName} both need to confirm.`}
            </p>
            {checks && (
              <ul className="mt-[4px] flex flex-col gap-[2px]">
                {[
                  checkSentence("You", checks.requester, zone, true),
                  checkSentence(teammateName, checks.teammate, zone),
                ].map((line) => (
                  <li key={line.text} className={TONE_CLASS[line.tone]}>
                    {line.text}
                  </li>
                ))}
              </ul>
            )}
          </Step>

          <button
            type="submit"
            disabled={!canSend}
            className="rounded-[8px] bg-[#2f7d4f] px-[16px] py-[12px] text-[15px] font-semibold text-white disabled:cursor-not-allowed disabled:bg-[#9fb8a8]"
          >
            {sending ? "Sending…" : "Send Swap Request"}
          </button>
          {result && !result.ok && (
            <p role="alert" className="text-[13px] text-[#8a1c1c]">
              {result.message}
            </p>
          )}
        </form>
      )}
    </div>
  );
}

function Step({ number, title, done, children }: { number: number; title: string; done: boolean; children: React.ReactNode }) {
  return (
    <div className="flex gap-[12px] rounded-[12px] border border-[#dce5df] bg-[#f4f8f5] p-[14px]">
      <span
        aria-hidden="true"
        className={`flex h-[22px] min-w-[22px] items-center justify-center rounded-[6px] text-[12px] font-semibold ${
          done ? "bg-[#2f7d4f] text-white" : "border border-[#9fb8a8] text-[#1a1d29]"
        }`}
      >
        {done ? "✓" : number}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-[2px] text-[13px] text-[#676e7c]">
        <h2 className="text-[15px] font-semibold text-[#1a1d29]">{title}</h2>
        {children}
      </div>
    </div>
  );
}
