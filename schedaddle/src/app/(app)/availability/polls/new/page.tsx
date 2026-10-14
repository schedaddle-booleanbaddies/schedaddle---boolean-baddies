import type { Metadata } from "next";
import { DateTime } from "luxon";
import AppFooter from "@/components/app/AppFooter";
import AppHeader from "@/components/app/AppHeader";
import CreatePollForm from "@/components/polls/CreatePollForm";
import { loadMyTeam } from "@/lib/polls/poll-data";
import { upcomingWeeks } from "@/lib/polls/polls";
import { createPoll } from "./actions";

export const metadata: Metadata = { title: "New Poll" };

/** PB-04 AC 1: create an availability poll (Figma "Create Poll"). */
export default async function NewPollPage() {
  const myTeam = await loadMyTeam();
  const zone = myTeam?.team.timeZone ?? "UTC";
  const now = DateTime.now().setZone(zone);
  const weeks = upcomingWeeks(zone, now);

  // Days the poll can close on: today through the end of the last week offered.
  const today = now.startOf("day");
  const days = Array.from({ length: 7 * (weeks.length + 1) }, (_, offset) => {
    const day = today.plus({ days: offset });
    return { value: day.toISODate() ?? "", label: day.toFormat("cccc d MMMM") };
  });

  const firstMonday = weeks[0] ? DateTime.fromISO(weeks[0].value, { zone }) : now;

  return (
    <div className="flex min-h-screen flex-col px-[24px] py-[32px] lg:px-[56px] lg:py-[56px]">
      <AppHeader page="New Poll" />

      <div className="mt-[24px] flex flex-col gap-[5px]">
        <h1 className="text-[34px] font-semibold text-ink">Create Availability Poll</h1>
        <p className="text-[15px] text-ink-muted">
          Ask your team when they are free. We collect the replies and show you who has answered.
        </p>
      </div>

      <div className="mt-[24px]">
        {myTeam ? (
          <CreatePollForm
            teamName={myTeam.team.name}
            defaultTitle={`Week of ${firstMonday.toFormat("d MMMM")}, ${myTeam.team.name}`}
            members={myTeam.members}
            weeks={weeks}
            days={days}
            action={createPoll}
          />
        ) : (
          <section role="alert" className="rounded-[16px] border border-line bg-surface-card p-[24px]">
            <h2 className="text-[20px] leading-[28px] font-semibold text-ink">We couldn&apos;t load your team</h2>
            <p className="mt-[6px] text-[14px] text-ink-muted">
              Refresh the page to try again. If it keeps happening, the database may be missing migration 007.
            </p>
          </section>
        )}
      </div>

      <div className="flex-1" />
      <div className="mt-[32px]">
        <AppFooter />
      </div>
    </div>
  );
}
