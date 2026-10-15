import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import EventAvailability, {
  type AvailabilityRow,
} from "@/components/event/EventAvailability";
import Logo from "@/components/marketing/Logo";
import type { SlotMinutes } from "@/lib/scheduling/event-grid";
import { getSupabase } from "@/lib/supabase/client";

type PublicEvent = {
  id: string;
  title: string;
  start_date: string;
  end_date: string;
  // Added in 006. Missing if that migration hasn't been run yet.
  day_start_hour?: number;
  day_end_hour?: number;
  slot_minutes?: SlotMinutes;
  time_zone?: string;
};

type EventPageProps = {
  params: Promise<{
    eventId: string;
  }>;
};

export const metadata: Metadata = { title: "Event" };

const FOOTER_LINKS = ["Help Center", "Privacy", "Terms", "Contact"];

/** Guest event page (Figma 505:2 First Visit, 581:2 Invitee). */
export default async function EventPage({ params }: EventPageProps) {
  const { eventId } = await params;

  const [eventLookup, availabilityLookup] = await Promise.all([
    getSupabase()
      .rpc("get_public_event", { p_event_id: eventId })
      .single<PublicEvent>(),
    getSupabase().rpc("get_public_event_availability", { p_event_id: eventId }),
  ]);

  const { data: event, error } = eventLookup;
  if (error || !event) {
    notFound();
  }

  if (availabilityLookup.error) {
    console.error("Failed to load event availability:", availabilityLookup.error);
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#f8faf8] font-sans text-[#1a1d29]">
      <header className="bg-white">
        <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between px-6 py-[24px] lg:px-[80px]">
          <Link href="/" aria-label="Schedaddle home">
            <Logo size={18} markSize={28} />
          </Link>
          <Link href="/" className="text-[14px] leading-[20px] text-[#676e7c] hover:text-[#1a1d29]">
            ← Back to Home
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-6 py-[32px] lg:px-[80px]">
        <EventAvailability
          eventId={event.id}
          title={event.title}
          event={{
            startDate: event.start_date,
            endDate: event.end_date,
            // Same defaults as 006, so the grid still draws without it.
            dayStartHour: event.day_start_hour ?? 8,
            dayEndHour: event.day_end_hour ?? 18,
            slotMinutes: event.slot_minutes ?? 30,
            timeZone: event.time_zone ?? "America/Los_Angeles",
          }}
          initialRows={(availabilityLookup.data ?? []) as AvailabilityRow[]}
        />
      </main>

      <footer className="border-t border-[#dce5df] bg-[#f8faf8]">
        <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-[12px] px-6 py-[28px] text-[13px] text-[#676e7c] sm:flex-row sm:items-center sm:justify-between lg:px-[80px]">
          <p>© 2026 Schedaddle</p>
          <nav aria-label="Footer" className="flex flex-wrap items-center gap-[24px] font-medium">
            {FOOTER_LINKS.map((label) => (
              <Link key={label} href="#" className="hover:text-[#1a1d29]">
                {label}
              </Link>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}
