import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DateTime } from "luxon";
import AppFooter from "@/components/app/AppFooter";
import AppHeader from "@/components/app/AppHeader";
import ClosePollButton from "@/components/polls/ClosePollButton";
import CopyLinkButton from "@/components/polls/CopyLinkButton";
import ResponseBadge from "@/components/polls/ResponseBadge";
import { loadPollStatus } from "@/lib/polls/poll-data";
import { describePollDates, describePollHours, formatDeadline, formatRange, zoneName } from "@/lib/polls/polls";
import { closePoll } from "./actions";

/**
 * PB-04: track who has answered a poll (AC 2) and close it (AC 3).
 *
 * Reached through the poll's private organizer link until login exists,
 * like PB-05's manager link. The link carries the token, so keep it out of
 * search engines and out of the Referer header.
 */
export const metadata: Metadata = {
  title: "Poll",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type PollPageProps = {
  params: Promise<{ eventId: string; organizerToken: string }>;
};

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export default async function PollPage({ params }: PollPageProps) {
  const { eventId, organizerToken } = await params;
  const status = await loadPollStatus(eventId, organizerToken);
  if (!status) notFound();

  const { poll, invitees } = status;
  const zone = poll.timeZone;
  const responded = invitees.filter((invitee) => invitee.respondedAt !== null).length;
  const closeAction = closePoll.bind(null, eventId, organizerToken);

  const closedLine = poll.closedAt
    ? `Closed ${formatDeadline(poll.closedAt, zone)}. No new answers are accepted.`
    : poll.isClosed
      ? `Closed ${formatDeadline(poll.closesAt, zone)}, at its deadline. No new answers are accepted.`
      : `Closes ${formatDeadline(poll.closesAt, zone)}.`;

  return (
    <div className="flex min-h-screen flex-col px-[24px] py-[32px] lg:px-[56px] lg:py-[56px]">
      <AppHeader page="Poll" />

      <div className="mt-[24px] flex flex-wrap items-start justify-between gap-[16px]">
        <div className="flex min-w-0 flex-col gap-[5px]">
          <h1 className="text-[34px] font-semibold text-ink">{poll.title}</h1>
          <p className="text-[15px] text-ink-muted">
            {describePollDates(poll)} · {describePollHours(poll)} · {zoneName(poll)}
          </p>
          <p className="text-[14px] text-ink-muted">{closedLine}</p>
        </div>
        <div className="flex flex-col items-end gap-[12px]">
          <span className="rounded-[999px] bg-brand-subtle px-[14px] py-[6px] text-[14px] font-medium text-brand-strong">
            {responded} of {invitees.length} in {poll.teamName} responded
          </span>
          <div className="flex flex-wrap items-start justify-end gap-[10px]">
            <Link
              href={`/event/${eventId}/results/${organizerToken}`}
              className="rounded-[10px] bg-brand px-[18px] py-[10px] text-[14px] font-semibold text-white hover:bg-brand-strong"
            >
              View Results
            </Link>
            {!poll.isClosed && <ClosePollButton action={closeAction} />}
          </div>
        </div>
      </div>

      <section aria-labelledby="responses-heading" className="mt-[24px] rounded-[16px] bg-surface-card p-[24px]">
        <h2 id="responses-heading" className="text-[20px] leading-[28px] font-semibold text-ink">
          Responses
        </h2>
        <p className="mt-[2px] text-[14px] text-ink-muted">
          {poll.isClosed
            ? "Everything answered before the poll closed is kept."
            : "Send each person their own link. They don't need an account to answer."}
        </p>

        <ul className="mt-[12px] divide-y divide-line border-t border-line">
          {invitees.map((invitee) => (
            <li key={invitee.memberId} className="flex flex-col gap-[8px] py-[14px]">
              <div className="flex flex-wrap items-center gap-[12px]">
                <span
                  aria-hidden="true"
                  className="flex size-[30px] shrink-0 items-center justify-center rounded-[999px] bg-brand text-[11px] font-semibold text-white"
                >
                  {initials(invitee.displayName)}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-[15px] font-medium text-ink">{invitee.displayName}</span>
                  <span className="text-[13px] text-ink-muted">
                    {[
                      invitee.title,
                      invitee.respondedAt &&
                        `Answered ${DateTime.fromISO(invitee.respondedAt, { zone }).toFormat("ccc d MMM, h:mm a")}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <ResponseBadge status={invitee.respondedAt ? "responded" : "waiting"} />
                {!poll.isClosed && (
                  <CopyLinkButton path={`/poll/${invitee.inviteToken}`} label={`Copy ${invitee.displayName}'s link`} />
                )}
              </div>

              {invitee.respondedAt && (
                <p className="pl-[42px] text-[13px] text-ink-muted">
                  {invitee.ranges.length > 0
                    ? invitee.ranges.map((range) => formatRange(range, zone)).join(" · ")
                    : "None of these times work."}
                </p>
              )}
            </li>
          ))}
        </ul>
      </section>

      <div className="flex-1" />
      <div className="mt-[32px]">
        <AppFooter />
      </div>
    </div>
  );
}
