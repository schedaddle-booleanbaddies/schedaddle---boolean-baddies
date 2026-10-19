import Link from "next/link";
import { CARD, OutputTag } from "@/components/availability/TeamPollsCard";
import { bookingPath, type MyBookingLinks } from "@/lib/booking/booking-data";
import { displayAddress } from "@/lib/booking/address";
import CopyLinkButton from "./CopyLinkButton";

/**
 * Booking Links on the Availability Overview (Figma 474:41). PB-09: each link
 * with this week's bookings, Preview (opens the public page) and Copy.
 */
export default function BookingLinksCard({ data, origin }: { data: MyBookingLinks | null; origin: string }) {
  return (
    <section aria-labelledby="booking-links-heading" className={CARD}>
      <OutputTag>OUTPUT 2</OutputTag>
      <h2 id="booking-links-heading" className="text-[19px] font-semibold text-[#1a1d29]">
        Booking Links
      </h2>
      <p className="text-[13px] text-[#676e7c]">Share a link. People pick a slot from your free hours.</p>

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
                    <span className="text-[12px] text-[#676e7c]">{link.bookedThisWeek} booked this week</span>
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
