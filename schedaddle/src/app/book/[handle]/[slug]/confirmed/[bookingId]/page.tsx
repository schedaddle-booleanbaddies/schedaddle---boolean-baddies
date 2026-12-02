import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { DateTime } from "luxon";
import { notFound } from "next/navigation";
import EventShell from "@/components/event/EventShell";
import { bookingPath, loadBookingConfirmation } from "@/lib/booking/booking-data";
import { googleCalendarUrl, outlookCalendarUrl } from "@/lib/calendar/calendar-links";
import { zoneName } from "@/lib/booking/zone-label";

export const metadata: Metadata = { title: "You're booked" };

const CALENDAR_BUTTON =
  "flex flex-1 items-center justify-center rounded-[8px] border border-[#dce5df] bg-white py-[11px] text-[13px] font-medium text-[#1a1d29] hover:bg-[#f4f8f5]";

/**
 * Booking confirmed (Figma 508:8). PB-09 AC 3. Email isn't set up, so instead
 * of an emailed invite the guest adds the booking to their own calendar here.
 * Times are in the host's zone, labeled, as the Figma shows them.
 */
export default async function BookingConfirmedPage({
  params,
}: PageProps<"/book/[handle]/[slug]/confirmed/[bookingId]">) {
  const { handle, slug, bookingId } = await params;
  const booking = await loadBookingConfirmation(bookingId);
  if (!booking || booking.handle !== handle || booking.slug !== slug) notFound();

  const firstName = booking.hostName.split(/\s+/)[0];
  const start = DateTime.fromJSDate(booking.start).setZone(booking.timeZone);
  const end = DateTime.fromJSDate(booking.end).setZone(booking.timeZone);
  const event = {
    id: bookingId,
    title: `${booking.linkName} with ${booking.hostName}`,
    description: `Booked through Schedaddle by ${booking.guestName}.`,
    start: booking.start,
    end: booking.end,
  };

  return (
    <EventShell>
      <div className="flex justify-center py-[8px] lg:py-[60px]">
        {/* Figma 508:62 */}
        <div className="flex w-full max-w-[540px] flex-col items-center gap-[18px] rounded-[16px] border border-[#dce5df] bg-white px-[24px] pt-[40px] pb-[34px] text-center shadow-[0px_4px_8px_3px_rgba(20,32,26,0.06),0px_1px_3px_0px_rgba(20,32,26,0.08)] sm:px-[40px]">
          <span className="flex h-[56px] items-center justify-center rounded-full bg-[#e4f0e8] px-[14px]">
            <Image src="/figma/booking-confirmed-check.svg" alt="" width={28} height={28} className="size-[28px]" />
          </span>
          <h1 className="text-[24px] font-semibold text-[#1a1d29]">You&rsquo;re booked with {firstName}</h1>
          <p className="text-[14px] text-[#5e6471]">Add it to your calendar so you don&rsquo;t miss it.</p>

          <dl className="flex w-full flex-col gap-[12px] rounded-[12px] bg-[#f4f8f5] px-[22px] py-[20px] text-left">
            <div className="flex items-center gap-[12px]">
              <Image src="/figma/booking-confirmed-when.svg" alt="" width={17} height={17} className="size-[17px] shrink-0" />
              <div className="flex flex-col gap-px font-medium">
                <dt className="text-[11px] text-[#5e6471]">When</dt>
                <dd className="text-[14px] text-[#1a1d29]">
                  {start.toFormat("cccc, MMMM d")} · {start.toFormat("HH:mm")} – {end.toFormat("HH:mm")}
                </dd>
              </div>
            </div>
            <div className="flex items-center gap-[12px]">
              <Image src="/figma/booking-confirmed-length.svg" alt="" width={17} height={17} className="size-[17px] shrink-0" />
              <div className="flex flex-col gap-px font-medium">
                <dt className="text-[11px] text-[#5e6471]">Length</dt>
                <dd className="text-[14px] text-[#1a1d29]">
                  {booking.durationMinutes} minutes · {zoneName(booking.timeZone)}
                </dd>
              </div>
            </div>
          </dl>

          <div className="flex w-full flex-wrap gap-[10px]">
            <a href={googleCalendarUrl(event)} target="_blank" rel="noopener noreferrer" className={CALENDAR_BUTTON}>
              Google Calendar
            </a>
            <a href={outlookCalendarUrl(event)} target="_blank" rel="noopener noreferrer" className={CALENDAR_BUTTON}>
              Outlook
            </a>
            <a href={`/api/bookings/${bookingId}/ics`} download="booking.ics" className={CALENDAR_BUTTON}>
              Download .ics
            </a>
          </div>

          <Link href={bookingPath(handle, slug)} className="text-[13px] font-medium text-[#2a7047] hover:underline">
            Book another time
          </Link>
        </div>
      </div>
    </EventShell>
  );
}
