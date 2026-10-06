import GuestAvailabilityForm from "@/components/scheduling/GuestAvailabilityForm";

type EventPageProps = {
  params: Promise<{
    eventId: string;
  }>;
};

export default async function EventPage({
  params,
}: EventPageProps) {
  const { eventId } = await params;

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
            Scheduling Event
          </h2>

          <p className="mt-2 text-gray-600">
            Event ID: {eventId}
          </p>

          <p className="mt-6">
            No account is required to participate.
          </p>

          <GuestAvailabilityForm />
        </section>
      </div>
    </main>
  );
}