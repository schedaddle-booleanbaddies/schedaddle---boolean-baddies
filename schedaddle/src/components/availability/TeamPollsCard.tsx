import Link from "next/link";
import { DateTime } from "luxon";
import type { PollSummary } from "@/lib/polls/poll-data";

const CARD =
  "flex min-w-0 flex-1 flex-col items-start gap-[14px] rounded-[12px] bg-[#f4f8f5] p-[22px] shadow-[0px_1px_3px_1px_rgba(20,32,26,0.04),0px_1px_2px_0px_rgba(20,32,26,0.06)]";

/** "OUTPUT 1" — the small white tag on each Availability Overview card. */
export function OutputTag({ children }: { children: string }) {
  return (
    <span className="rounded-full bg-white px-[9px] py-[3px] text-[10px] font-semibold tracking-[1px] text-[#676e7c]">
      {children}
    </span>
  );
}

/**
 * Team Polls on the Availability Overview (Figma 474:17). PB-04: each poll
 * with how many have answered (AC 2) and whether it is still open (AC 3).
 * Polls you created open their Results page; polls you were asked to answer
 * open your own invite link, so a sent poll reaches you here (AC 1).
 *
 * Send Reminder needs email, which isn't set up yet, so it's disabled.
 */
export default function TeamPollsCard({ polls, timeZone }: { polls: PollSummary[] | null; timeZone: string }) {
  return (
    <section aria-labelledby="team-polls-heading" className={CARD}>
      <OutputTag>OUTPUT 1</OutputTag>
      <h2 id="team-polls-heading" className="text-[19px] font-semibold text-[#1a1d29]">
        Team Polls
      </h2>
      <p className="text-[13px] text-[#676e7c]">Ask a group when they are free. We find the overlap.</p>

      {polls === null ? (
        <p role="alert" className="w-full border-t border-[#dce5df] pt-[12px] text-[13px] text-[#676e7c]">
          Polls couldn&apos;t be loaded. Refresh to try again.
        </p>
      ) : polls.length === 0 ? (
        <p className="w-full border-t border-[#dce5df] pt-[12px] text-[13px] text-[#676e7c]">No polls yet.</p>
      ) : (
        <ul className="flex w-full flex-col gap-[14px]">
          {polls.map((poll) => {
            const closes = DateTime.fromISO(poll.closesAt, { zone: timeZone });
            const askedMe = !poll.organizerToken && poll.myInviteToken;
            const detail = `${poll.responded} of ${poll.invited} responded · ${
              poll.isClosed ? "closed" : `closes ${closes.toFormat("cccc HH:mm")}`
            }${askedMe && !poll.isClosed ? (poll.iResponded ? " · you answered" : " · waiting on you") : ""}`;
            // Organizers open Results; people asked open their own invite link.
            const href = poll.organizerToken
              ? `/availability/polls/${poll.id}/${poll.organizerToken}`
              : poll.myInviteToken
                ? poll.isClosed
                  ? `/poll/${poll.myInviteToken}/results`
                  : `/poll/${poll.myInviteToken}`
                : null;
            const body = (
              <>
                <span className="flex min-w-0 flex-1 flex-col gap-[2px] text-left">
                  <span className="truncate text-[14px] font-medium text-[#1a1d29]">{poll.title}</span>
                  <span className="text-[12px] text-[#676e7c]">{detail}</span>
                </span>
                <span
                  className={`shrink-0 rounded-full px-[9px] py-[4px] text-[11px] font-medium ${
                    poll.isClosed ? "bg-[#edf2ef] text-[#55635a]" : "bg-[#fbf0da] text-[#8f6a14]"
                  }`}
                >
                  {poll.isClosed ? "Done" : "Open"}
                </span>
              </>
            );
            return (
              <li key={poll.id} className="border-t border-[#dce5df] pt-[12px]">
                {href ? (
                  <Link
                    href={href}
                    aria-label={
                      askedMe && !poll.isClosed
                        ? `${poll.iResponded ? "Change your answer to" : "Answer"} ${poll.title}`
                        : undefined
                    }
                    className="flex items-center gap-[12px] rounded-[6px] hover:bg-[#edf4ef]"
                  >
                    {body}
                  </Link>
                ) : (
                  <div className="flex items-center gap-[12px]">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex gap-[10px] pt-[6px]">
        <Link
          href="/availability/polls/new"
          className="rounded-[8px] bg-[#2f7d4f] px-[16px] py-[10px] text-[13px] font-medium text-white hover:bg-[#24603c]"
        >
          + New Poll
        </Link>
        <button
          type="button"
          disabled
          title="Reminder emails aren't set up yet"
          className="cursor-not-allowed rounded-[8px] border border-[#dce5df] bg-white px-[16px] py-[10px] text-[13px] font-medium text-[#1a1d29] opacity-60"
        >
          Send Reminder
        </button>
      </div>
    </section>
  );
}

/**
 * Booking Links on the Availability Overview (Figma 474:41). PB-09 builds
 * them; until then the card says there are none.
 */
export function BookingLinksCard() {
  return (
    <section aria-labelledby="booking-links-heading" className={CARD}>
      <OutputTag>OUTPUT 2</OutputTag>
      <h2 id="booking-links-heading" className="text-[19px] font-semibold text-[#1a1d29]">
        Booking Links
      </h2>
      <p className="text-[13px] text-[#676e7c]">Share a link. People pick a slot from your free hours.</p>
      <p className="w-full border-t border-[#dce5df] pt-[12px] text-[13px] text-[#676e7c]">No booking links yet.</p>
      <div className="flex pt-[6px]">
        <button
          type="button"
          disabled
          title="Coming soon"
          className="cursor-not-allowed rounded-[8px] bg-[#2f7d4f] px-[16px] py-[10px] text-[13px] font-medium text-white opacity-60"
        >
          + New Booking Link
        </button>
      </div>
    </section>
  );
}
