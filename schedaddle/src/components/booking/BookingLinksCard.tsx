import Link from "next/link";
import { CARD, OutputTag } from "@/components/availability/TeamPollsCard";
import { bookingPath, type MyBookingLinks } from "@/lib/booking/booking-data";
import { displayAddress } from "@/lib/booking/address";
import CopyLinkButton from "./CopyLinkButton";

/** "just now", "5 minutes ago", "3 hours ago" … */
function ago(iso: string): string {
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  if (minutes < 1) return "just now";
  const format = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (minutes < 60) return format.format(-minutes, "minute");
  if (minutes < 48 * 60) return format.format(-Math.round(minutes / 60), "hour");
  return format.format(-Math.round(minutes / 1440), "day");
}

/**
 * Booking Links on the Availability Overview (Figma 474:41). PB-09: each link
 * with this week's bookings, Preview (opens the public page) and Copy.
 * PB-13: says what links hide, and when the calendar's busy times were last
 * saved (opening this page refreshes them).
 */
export default function BookingLinksCard({ data, origin }: { data: MyBookingLinks | null; origin: string }) {
  return (
    <section aria-labelledby="booking-links-heading" className={CARD}>
      <OutputTag>OUTPUT 2</OutputTag>
      <h2 id="booking-links-heading" className="text-[19px] font-semibold text-[#1a1d29]">
        Booking Links
      </h2>
      <p className="text-[13px] text-[#676e7c]">Share a link. People pick a slot from your free hours.</p>
      {data && data.links.length > 0 && (
        <p className="text-[12px] text-[#676e7c]">
          {data.calendarSyncedAt
            ? `Times that clash with your shifts or calendar are hidden. Calendar checked ${ago(data.calendarSyncedAt)}.`
            : "Times that clash with your shifts are hidden. Connect your calendar to hide its busy times too."}
        </p>
      )}

      {data === null ? (
        <p role="alert" className="w-full border-t border-[#dce5df] pt-[12px] text-[13px] text-[#676e7c]">
          Booking links couldn&apos;t be loaded. Refresh to try again.
        </p>
      ) : data.links.length === 0 ? (
        <p className="w-full border-t border-[#dce5df] pt-[12px] text-[13px] text-[#676e7c]">No booking links yet.</p>
      ) : (
        <ul className="flex w-full flex-col gap-[14px]">
          {data.links.map((link) => {
            const url = `${origin}${bookingPath(link.handle, link.slug)}`;
            return (
              // Figma 474:46
              <li key={link.id} className="flex w-full flex-col gap-[6px] border-t border-[#dce5df] pt-[12px]">
                <div className="flex w-full items-center gap-[12px]">
                  <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
                    <span className="truncate text-[14px] font-medium text-[#1a1d29]">{link.name}</span>
                    <span className="text-[12px] text-[#676e7c]">
                      {link.bookedThisWeek} booked this week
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
                </div>
                <span className="w-full truncate font-mono text-[12px] text-[#2c4a66]">{displayAddress(url)}</span>
              </li>
            );
          })}
        </ul>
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
