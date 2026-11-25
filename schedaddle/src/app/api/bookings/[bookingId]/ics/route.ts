import { loadBookingConfirmation } from "@/lib/booking/booking-data";
import { icsFile } from "@/lib/calendar/calendar-links";

/** GET /api/bookings/<id>/ics — the confirmed booking as a calendar file (PB-09). */
export async function GET(_request: Request, { params }: RouteContext<"/api/bookings/[bookingId]/ics">) {
  const { bookingId } = await params;
  const booking = await loadBookingConfirmation(bookingId);
  if (!booking) return new Response("Booking not found", { status: 404 });

  const ics = icsFile({
    id: bookingId,
    title: `${booking.linkName} with ${booking.hostName}`,
    description: `Booked through Schedaddle by ${booking.guestName}.`,
    start: booking.start,
    end: booking.end,
  });

  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="booking.ics"',
    },
  });
}
