import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import LinkShell from "@/components/app/LinkShell";
import ResultsView from "@/components/results/ResultsView";
import { loadInvitePoll, loadInviteResults } from "@/lib/polls/poll-data";
import { formatDeadline } from "@/lib/polls/polls";

/**
 * Results (Figma 57:2) for someone a poll asked, from "View Results" on
 * Availability Submitted. Read-only: names and times, no one's link.
 */
export const metadata: Metadata = {
  title: "Results",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type InviteResultsPageProps = {
  params: Promise<{ inviteToken: string }>;
};

export default async function InviteResultsPage({ params }: InviteResultsPageProps) {
  const { inviteToken } = await params;
  const [results, invite] = await Promise.all([loadInviteResults(inviteToken), loadInvitePoll(inviteToken)]);
  if (!results || !invite) notFound();

  const { poll, invitees } = results;
  const responded = invitees.filter((invitee) => invitee.respondedAt !== null).length;

  return (
    <LinkShell breadcrumb={`${poll.teamName} / ${poll.title} / Results`} who={invite.invitee.displayName}>
      <div className="flex flex-wrap items-center justify-between gap-[16px]">
        <div className="flex min-w-0 flex-col gap-[4px]">
          <h1 className="text-[36px] leading-[44px] font-semibold text-[#1a1d29]">Results: Group Availability</h1>
          <p className="text-[14px] leading-[20px] text-[#676e7c]">
            {poll.title} · {responded} of {invitees.length} responded ·{" "}
            {poll.isClosed ? "closed" : `closes ${formatDeadline(poll.closesAt, poll.timeZone)}`}
          </p>
        </div>
        {!poll.isClosed && (
          <Link
            href={`/poll/${inviteToken}`}
            className="rounded-[10px] border-[1.5px] border-[#1a1d29] px-[18px] py-[10px] text-[14px] leading-[20px] font-medium text-[#1a1d29] hover:bg-[#f8faf8]"
          >
            Edit My Times
          </Link>
        )}
      </div>

      <ResultsView
        eventTitle={poll.title}
        event={{
          startDate: poll.startDate,
          endDate: poll.endDate,
          dayStartHour: poll.earliestMinute / 60,
          dayEndHour: poll.latestMinute / 60,
          slotMinutes: poll.slotMinutes,
          timeZone: poll.timeZone,
        }}
        people={invitees.map((invitee) => ({
          key: invitee.memberId,
          name: invitee.displayName,
          isRequired: invitee.isRequired,
          responded: invitee.respondedAt !== null,
          ranges: invitee.ranges.map((range) => ({
            start: range.start.toISOString(),
            end: range.end.toISOString(),
          })),
        }))}
      />
    </LinkShell>
  );
}
