import type { Metadata } from "next";
import { notFound } from "next/navigation";
import EventAvailability, {
  type AvailabilityRow,
} from "@/components/event/EventAvailability";
import EventShell from "@/components/event/EventShell";
import type { SlotMinutes } from "@/lib/scheduling/event-grid";
import { getSupabase } from "@/lib/supabase/client";

type PublicEvent = {
  id: string;
  title: string;
  start_date: string;
  end_date: string;
  // Added in 008. Missing if that migration hasn't been run yet.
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
    <EventShell>
      <EventAvailability
        eventId={event.id}
        title={event.title}
        event={{
          startDate: event.start_date,
          endDate: event.end_date,
          // Same defaults as 008, so the grid still draws without it.
          dayStartHour: event.day_start_hour ?? 8,
          dayEndHour: event.day_end_hour ?? 18,
          slotMinutes: event.slot_minutes ?? 30,
          timeZone: event.time_zone ?? "America/Los_Angeles",
        }}
        initialRows={(availabilityLookup.data ?? []) as AvailabilityRow[]}
      />
    </EventShell>
  );
}
