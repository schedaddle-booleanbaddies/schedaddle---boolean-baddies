import Link from "next/link";
import { DateTime } from "luxon";
import ResponseBadge from "@/components/polls/ResponseBadge";
import type { PollSummary } from "@/lib/polls/poll-data";

/**
 * Team Polls on the Availability Overview (Figma "Availability Overview",
 * Output 1). PB-04: each poll with how many have answered (AC 2) and
 * whether it is still open (AC 3). Polls you created link to their page.
 *
 * The design's Send Reminder needs email, which isn't set up yet, so it's
 * left out until then.
 */
export default function TeamPollsCard({ polls, timeZone }: { polls: PollSummary[] | null; timeZone: string }) {
  return (
    <section aria-labelledby="team-polls-heading" className="flex flex-col rounded-[16px] bg-surface-card p-[24px]">
      <span className="self-start rounded-[999px] bg-white px-[9px] py-[2px] text-[11px] font-semibold tracking-[0.08em] text-ink-muted">
        OUTPUT 1
      </span>
      <h2 id="team-polls-heading" className="mt-[10px] text-[20px] leading-[28px] font-semibold text-ink">
        Team Polls
      </h2>
      <p className="mt-[6px] text-[14px] text-ink-muted">Ask a group when they are free. We find the overlap.</p>

      {polls === null ? (
        <p role="alert" className="mt-[16px] border-t border-line pt-[14px] text-[14px] text-ink-muted">
          Polls couldn&apos;t be loaded. Refresh to try again.
        </p>
      ) : polls.length === 0 ? (
        <p className="mt-[16px] border-t border-line pt-[14px] text-[14px] text-ink-muted">No polls yet.</p>
      ) : (
        <ul className="mt-[16px] divide-y divide-line border-t border-line">
          {polls.map((poll) => {
            const closes = DateTime.fromISO(poll.closesAt, { zone: timeZone });
            const detail = `${poll.responded} of ${poll.invited} responded · ${
              poll.isClosed ? "closed" : `closes ${closes.toFormat("cccc h:mm a")}`
            }`;
            return (
              <li key={poll.id} className="flex items-center justify-between gap-[12px] py-[12px]">
                <div className="flex min-w-0 flex-col">
                  {poll.organizerToken ? (
                    <Link
                      href={`/availability/polls/${poll.id}/${poll.organizerToken}`}
                      className="text-[15px] font-medium text-ink hover:text-brand-strong hover:underline"
                    >
                      {poll.title}
                    </Link>
                  ) : (
                    <span className="text-[15px] font-medium text-ink">{poll.title}</span>
                  )}
                  <span className="text-[13px] text-ink-muted">{detail}</span>
                </div>
                <ResponseBadge status={poll.isClosed ? "closed" : "open"} />
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-[16px] flex gap-[10px]">
        <Link
          href="/availability/polls/new"
          className="rounded-[10px] bg-brand px-[16px] py-[9px] text-[14px] font-medium text-white hover:bg-brand-strong"
        >
          + New Poll
        </Link>
      </div>
    </section>
  );
}
