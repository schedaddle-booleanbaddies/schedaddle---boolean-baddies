import { getSupabase } from "@/lib/supabase/client";
import { notFound } from "next/navigation";

type ResultsPageProps = {
  params: Promise<{
    eventId: string;
    organizerToken: string;
  }>;
};

type EventResponse = {
  response_id: string;
  guest_name: string;
  start_time: string | null;
  end_time: string | null;
};

export default async function ResultsPage({
  params,
}: ResultsPageProps) {
  const { eventId, organizerToken } = await params;

  const { data, error } = await getSupabase().rpc(
    "get_event_responses",
    {
      p_event_id: eventId,
      p_organizer_token: organizerToken,
    }
  );

  if (error) {
    console.error(
      "Failed to load organizer responses:",
      error
    );

    notFound();
  }

  const responses = (data ?? []) as EventResponse[];

  const groupedResponses = responses.reduce<
    Record<string, EventResponse[]>
  >((groups, response) => {
    const key = response.response_id;

    if (!groups[key]) {
      groups[key] = [];
    }

    groups[key].push(response);

    return groups;
  }, {});

  return (
    <main className="min-h-screen bg-white px-6 py-10 text-gray-900">
      <div className="mx-auto max-w-3xl">
        <header className="mb-10">
          <h1 className="text-3xl font-bold text-green-800">
            Schedaddle
          </h1>

          <p className="mt-2 text-gray-600">
            Organizer Results
          </p>
        </header>

        <section className="rounded-xl border border-gray-200 p-6 shadow-sm">
          <h2 className="text-2xl font-semibold">
            Guest Availability
          </h2>

          {Object.keys(groupedResponses).length === 0 ? (
            <p className="mt-6 text-gray-600">
              No responses have been submitted yet.
            </p>
          ) : (
            <div className="mt-6 space-y-6">
              {Object.entries(groupedResponses).map(
                ([responseId, availability]) => {
                  const guestName =
                    availability[0].guest_name;

                  return (
                    <div
                      key={responseId}
                      className="rounded-lg border border-gray-200 p-4"
                    >
                      <h3 className="font-semibold">
                        {guestName}
                      </h3>

                      <div className="mt-3 space-y-2">
                        {availability.map(
                          (range, index) => {
                            if (
                              !range.start_time ||
                              !range.end_time
                            ) {
                              return (
                                <p
                                  key={index}
                                  className="text-sm text-gray-500"
                                >
                                  No availability submitted.
                                </p>
                              );
                            }

                            const start = new Date(
                              range.start_time
                            );

                            const end = new Date(
                              range.end_time
                            );

                            return (
                              <p
                                key={index}
                                className="text-sm text-gray-700"
                              >
                                {start.toLocaleDateString()}{" "}
                                {start.toLocaleTimeString([], {
                                  hour: "numeric",
                                  minute: "2-digit",
                                })}
                                {" – "}
                                {end.toLocaleTimeString([], {
                                  hour: "numeric",
                                  minute: "2-digit",
                                })}
                              </p>
                            );
                          }
                        )}
                      </div>
                    </div>
                  );
                }
              )}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}