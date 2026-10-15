import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DateTime } from "luxon";
import Logo from "@/components/marketing/Logo";
import PollResponseForm from "@/components/polls/PollResponseForm";
import { loadInvitePoll } from "@/lib/polls/poll-data";
import { describePollDates, describePollHours, formatDeadline, formatRange, zoneName } from "@/lib/polls/polls";
import { submitPollResponse } from "./actions";

/**
 * PB-04: answer a poll from a personal invite link (AC 1). No account or
 * login: the link is the invitation. Once the poll closes, the page shows
 * what was sent and takes no more answers (AC 3).
 *
 * The link carries the invite token, so keep it out of search engines and
 * out of the Referer header.
 */
export const metadata: Metadata = {
  title: "Availability Poll",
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
  const zone = poll.timeZone;
  const submitAction = submitPollResponse.bind(null, inviteToken);

  return (
    <div className="flex min-h-screen flex-col bg-surface-subtle">
      <header className="bg-white px-[24px] py-[20px] lg:px-[80px]">
        <Logo />
      </header>

      <main className="mx-auto flex w-full max-w-[880px] flex-1 flex-col gap-[20px] px-[24px] py-[32px]">
        <div className="flex flex-wrap items-start justify-between gap-[12px]">
          <div className="flex flex-col gap-[4px]">
            <h1 className="text-[30px] font-semibold text-ink">{poll.title}</h1>
            <p className="text-[15px] text-ink-muted">
              {describePollDates(poll)} · {describePollHours(poll)} · {zoneName(poll)}
            </p>
          </div>
          <span className="rounded-[999px] bg-brand-subtle px-[14px] py-[6px] text-[14px] font-medium text-brand-strong">
            {poll.isClosed ? "Closed" : `Closes ${formatDeadline(poll.closesAt, zone)}`}
          </span>
        </div>

        <p className="rounded-[12px] bg-white px-[16px] py-[12px] text-[14px] text-ink">
          Answering as <span className="font-medium">{invitee.displayName}</span>
          {invitee.title ? ` · ${invitee.title}` : ""}, {poll.teamName}
          {respondedAt && (
            <span className="text-ink-muted">
              {" "}
              · You answered {DateTime.fromISO(respondedAt, { zone }).toFormat("ccc d MMM, h:mm a")}
              {poll.isClosed ? "" : ". You can change it until the poll closes."}
            </span>
          )}
        </p>

        <section className="rounded-[16px] border border-line bg-white p-[24px]">
          {poll.isClosed ? (
            <div className="flex flex-col gap-[8px]">
              <h2 className="text-[20px] leading-[28px] font-semibold text-ink">This poll is closed</h2>
              <p className="text-[14px] text-ink-muted">It isn&apos;t taking any more answers.</p>
              {respondedAt && (
                <p className="text-[14px] text-ink">
                  You sent:{" "}
                  {ranges.length > 0
                    ? ranges.map((range) => formatRange(range, zone)).join(" · ")
                    : "none of these times work."}
                </p>
              )}
            </div>
          ) : (
            <PollResponseForm
              bounds={poll}
              initial={ranges.map((range) => ({ start: range.start.toISOString(), end: range.end.toISOString() }))}
              saved={savedWindows}
              hasResponded={respondedAt !== null}
              action={submitAction}
            />
          )}
        </section>
      </main>
    </div>
  );
}
