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
    <main className="min-h-screen bg-background px-6 py-10 text-ink">
      <div className="mx-auto max-w-3xl">
        <header className="mb-8 border-b border-line pb-6">
          <p className="text-sm font-medium text-ink-muted">
            Schedaddle / Public Event
          </p>
          <h1 className="mt-2 text-3xl font-bold text-brand-strong">
            Schedaddle
          </h1>
        </header>

        <section className="rounded-xl border border-line bg-surface-card p-6 shadow-sm">
          <h2 className="text-2xl font-semibold text-ink">
            {event.title}
          </h2>

          <p className="mt-2 text-ink-muted">
            {event.start_date} through {event.end_date} · Times shown in UTC
          </p>

          <p className="mt-6 text-ink-muted">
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
