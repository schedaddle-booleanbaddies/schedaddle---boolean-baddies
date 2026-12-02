import type { Metadata } from "next";
import { notFound } from "next/navigation";
import EventShell from "@/components/event/EventShell";
import CopyLinkButton from "@/components/results/CopyLinkButton";
import ResultsView, { type ResultsPerson } from "@/components/results/ResultsView";
import type { SlotMinutes } from "@/lib/scheduling/event-grid";
import { getSupabase } from "@/lib/supabase/client";

/**
 * PB-03 Results (Figma 57:2) for a no-account event's organizer: everyone's
 * availability as a heat map, the best time, and who has responded. Reached
 * through the organizer's private link, which carries the token, so keep it
 * out of search engines and out of the Referer header.
 */
export const metadata: Metadata = {
  title: "Results",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type ResultsPageProps = {
  params: Promise<{
    eventId: string;
    organizerToken: string;
  }>;
};

type PublicEvent = {
  id: string;
  title: string;
  start_date: string;
  end_date: string;
  day_start_hour?: number;
  day_end_hour?: number;
  slot_minutes?: SlotMinutes;
  time_zone?: string;
};

type ResponseRow = {
  response_id: string;
  guest_name: string;
  start_time: string | null;
  end_time: string | null;
};

export default async function ResultsPage({ params }: ResultsPageProps) {
  const { eventId, organizerToken } = await params;

  const [resultsLookup, eventLookup] = await Promise.all([
    getSupabase().rpc("get_event_responses", {
      p_event_id: eventId,
      p_organizer_token: organizerToken,
    }),
    getSupabase().rpc("get_public_event", { p_event_id: eventId }).single<PublicEvent>(),
  ]);

  const { data, error } = resultsLookup;
  const { data: event, error: eventError } = eventLookup;
  if (error || eventError || !event) {
    console.error("Failed to load organizer results:", error ?? eventError);
    notFound();
  }

  // One person per response, in the order they turned up.
  const people = new Map<string, ResultsPerson>();
  for (const row of (data ?? []) as ResponseRow[]) {
    let person = people.get(row.response_id);
    if (!person) {
      person = { key: row.response_id, name: row.guest_name, isRequired: false, responded: false, ranges: [] };
      people.set(row.response_id, person);
    }
    if (row.start_time && row.end_time) {
      person.ranges.push({ start: row.start_time, end: row.end_time });
      person.responded = true;
    }
  }
  const responders = [...people.values()];
  const responded = responders.filter((person) => person.responded).length;

  return (
    <EventShell>
      <div className="flex w-full flex-col gap-[24px]">
        <div className="flex flex-wrap items-center justify-between gap-[16px]">
          <div className="flex min-w-0 flex-col gap-[4px]">
            <h1 className="text-[36px] leading-[44px] font-semibold text-[#1a1d29]">Results: Group Availability</h1>
            <p className="text-[14px] leading-[20px] text-[#5e6471]">
              {event.title} · {responded} of {responders.length} responded
            </p>
          </div>
          <CopyLinkButton path={`/event/${event.id}`} label="Copy Link" />
        </div>

        <ResultsView
          eventTitle={event.title}
          event={{
            startDate: event.start_date,
            endDate: event.end_date,
            dayStartHour: event.day_start_hour ?? 8,
            dayEndHour: event.day_end_hour ?? 18,
            slotMinutes: event.slot_minutes ?? 30,
            timeZone: event.time_zone ?? "America/Los_Angeles",
          }}
          people={responders}
        />
      </div>
    </EventShell>
  );
}
