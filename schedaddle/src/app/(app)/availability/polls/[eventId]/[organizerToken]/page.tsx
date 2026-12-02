import type { Metadata } from "next";
import { notFound } from "next/navigation";
import AppFooter from "@/components/app/AppFooter";
import AppHeader from "@/components/app/AppHeader";
import ClosePollButton from "@/components/polls/ClosePollButton";
import CopyLinkButton from "@/components/results/CopyLinkButton";
import ResultsView from "@/components/results/ResultsView";
import { loadPollStatus } from "@/lib/polls/poll-data";
import { formatDeadline } from "@/lib/polls/polls";
import { closePoll, setInviteeRequired } from "./actions";

/**
 * Results (Figma 57:2) for a poll's organizer: PB-03's heat map and best
 * time over everyone asked, who has responded (PB-04 AC 2), and Close Poll
 * (PB-04 AC 3).
 *
 * Reached through the poll's private organizer link until login exists,
 * like PB-05's manager link. The link carries the token, so keep it out of
 * search engines and out of the Referer header.
 */
export const metadata: Metadata = {
  title: "Results",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type PollPageProps = {
  params: Promise<{ eventId: string; organizerToken: string }>;
};

export default async function PollResultsPage({ params }: PollPageProps) {
  const { eventId, organizerToken } = await params;
  const status = await loadPollStatus(eventId, organizerToken);
  if (!status) notFound();

  const { poll, invitees } = status;
  const responded = invitees.filter((invitee) => invitee.respondedAt !== null).length;
  const closeAction = closePoll.bind(null, eventId, organizerToken);
  const setRequired = async (memberId: string, isRequired: boolean) => {
    "use server";
    return setInviteeRequired(eventId, organizerToken, memberId, isRequired);
  };

  const state = poll.closedAt
    ? "closed"
    : poll.isClosed
      ? `closed ${formatDeadline(poll.closesAt, poll.timeZone)}`
      : `closes ${formatDeadline(poll.closesAt, poll.timeZone)}`;

  return (
    <div className="flex min-h-screen flex-col gap-[24px] px-[24px] py-[32px] lg:px-[56px] lg:py-[48px]">
      <AppHeader page="Results" trail={[{ label: "Availability", href: "/availability" }]} />

      <div className="flex flex-wrap items-center justify-between gap-[16px]">
        <div className="flex min-w-0 flex-col gap-[4px]">
          <h1 className="text-[36px] leading-[44px] font-semibold text-[#1a1d29]">Results: Group Availability</h1>
          <p className="text-[14px] leading-[20px] text-[#5e6471]">
            {poll.title} · {responded} of {invitees.length} responded · {state}
          </p>
        </div>
        <div className="flex items-start gap-[10px]">
          {!poll.isClosed && <ClosePollButton action={closeAction} />}
          <CopyLinkButton />
        </div>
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
          invitePath: !poll.isClosed && invitee.inviteToken ? `/poll/${invitee.inviteToken}` : null,
        }))}
        onSetRequired={setRequired}
      />

      <div className="flex-1" />
      <AppFooter />
    </div>
  );
}
