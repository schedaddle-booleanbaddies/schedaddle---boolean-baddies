import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import AppFooter from "@/components/app/AppFooter";
import AppHeader from "@/components/app/AppHeader";
import ScheduleScreen from "@/components/schedule/ScheduleScreen";
import { yourRole } from "@/components/teams/TeamsScreen";
import { getMembershipFor } from "@/lib/auth/current-user";
import { looksLikeId } from "@/lib/scheduling/schedule-data";
import { loadScheduleLink } from "@/lib/teams/teams-data";
import {
  assignShiftForTeam,
  createShiftForTeam,
  decideSwapForTeam,
  deleteShiftForTeam,
  publishWeekForTeam,
} from "./[managerToken]/actions";

export const metadata: Metadata = {
  title: "Shift Schedule",
  robots: { index: false, follow: false },
};

/**
 * Open Schedule on the Teams screen. PB-18 AC 3.
 *
 * get_schedule_link (migration 018) gives the team's manager token to its
 * admins and managers only. For them the schedule (PB-05, PB-06) is shown
 * right here, with the token kept on the server: it used to redirect to
 * ./[managerToken], which put the token in the address bar, history and
 * logs, where anyone could use it to approve swaps or edit shifts. Its
 * actions get only the team and look the token up again each time, so
 * someone who loses the role (PB-18) can't keep using an open page.
 * A member is told why they can't open it.
 */
export default async function TeamSchedulePage({ params, searchParams }: PageProps<"/teams/[teamId]/schedule">) {
  const { teamId } = await params;
  const { week } = await searchParams;
  if (!looksLikeId(teamId)) notFound();
  const member = await getMembershipFor(teamId);
  if (!member) notFound();

  const link = await loadScheduleLink(member);
  if (link.ok) {
    return (
      <ScheduleScreen
        teamId={teamId}
        managerToken={link.managerToken}
        week={typeof week === "string" ? week : undefined}
        basePath={`/teams/${teamId}/schedule`}
        actions={{
          createShift: createShiftForTeam.bind(null, teamId),
          assignShift: assignShiftForTeam.bind(null, teamId),
          deleteShift: deleteShiftForTeam.bind(null, teamId),
          publishWeek: publishWeekForTeam.bind(null, teamId),
          decideSwap: decideSwapForTeam.bind(null, teamId),
        }}
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col gap-[24px] px-[24px] py-[32px] lg:p-[48px]">
      <AppHeader page="Schedule" trail={[{ label: "Teams", href: "/teams" }]} />

      <h1 className="text-[34px] font-semibold break-words text-ink">{member.teamName} schedule</h1>

      {link.reason === "not-allowed" ? (
        <section
          aria-labelledby="schedule-locked-heading"
          className="flex flex-col items-center gap-[12px] rounded-[16px] border border-dashed border-[#c9d8ce] bg-surface-card px-[24px] py-[56px] text-center"
        >
          <span className="flex size-[52px] items-center justify-center rounded-full bg-white">
            <Image src="/figma/icon-locked.svg" alt="" width={24} height={24} />
          </span>
          <h2 id="schedule-locked-heading" className="text-[20px] font-semibold text-ink">
            Only team admins and managers can open the schedule
          </h2>
          <p className="max-w-[440px] text-[14px] text-ink-muted">
            {yourRole(member.role, member.teamName)} Ask an admin if you need access.
          </p>
          <Link
            href="/teams"
            className="mt-[4px] rounded-[8px] border border-line bg-white px-[20px] py-[11px] text-[14px] font-medium text-ink hover:bg-surface-subtle"
          >
            Back to Teams
          </Link>
        </section>
      ) : (
        <section role="alert" className="rounded-[16px] border border-line bg-surface-card p-[24px]">
          <h2 className="text-[20px] leading-[28px] font-semibold text-ink">We couldn&apos;t open the schedule</h2>
          <p className="mt-[6px] text-[14px] text-ink-muted">
            Refresh the page to try again. If it keeps happening, the database may be missing migration 018.
          </p>
        </section>
      )}

      <div className="flex-1" />
      <AppFooter />
    </div>
  );
}
