import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import AppFooter from "@/components/app/AppFooter";
import AppHeader from "@/components/app/AppHeader";
import DecisionButtons from "@/components/swap/DecisionButtons";
import SwapPicker from "@/components/swap/SwapPicker";
import SwapSummary, { type CheckLine } from "@/components/swap/SwapSummary";
import { describeShift, weekDays } from "@/lib/scheduling/schedule-week";
import { checkSwap, isOpenSwap } from "@/lib/scheduling/shift-swaps";
import { loadMemberSwapWeek, swapInWeek, type Swap } from "@/lib/scheduling/swap-data";
import { checkSentence, statusText } from "@/lib/scheduling/swap-text";
import { canManageSchedule } from "@/lib/teams/roles";
import { answerSwap, cancelSwap, requestSwap } from "./actions";

/**
 * PB-06: a team member's swap page, following the Figma "Shift Swap" screen.
 *
 * Reached through the member's private link until login exists (migration
 * 004), so it's kept out of search engines and the Referer header.
 */
export const metadata: Metadata = {
  title: "Shift Swap",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type ShiftSwapPageProps = {
  params: Promise<{ memberToken: string }>;
  searchParams: Promise<{ week?: string | string[] }>;
};

export default async function ShiftSwapPage({ params, searchParams }: ShiftSwapPageProps) {
  const { memberToken } = await params;
  const { week: weekParam } = await searchParams;
  const week = typeof weekParam === "string" ? weekParam : undefined;

  const data = await loadMemberSwapWeek(memberToken, week);
  if (!data) notFound();

  const { me, team, members, weekStart, weekShifts, allShifts, swaps, shiftsInOpenSwaps, availability } = data;
  const zone = team.timeZone;
  const basePath = `/shift-swap/${memberToken}`;
  // Whoever approves swaps: a manager, else an admin (PB-18).
  const managerName =
    (members.find((member) => member.role === "manager") ?? members.find((member) => canManageSchedule(member.role)))
      ?.displayName ?? "your manager";
  const nameOf = (id: string) => (id === me.id ? "You" : members.find((member) => member.id === id)?.displayName ?? "A teammate");
  const shiftText = (swap: Swap, side: "requesterShift" | "teammateShift") =>
    swap[side] ? describeShift(swap[side], zone) : "A shift that's been removed";

  const waitingForMe = swaps.filter((swap) => swap.teammateId === me.id && swap.status === "pending_teammate");
  const everythingElse = swaps.filter((swap) => !waitingForMe.includes(swap));

  const requestAction = requestSwap.bind(null, memberToken);
  const answerAction = answerSwap.bind(null, memberToken);
  const cancelAction = cancelSwap.bind(null, memberToken);

  /** Your availability for the shift you'd take, when the swap is in this week. */
  function myCheck(swap: Swap): CheckLine[] {
    if (!swap.requesterShift || !swap.teammateShift || !swapInWeek(swap, weekStart)) return [];
    const result = checkSwap(swap.requesterShift, swap.teammateShift, allShifts, availability);
    return result ? [checkSentence("You", result.teammate, zone, true)] : [];
  }

  const weekEnd = weekStart.plus({ days: 6 });
  const navLink = "rounded-[8px] border border-[#dce5df] bg-white px-[12px] py-[7px] text-[13px] text-[#1a1d29]";

  return (
    <div className="flex min-h-screen flex-col px-[24px] py-[32px] lg:px-[56px] lg:py-[56px]">
      <AppHeader page="Shift Swap" />

      <div className="mt-[24px] flex flex-wrap items-start justify-between gap-[16px]">
        <div className="flex min-w-0 flex-col gap-[5px]">
          <h1 className="text-[34px] font-semibold text-[#1a1d29]">Shift Swap</h1>
          <p className="text-[15px] text-[#676e7c]">Pick your shift, pick your teammate&apos;s shift, send for approval.</p>
        </div>
        <p className="rounded-[8px] border border-[#dce5df] px-[12px] py-[8px] text-[13px] text-[#676e7c]">
          Viewing as <span className="font-medium text-[#1a1d29]">{me.displayName}</span> · {team.name}
        </p>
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
        <p className="text-[13px] text-[#676e7c]">
          Week of {weekStart.toFormat("d MMMM")}, {weekStart.toFormat("ccc")} to {weekEnd.toFormat("ccc")} ({weekEnd.toFormat("d MMMM")}) · published shifts only
        </p>
      </div>

      <div className="mt-[24px]">
        <SwapPicker
          meId={me.id}
          members={members}
          days={weekDays(weekStart).map((day) => day.toISODate() ?? "")}
          zone={zone}
          weekShifts={weekShifts}
          allShifts={allShifts}
          availability={availability}
          shiftsInOpenSwaps={[...shiftsInOpenSwaps]}
          managerName={managerName}
          now={new Date()}
          action={requestAction}
        />
      </div>

      {waitingForMe.length > 0 && (
        <section aria-labelledby="waiting-heading" className="mt-[32px]">
          <h2 id="waiting-heading" className="text-[20px] font-semibold text-[#1a1d29]">
            Waiting for you
          </h2>
          <p className="mt-[4px] text-[13px] text-[#676e7c]">
            Approving passes the request to {managerName}. Nothing changes on the schedule until they approve too.
          </p>
          <div className="mt-[12px] grid gap-[12px] lg:grid-cols-2">
            {waitingForMe.map((swap) => (
              <SwapSummary
                key={swap.id}
                title={`${nameOf(swap.requesterId)} wants to swap with you`}
                status={statusText(swap.status, "you", managerName)}
                rows={[
                  { label: "You'd take", value: shiftText(swap, "requesterShift") },
                  { label: "You'd give up", value: shiftText(swap, "teammateShift") },
                  { label: "Reason", value: swap.reason },
                ]}
                checks={myCheck(swap)}
              >
                <DecisionButtons
                  swapId={swap.id}
                  action={answerAction}
                  buttons={[
                    { decision: "approve", label: "Approve", tone: "primary" },
                    { decision: "decline", label: "Decline", tone: "secondary" },
                  ]}
                />
              </SwapSummary>
            ))}
          </div>
        </section>
      )}

      {everythingElse.length > 0 && (
        <section aria-labelledby="requests-heading" className="mt-[32px]">
          <h2 id="requests-heading" className="text-[20px] font-semibold text-[#1a1d29]">
            Your swap requests
          </h2>
          <div className="mt-[12px] grid gap-[12px] lg:grid-cols-2">
            {everythingElse.map((swap) => {
              const mine = swap.requesterId === me.id;
              return (
                <SwapSummary
                  key={swap.id}
                  title={mine ? `You asked ${nameOf(swap.teammateId)}` : `${nameOf(swap.requesterId)} asked you`}
                  status={statusText(swap.status, nameOf(swap.teammateId), managerName)}
                  rows={[
                    { label: mine ? "You give up" : "You'd take", value: shiftText(swap, "requesterShift") },
                    { label: mine ? "You'd take" : "You'd give up", value: shiftText(swap, "teammateShift") },
                    { label: "Reason", value: swap.reason },
                  ]}
                >
                  {mine && isOpenSwap(swap.status) && (
                    <DecisionButtons
                      swapId={swap.id}
                      action={cancelAction}
                      buttons={[{ decision: "cancel", label: "Cancel request", tone: "secondary" }]}
                    />
                  )}
                </SwapSummary>
              );
            })}
          </div>
        </section>
      )}

      <div className="flex-1" />
      <AppFooter />
    </div>
  );
}
