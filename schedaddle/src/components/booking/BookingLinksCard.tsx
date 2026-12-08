import Link from "next/link";
import { CARD } from "@/components/availability/TeamPollsCard";
import DeleteButton from "@/components/availability/DeleteButton";
import { bookingPath, type MyBookingLinks } from "@/lib/booking/booking-data";
import { deleteBookingLink, resolveTimeRequest } from "@/app/(app)/availability/booking-links/actions";
import { displayAddress } from "@/lib/booking/address";
import { replyHref, type TimeRequest } from "@/lib/booking/time-requests";
import CopyLinkButton from "./CopyLinkButton";
import MarkHandledButton from "./MarkHandledButton";

/** "just now", "5 minutes ago", "3 hours ago" … */
function ago(iso: string): string {
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  if (minutes < 1) return "just now";
  const format = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (minutes < 60) return format.format(-minutes, "minute");
  if (minutes < 48 * 60) return format.format(-Math.round(minutes / 60), "hour");
  return format.format(-Math.round(minutes / 1440), "day");
}

/** " · 2 time requests" for a link with pending requests, else nothing. */
function requestCount(requests: TimeRequest[] | null, linkId: string): string {
  const count = requests?.filter((request) => request.linkId === linkId).length ?? 0;
  if (count === 0) return "";
  return ` · ${count} time ${count === 1 ? "request" : "requests"}`;
}

/**
 * Booking Links on the Availability Overview (Figma 474:41). PB-09: each link
 * with this week's bookings, Preview (opens the public page) and Copy.
 * PB-13: says what links hide, and when the calendar's busy times were last
 * saved (opening this page refreshes them).
 * PB-20: time requests from visitors who found a link fully booked, until the
 * host marks them handled.
 * The host can delete a link, with its bookings (migration 030), when signed in.
 */
export default function BookingLinksCard({
  data,
  origin,
  requests,
  teamId,
  canDelete,
}: {
  data: MyBookingLinks | null;
  origin: string;
  /** Pending time requests (PB-20); null when they couldn't be loaded. */
  requests: TimeRequest[] | null;
  /** The team the page showed, for Mark handled and Delete. */
  teamId: string;
  /** Signed in on a real team; the shared demo can't delete. */
  canDelete: boolean;
}) {
  return (
    <section aria-labelledby="booking-links-heading" className={CARD}>
      <h2 id="booking-links-heading" className="text-[19px] font-semibold text-[#1a1d29]">
        Booking Links
      </h2>
      <p className="text-[13px] text-[#5e6471]">Share a link. People pick a slot from your free hours.</p>
      {data && data.links.length > 0 && (
        <p className="text-[12px] text-[#5e6471]">
          {data.calendarSyncedAt
            ? `Times that clash with your shifts or calendar are hidden. Calendar checked ${ago(data.calendarSyncedAt)}.`
            : "Times that clash with your shifts are hidden. Connect your calendar to hide its busy times too."}
        </p>
      )}

      {data === null ? (
        <p role="alert" className="w-full border-t border-[#dce5df] pt-[12px] text-[13px] text-[#5e6471]">
          Booking links couldn&apos;t be loaded. Refresh to try again.
        </p>
      ) : data.links.length === 0 ? (
        <p className="w-full border-t border-[#dce5df] pt-[12px] text-[13px] text-[#5e6471]">No booking links yet.</p>
      ) : (
        <ul className="flex w-full flex-col gap-[14px]">
          {data.links.map((link) => {
            const url = `${origin}${bookingPath(link.handle, link.slug)}`;
            return (
              // Figma 474:46
              <li key={link.id} className="flex w-full flex-col gap-[6px] border-t border-[#dce5df] pt-[12px]">
                <div className="flex w-full flex-wrap items-center gap-[12px]">
                  <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
                    <span className="truncate text-[14px] font-medium text-[#1a1d29]">{link.name}</span>
                    <span className="text-[12px] text-[#5e6471]">
                      {link.bookedThisWeek} booked this week
                      {requestCount(requests, link.id)}
                      {!link.blockConflicts && " · ignores shifts and calendar"}
                    </span>
                  </div>
                  <Link
                    href={bookingPath(link.handle, link.slug)}
                    target="_blank"
                    className="shrink-0 rounded-[8px] border border-[#dce5df] bg-white px-[16px] py-[10px] text-[13px] font-medium text-[#1a1d29] hover:bg-[#f4f8f5]"
                  >
                    Preview
                  </Link>
                  <CopyLinkButton url={url} />
                  {canDelete && (
                    <DeleteButton
                      action={deleteBookingLink.bind(null, teamId, link.id)}
                      itemName={link.name}
                      warning="Its bookings and time requests go too, and the link stops working."
                    />
                  )}
                </div>
                <span className="w-full truncate font-mono text-[12px] text-[#2c4a66]">{displayAddress(url)}</span>
              </li>
            );
          })}
        </ul>
      )}

      {requests && requests.length > 0 && (
        <section aria-labelledby="time-requests-heading" className="flex w-full flex-col gap-[10px] border-t border-[#dce5df] pt-[12px]">
          <div className="flex flex-col gap-[2px]">
            <h3 id="time-requests-heading" className="text-[14px] font-semibold text-[#1a1d29]">
              Time requests ({requests.length})
            </h3>
            <p className="text-[12px] text-[#5e6471]">People who asked for a time when a link was fully booked.</p>
          </div>
          <ul className="flex w-full flex-col gap-[8px]">
            {requests.map((request) => (
              <li key={request.id} className="flex w-full items-start gap-[12px] rounded-[10px] border border-[#dce5df] bg-white px-[14px] py-[12px]">
                <div className="flex min-w-0 flex-1 flex-col gap-[4px]">
                  <span className="text-[13px] font-medium text-[#1a1d29]">
                    {request.guestName}
                    <span className="font-normal text-[#5e6471]">
                      {" "}
                      · {request.linkName} · {ago(request.createdAt)}
                    </span>
                  </span>
                  <p className="text-[13px] break-words whitespace-pre-line text-[#1a1d29]">&ldquo;{request.preferred}&rdquo;</p>
                  <a href={replyHref(request)} className="w-fit truncate text-[12px] text-[#2a7047] underline underline-offset-2">
                    Reply to {request.guestEmail}
                  </a>
                </div>
                <MarkHandledButton action={resolveTimeRequest.bind(null, teamId, request.id)} guestName={request.guestName} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex pt-[6px]">
        <Link
          href="/availability/booking-links/new"
          className="rounded-[8px] bg-[#2f7d4f] px-[16px] py-[10px] text-[13px] font-medium text-white hover:bg-[#24603c]"
        >
          + New Booking Link
        </Link>
      </div>
    </section>
  );
}
