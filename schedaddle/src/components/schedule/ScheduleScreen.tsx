import Link from "next/link";
import { notFound } from "next/navigation";
import { DateTime } from "luxon";
import AppFooter from "@/components/app/AppFooter";
import AppHeader from "@/components/app/AppHeader";
import AddShiftForm from "@/components/schedule/AddShiftForm";
import PublishButton from "@/components/schedule/PublishButton";
import ShiftCard, { type MemberOption } from "@/components/schedule/ShiftCard";
import DecisionButtons from "@/components/swap/DecisionButtons";
import SwapSummary, { type CheckLine } from "@/components/swap/SwapSummary";
import { loadTeamWeek } from "@/lib/scheduling/schedule-data";
import {
  checkAssigned,
  checkMember,
  describeGaps,
  describeShift,
  formatShiftTime,
  summarizeWeek,
  weekDays,
  weekStartFor,
  type Shift,
} from "@/lib/scheduling/schedule-week";
import { checkSwap, isOpenSwap } from "@/lib/scheduling/shift-swaps";
import { loadMemberLinks, loadTeamSwaps, swapInWeek, type Swap } from "@/lib/scheduling/swap-data";
import { checkSentence, statusText } from "@/lib/scheduling/swap-text";
import { canManageSchedule } from "@/lib/teams/roles";
import type { ActionResult } from "@/app/(app)/teams/[teamId]/schedule/[managerToken]/actions";

type FormAction = (previous: ActionResult, formData: FormData) => Promise<ActionResult>;

/** The schedule's actions, already bound to who the manager is; the screen adds the week. */
export type ScheduleActions = {
  createShift: (week: string, previous: ActionResult, formData: FormData) => Promise<ActionResult>;
  assignShift: FormAction;
  deleteShift: FormAction;
  publishWeek: (week: string) => Promise<ActionResult>;
  decideSwap: FormAction;
};

function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}

/**
 * PB-05: a manager assigns shifts against submitted availability.
 * PB-06: the same manager approves or declines shift swaps here.
 *
 * Shared by /teams/<id>/schedule (a signed-in admin or manager, whose
 * manager token stays on the server) and /teams/<id>/schedule/<token> (the
 * shared demo links). The page passes the token for loading, the address
 * the week links point at, and actions already bound to who the manager is.
 */
export default async function ScheduleScreen({
  teamId,
  managerToken,
  week,
  basePath,
  actions,
}: {
  teamId: string;
  managerToken: string;
  week: string | undefined;
  basePath: string;
  actions: ScheduleActions;
}) {
  const data = await loadTeamWeek(teamId, managerToken, week);
  if (!data) notFound();

  const { team, members, weekStart, weekShifts, allShifts, availability, defaults } = data;
  const zone = team.timeZone;
  const weekKey = weekStart.toISODate() ?? "";
  const days = weekDays(weekStart);
  const today = DateTime.now().setZone(zone).toISODate();
  const summary = summarizeWeek(weekShifts, allShifts, availability);
  const shiftsById = new Map(allShifts.map((shift) => [shift.id, shift]));

  const [swaps, memberLinks] = await Promise.all([
    loadTeamSwaps(teamId, managerToken),
    loadMemberLinks(teamId, managerToken),
  ]);
  const openSwaps = swaps.filter((swap) => isOpenSwap(swap.status));
  const decidedSwaps = swaps.filter((swap) => !isOpenSwap(swap.status));
  const shiftsInOpenSwaps = new Set(
    openSwaps.flatMap((swap) => [swap.requesterShift?.id, swap.teammateShift?.id]).filter(Boolean),
  );
  // Whoever approves swaps: a manager, else an admin (PB-18).
  const managerName =
    (members.find((member) => member.role === "manager") ?? members.find((member) => canManageSchedule(member.role)))
      ?.displayName ?? "the manager";
  const nameOf = (id: string) => members.find((member) => member.id === id)?.displayName ?? "A former member";

  const createAction = actions.createShift.bind(null, weekKey);
  const assignAction = actions.assignShift;
  const deleteAction = actions.deleteShift;
  const publishAction = actions.publishWeek.bind(null, weekKey);
  const decideAction = actions.decideSwap;

  /** Both people's availability after the swap, when it falls in this week. */
  function swapChecks(swap: Swap): CheckLine[] {
    if (!swap.requesterShift || !swap.teammateShift || !swapInWeek(swap, weekStart)) return [];
    const result = checkSwap(swap.requesterShift, swap.teammateShift, allShifts, availability);
    if (!result) return [];
    return [
      checkSentence(nameOf(swap.requesterId), result.requester, zone),
      checkSentence(nameOf(swap.teammateId), result.teammate, zone),
    ];
  }

  function swapRows(swap: Swap) {
    const describe = (shift: Shift | null) => (shift ? describeShift(shift, zone) : "A shift that's been removed");
    return [
      { label: `${nameOf(swap.requesterId)} gives up`, value: describe(swap.requesterShift) },
      { label: `${nameOf(swap.teammateId)} gives up`, value: describe(swap.teammateShift) },
      { label: "Reason", value: swap.reason },
    ];
  }

  /** Why a shift's assignment isn't clear, in words, or null if it is. */
  function detailFor(shift: Shift): string | null {
    const check = checkAssigned(shift, allShifts, availability);
    if (!check) return null;
    if (check.status === "no-availability") return "Hasn't submitted availability";
    const reasons: string[] = [];
    if (check.unavailable.length > 0) reasons.push(`Not available ${describeGaps(check.unavailable, zone)}`);
    for (const id of check.overlapping) {
      const other = shiftsById.get(id);
      if (other) reasons.push(`Also on ${other.position} ${formatShiftTime(other, zone).short}`);
    }
    return reasons.length > 0 ? reasons.join(". ") : null;
  }

  function optionsFor(shift: Shift): MemberOption[] {
    return members.map((member) => ({
      id: member.id,
      name: member.displayName,
      status: checkMember(shift, member.id, allShifts, availability).status,
    }));
  }

  const weekEnd = weekStart.plus({ days: 6 });
  const weekLabel =
    weekStart.month === weekEnd.month
      ? `${weekStart.toFormat("cccc d")} – ${weekEnd.toFormat("cccc d MMMM")}`
      : `${weekStart.toFormat("cccc d MMMM")} – ${weekEnd.toFormat("cccc d MMMM")}`;

  const counts = [
    plural(summary.total, "shift"),
    plural(summary.drafts, "draft"),
    plural(summary.conflicts.length, "conflict"),
    `${summary.open} open`,
  ];
  if (summary.noAvailability > 0) counts.push(`${summary.noAvailability} without availability`);

  const positions = [...new Set(allShifts.map((shift) => shift.position))].sort();
  const navLink = "rounded-[8px] border border-[#dce5df] bg-white px-[12px] py-[7px] text-[13px] text-[#1a1d29]";

  return (
    <div className="flex min-h-screen flex-col px-[24px] py-[32px] lg:px-[56px] lg:py-[56px]">
      <AppHeader page="Shift Schedule" />

      <div className="mt-[24px] flex flex-wrap items-start justify-between gap-[16px]">
        <div className="flex min-w-0 flex-col gap-[5px]">
          <h1 className="text-[34px] font-semibold text-[#1a1d29]">{team.name} schedule</h1>
          <p className="text-[15px] text-[#676e7c]">
            {weekLabel} · times in {weekStart.offsetNameLong}
          </p>
        </div>
        <PublishButton conflicts={summary.conflicts.length} drafts={summary.drafts} action={publishAction} />
      </div>

      <div className="mt-[16px] flex flex-wrap items-center justify-between gap-[12px]">
        <nav aria-label="Week" className="flex gap-[8px]">
          <Link className={navLink} href={`${basePath}?week=${weekStart.minus({ weeks: 1 }).toISODate()}`}>
            ← Previous week
          </Link>
          <Link className={navLink} href={basePath}>
            This week
          </Link>
          <Link className={navLink} href={`${basePath}?week=${weekStart.plus({ weeks: 1 }).toISODate()}`}>
            Next week →
          </Link>
        </nav>
        <p className="text-[13px] text-[#676e7c]">{counts.join(" · ")}</p>
      </div>

      {openSwaps.length > 0 && (
        <section aria-labelledby="swaps-heading" className="mt-[24px]">
          <h2 id="swaps-heading" className="text-[20px] font-semibold text-[#1a1d29]">
            Swap requests
          </h2>
          <p className="mt-[4px] text-[13px] text-[#676e7c]">
            The schedule stays as it is until you approve. Approving swaps the people on both shifts.
          </p>
          <div className="mt-[12px] grid gap-[12px] lg:grid-cols-2">
            {openSwaps.map((swap) => {
              const ready = swap.status === "pending_manager";
              const swapWeek = swap.requesterShift ? weekStartFor(swap.requesterShift.start.toISOString(), zone, defaults.weekStart) : null;
              return (
                <SwapSummary
                  key={swap.id}
                  title={`${nameOf(swap.requesterId)} ⇄ ${nameOf(swap.teammateId)}`}
                  status={statusText(swap.status, nameOf(swap.teammateId), "you")}
                  rows={swapRows(swap)}
                  checks={swapChecks(swap)}
                >
                  {swapWeek && !swapInWeek(swap, weekStart) && (
                    <Link
                      href={`${basePath}?week=${swapWeek.toISODate()}`}
                      className="text-[13px] text-[#24603c] underline underline-offset-2"
                    >
                      Open the week of {swapWeek.toFormat("d MMMM")} to check availability
                    </Link>
                  )}
                  <DecisionButtons
                    swapId={swap.id}
                    action={decideAction}
                    buttons={
                      ready
                        ? [
                            { decision: "approve", label: "Approve swap", tone: "primary" },
                            { decision: "decline", label: "Decline", tone: "secondary" },
                          ]
                        : [{ decision: "decline", label: "Decline", tone: "secondary" }]
                    }
                  />
                </SwapSummary>
              );
            })}
          </div>
        </section>
      )}

      <div className="mt-[24px]">
        <AddShiftForm
          days={days.map((day) => ({ value: day.toISODate() ?? "", label: day.toFormat("cccc d MMMM") }))}
          zone={zone}
          defaultShiftMinutes={defaults.defaultShiftMinutes}
          members={members}
          allShifts={allShifts}
          availability={availability}
          positions={positions}
          action={createAction}
        />
      </div>

      <section aria-label="Shifts this week" className="mt-[24px] rounded-[16px] bg-[#f4f8f5] p-[16px]">
        <ol className="grid gap-[12px] lg:grid-cols-7">
          {days.map((day) => {
            const isToday = day.toISODate() === today;
            const dayShifts = weekShifts
              .filter((shift) => DateTime.fromJSDate(shift.start, { zone }).hasSame(day, "day"))
              .sort((a, b) => a.start.getTime() - b.start.getTime());

            return (
              <li
                key={day.toISODate()}
                aria-label={day.toFormat("cccc d MMMM")}
                className={`flex min-w-0 flex-col gap-[8px] rounded-[12px] border p-[8px] ${
                  isToday ? "border-[#2f7d4f] bg-[#e7f1eb]" : "border-[#dce5df] bg-white"
                }`}
              >
                <div className={`flex flex-col items-center py-[6px] ${isToday ? "text-[#24603c]" : "text-[#1a1d29]"}`}>
                  <span className="text-[13px]">{day.toFormat("ccc")}</span>
                  <span className="text-[22px] font-semibold">{day.toFormat("d")}</span>
                </div>

                {dayShifts.length === 0 ? (
                  <p className="py-[8px] text-center text-[12px] text-[#676e7c]">No shifts</p>
                ) : (
                  dayShifts.map((shift) => {
                    const check = checkAssigned(shift, allShifts, availability);
                    return (
                      <ShiftCard
                        key={shift.id}
                        shiftId={shift.id}
                        time={formatShiftTime(shift, zone)}
                        position={shift.position}
                        memberId={shift.memberId}
                        status={check ? check.status : "open"}
                        detail={detailFor(shift)}
                        published={shift.publishedAt !== null}
                        swapPending={shiftsInOpenSwaps.has(shift.id)}
                        options={optionsFor(shift)}
                        assignAction={assignAction}
                        deleteAction={deleteAction}
                      />
                    );
                  })
                )}
              </li>
            );
          })}
        </ol>
      </section>

      {decidedSwaps.length > 0 && (
        <details className="mt-[24px] rounded-[12px] border border-[#dce5df] p-[16px]">
          <summary className="cursor-pointer text-[15px] font-semibold text-[#1a1d29]">
            Recently decided swaps ({decidedSwaps.length})
          </summary>
          <div className="mt-[12px] grid gap-[12px] lg:grid-cols-2">
            {decidedSwaps.map((swap) => (
              <SwapSummary
                key={swap.id}
                title={`${nameOf(swap.requesterId)} ⇄ ${nameOf(swap.teammateId)}`}
                status={statusText(swap.status, nameOf(swap.teammateId), managerName)}
                rows={swapRows(swap)}
              />
            ))}
          </div>
        </details>
      )}

      {memberLinks.length > 0 && (
        <details className="mt-[24px] rounded-[12px] border border-[#dce5df] p-[16px]">
          <summary className="cursor-pointer text-[15px] font-semibold text-[#1a1d29]">Team members&apos; swap links</summary>
          <p className="mt-[8px] text-[13px] text-[#676e7c]">
            For people who haven&apos;t signed in yet: each requests and answers swaps through their own private
            link, so send each person only their own. People who have signed in open Shift Swap themselves.
          </p>
          <ul className="mt-[8px] flex flex-col gap-[4px] text-[13px]">
            {memberLinks.map((link) => (
              <li key={link.memberId}>
                <Link href={`/shift-swap/${link.token}`} className="text-[#24603c] underline underline-offset-2">
                  {link.displayName}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="flex-1" />
      <AppFooter />
    </div>
  );
}
