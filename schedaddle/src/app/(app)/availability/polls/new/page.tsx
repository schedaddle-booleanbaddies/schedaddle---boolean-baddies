import type { Metadata } from "next";
import { DateTime } from "luxon";
import AppFooter from "@/components/app/AppFooter";
import AppHeader from "@/components/app/AppHeader";
import CreatePollForm from "@/components/polls/CreatePollForm";
import { getCurrentUser } from "@/lib/auth/current-user";
import { loadMyTeam } from "@/lib/polls/poll-data";
import { loadTeamDefaults } from "@/lib/teams/team-defaults-data";
import { upcomingWeeks } from "@/lib/polls/polls";
import { createPoll } from "./actions";

export const metadata: Metadata = { title: "New Poll" };

/** PB-04 AC 1: create an availability poll (Figma "Create Poll"). */
export default async function NewPollPage() {
  const [myTeam, teamDefaults] = await Promise.all([loadMyTeam(), getCurrentUser().then(loadTeamDefaults)]);
  const zone = myTeam?.team.timeZone ?? "UTC";
  const now = DateTime.now().setZone(zone);
  // PB-24: weeks start on the team's chosen day.
  const weeks = upcomingWeeks(zone, now, 6, teamDefaults?.defaults.weekStart ?? 1);

  // Days the poll can close on: today through the end of the last week offered.
  const today = now.startOf("day");
  const days = Array.from({ length: 7 * (weeks.length + 1) }, (_, offset) => {
    const day = today.plus({ days: offset });
    return { value: day.toISODate() ?? "", label: day.toFormat("cccc, MMMM d") };
  });

  const firstMonday = weeks[0] ? DateTime.fromISO(weeks[0].value, { zone }) : now;

  return (
    <div className="flex min-h-screen flex-col gap-[22px] px-[24px] py-[32px] lg:p-[48px]">
      <AppHeader page="New Poll" trail={[{ label: "Availability", href: "/availability" }]} />

      <div className="flex flex-col gap-[5px]">
        <h1 className="text-[34px] font-semibold text-[#1a1d29]">Create Availability Poll</h1>
        <p className="text-[15px] text-[#676e7c]">
          Ask your team when they are free. We collect the replies and surface the best time.
        </p>
      </div>

      {myTeam ? (
        <CreatePollForm
          teamName={myTeam.team.name}
          inviteHref={`/teams/${myTeam.team.id}/invite`}
          defaultTitle={`Week of ${firstMonday.toFormat("MMMM d")}, ${myTeam.team.name}`}
          members={myTeam.members}
          weeks={weeks}
          days={days}
          action={createPoll}
        />
      ) : (
        <section role="alert" className="rounded-[12px] bg-[#f4f8f5] p-[24px]">
          <h2 className="text-[19px] font-semibold text-[#1a1d29]">We couldn&apos;t load your team</h2>
          <p className="mt-[6px] text-[14px] text-[#676e7c]">
            Refresh the page to try again. If it keeps happening, the database may be missing migration 009.
          </p>
        </section>
      )}

      <div className="flex-1" />
      <AppFooter />
    </div>
  );
}
