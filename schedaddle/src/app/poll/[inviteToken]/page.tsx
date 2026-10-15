import type { Metadata } from "next";
import { notFound } from "next/navigation";
import AvailabilityInput from "@/components/availability/AvailabilityInput";
import LinkShell from "@/components/app/LinkShell";
import { loadInvitePoll } from "@/lib/polls/poll-data";
import { formatRange, prefillFromSaved } from "@/lib/polls/polls";
import { submitPollResponse } from "./actions";

/**
 * PB-04: answer a poll from a personal invite link (AC 1), on Add
 * Availability (Figma 56:2). No account or login: the link is the
 * invitation. A first answer is filled in from saved hours (PB-02). Once
 * the poll closes, the page shows it's closed and takes no more answers
 * (AC 3).
 *
 * The link carries the invite token, so keep it out of search engines and
 * out of the Referer header.
 */
export const metadata: Metadata = {
  title: "Add Availability",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type InvitePageProps = {
  params: Promise<{ inviteToken: string }>;
};

export default async function InvitePage({ params }: InvitePageProps) {
  const { inviteToken } = await params;
  const invite = await loadInvitePoll(inviteToken);
  if (!invite) notFound();

  const { poll, invitee, respondedAt, ranges, savedWindows } = invite;
  const prefill = respondedAt === null ? prefillFromSaved(savedWindows, poll) : [];
  const initial = respondedAt === null ? prefill : ranges;

  return (
    <LinkShell breadcrumb={`${poll.teamName} / Availability / Add Availability`} who={invitee.displayName}>
      {poll.isClosed && respondedAt && (
        <p className="rounded-[12px] bg-[#f4f8f5] px-[16px] py-[12px] text-[14px] text-[#1a1d29]">
          You sent:{" "}
          {ranges.length > 0
            ? ranges.map((range) => formatRange(range, poll.timeZone)).join(" · ")
            : "none of these times work."}
        </p>
      )}
      <AvailabilityInput
        kind="poll"
        eventName={poll.title}
        startDate={poll.startDate}
        endDate={poll.endDate}
        dayStartHour={poll.earliestMinute / 60}
        dayEndHour={poll.latestMinute / 60}
        slotMinutes={poll.slotMinutes}
        timeZone={poll.timeZone}
        initialRanges={initial.map((range) => ({ start: range.start.toISOString(), end: range.end.toISOString() }))}
        prefilledFromSaved={respondedAt === null && prefill.length > 0}
        // Repeat Weekly replaces saved hours, so it starts off for anyone who has some.
        repeatWeeklyDefault={savedWindows.length === 0}
        closed={poll.isClosed}
        action={submitPollResponse.bind(null, inviteToken)}
      />
    </LinkShell>
  );
}
