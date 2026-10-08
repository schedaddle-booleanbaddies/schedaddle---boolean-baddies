import GuestAvailabilityForm from "@/components/scheduling/GuestAvailabilityForm";
import { getSupabase } from "@/lib/supabase/client";
import { notFound } from "next/navigation";

type PublicEvent = {
  id: string;
  title: string;
  start_date: string;
  end_date: string;
};

type EventPageProps = {
  params: Promise<{
    eventId: string;
  }>;
};

export default async function EventPage({
  params,
}: EventPageProps) {
  const { eventId } = await params;

  const { data: event, error } = await getSupabase()
    .rpc("get_public_event", {
      p_event_id: eventId,
    })
    .single<PublicEvent>();

  if (error || !event) {
    notFound();
  }

  return (
    <main className="min-h-screen bg-white px-6 py-10 text-gray-900">
      <div className="mx-auto max-w-3xl">
        <header className="mb-10">
          <h1 className="text-3xl font-bold text-green-800">
            Schedaddle
          </h1>
        </header>

        <section className="rounded-xl border border-gray-200 p-6 shadow-sm">
          <h2 className="text-2xl font-semibold">
            {event.title}
          </h2>

          <p className="mt-2 text-gray-600">
            {event.start_date} through {event.end_date}
          </p>

          <p className="mt-6">
            No account is required to participate.
          </p>

          <GuestAvailabilityForm
            eventId={event.id}
            startDate={event.start_date}
            endDate={event.end_date}
          />
        </section>
      </div>
    </main>
  );
}