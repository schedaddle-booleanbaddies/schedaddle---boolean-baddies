import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DateTime } from "luxon";
import AppFooter from "@/components/app/AppFooter";
import AppHeader from "@/components/app/AppHeader";
import AddShiftForm from "@/components/schedule/AddShiftForm";
import PublishButton from "@/components/schedule/PublishButton";
import ShiftCard, { type MemberOption } from "@/components/schedule/ShiftCard";
import { loadTeamWeek } from "@/lib/scheduling/schedule-data";
import {
  checkAssigned,
  checkMember,
  describeGaps,
  formatShiftTime,
  summarizeWeek,
  weekDays,
  type Shift,
} from "@/lib/scheduling/schedule-week";
import { assignShift, createShift, deleteShift, publishWeek } from "./actions";

/**
 * PB-05: a manager assigns shifts against submitted availability.
 *
 * Reached through the team's private manager link until login exists (see
 * migration 003). The link carries the token, so keep it out of search
 * engines and out of the Referer header.
 */
export const metadata: Metadata = {
  title: "Shift Schedule",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type SchedulePageProps = {
  params: Promise<{ teamId: string; managerToken: string }>;
  searchParams: Promise<{ week?: string | string[] }>;
};

function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}

export default async function SchedulePage({ params, searchParams }: SchedulePageProps) {
  const { teamId, managerToken } = await params;
  const { week: weekParam } = await searchParams;
  const week = typeof weekParam === "string" ? weekParam : undefined;

  const data = await loadTeamWeek(teamId, managerToken, week);
  if (!data) notFound();

  const { team, members, weekStart, weekShifts, allShifts, availability } = data;
  const zone = team.timeZone;
  const weekKey = weekStart.toISODate() ?? "";
  const basePath = `/teams/${teamId}/schedule/${managerToken}`;
  const days = weekDays(weekStart);
  const today = DateTime.now().setZone(zone).toISODate();
  const summary = summarizeWeek(weekShifts, allShifts, availability);
  const shiftsById = new Map(allShifts.map((shift) => [shift.id, shift]));

  const createAction = createShift.bind(null, teamId, managerToken, weekKey);
  const assignAction = assignShift.bind(null, teamId, managerToken);
  const deleteAction = deleteShift.bind(null, teamId, managerToken);
  const publishAction = publishWeek.bind(null, teamId, managerToken, weekKey);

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
      ? `Monday ${weekStart.toFormat("d")} – Sunday ${weekEnd.toFormat("d MMMM")}`
      : `Monday ${weekStart.toFormat("d MMMM")} – Sunday ${weekEnd.toFormat("d MMMM")}`;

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

      <div className="mt-[24px]">
        <AddShiftForm
          days={days.map((day) => ({ value: day.toISODate() ?? "", label: day.toFormat("cccc d MMMM") }))}
          zone={zone}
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

      <div className="flex-1" />
      <AppFooter />
    </div>
  );
}
