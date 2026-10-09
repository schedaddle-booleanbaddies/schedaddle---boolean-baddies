import { Fragment } from "react";
import { getSupabase } from "@/lib/supabase/client";
import {
  buildAvailabilityInsights,
  formatDateKeyUTC,
  formatHourUTC,
  type AvailabilityResponse,
} from "@/lib/scheduling/availability-insights";
import { notFound } from "next/navigation";

type ResultsPageProps = {
  params: Promise<{
    eventId: string;
    organizerToken: string;
  }>;
};

type EventResponse = AvailabilityResponse & {
  guest_name: string;
};

function AvailabilityInsights({
  responses,
}: {
  responses: AvailabilityResponse[];
}) {
  const insights = buildAvailabilityInsights(responses);

  if (!insights) {
    return null;
  }

  const {
    dateKeys,
    hours,
    slots,
    maximumCoverage,
    suggestedSlot,
  } = insights;
  const heatMapCellClasses = [
    "bg-surface-subtle text-ink-muted",
    "bg-green-100 text-green-950",
    "bg-green-200 text-green-950",
    "bg-green-300 text-green-950",
    "bg-green-500 text-white",
    "bg-green-700 text-white",
  ];

  return (
    <div className="mt-8 space-y-6">
      <section className="rounded-lg border border-green-200 bg-green-50 p-5">
        <p className="text-sm font-medium uppercase tracking-wide text-green-800">
          Suggested best time
        </p>
        <h2 className="mt-2 text-2xl font-semibold text-green-950">
          {suggestedSlot
            ? `${formatDateKeyUTC(suggestedSlot.dateKey)} at ${formatHourUTC(
                suggestedSlot.hour
              )} UTC`
            : "No shared one-hour slot found"}
        </h2>
        <p className="mt-2 text-sm text-green-900">
          {maximumCoverage === 1
            ? "1 guest is available for the complete one-hour slot."
            : `${maximumCoverage} guests are available for the complete one-hour slot.`}
        </p>
      </section>

      <section>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold">
              Availability heat map
            </h2>
            <p className="mt-1 text-sm text-gray-600">
              Darker cells indicate more guests available for the complete UTC hour.
            </p>
          </div>

          <div className="flex items-center gap-1 text-xs text-gray-600">
            <span>Fewer</span>
            {heatMapCellClasses.map((className) => (
              <span
                key={className}
                aria-hidden="true"
                className={`h-4 w-4 rounded border border-white ${className}`}
              />
            ))}
            <span>More</span>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200">
          <div
            className="grid min-w-[520px]"
            style={{
              gridTemplateColumns: `5rem repeat(${dateKeys.length}, minmax(6rem, 1fr))`,
            }}
          >
            <div className="border-b border-r border-gray-200 bg-gray-50 p-2" />
            {dateKeys.map((currentDateKey) => (
              <div
                key={currentDateKey}
                className="border-b border-gray-200 bg-gray-50 p-2 text-center text-xs font-semibold text-gray-700"
              >
                {formatDateKeyUTC(currentDateKey)}
              </div>
            ))}

            {hours.map((hour) => (
              <Fragment key={hour}>
                <div className="border-r border-gray-200 p-2 text-xs text-gray-500">
                  {formatHourUTC(hour)}
                </div>
                {dateKeys.map((currentDateKey) => {
                  const slot = slots.find(
                    (candidate) =>
                      candidate.dateKey === currentDateKey &&
                      candidate.hour === hour
                  );
                  const count = slot?.count ?? 0;
                  const intensity = maximumCoverage
                    ? Math.ceil(
                        (count / maximumCoverage) *
                          (heatMapCellClasses.length - 1)
                      )
                    : 0;

                  return (
                    <div
                      key={`${currentDateKey}-${hour}`}
                      className={`border-b border-r border-white p-3 text-center text-sm font-medium ${heatMapCellClasses[intensity]}`}
                      title={`${formatDateKeyUTC(currentDateKey)}, ${formatHourUTC(
                        hour
                      )} UTC: ${count} guest${count === 1 ? "" : "s"}`}
                    >
                      {count}
                    </div>
                  );
                })}
              </Fragment>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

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

        <AvailabilityInsights responses={responses} />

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
                              {start.toLocaleDateString([], {
                                timeZone: "UTC",
                              })}{" "}
                              {start.toLocaleTimeString([], {
                                hour: "numeric",
                                minute: "2-digit",
                                timeZone: "UTC",
                              })}{" UTC – "}
                              {end.toLocaleTimeString([], {
                                hour: "numeric",
                                minute: "2-digit",
                                timeZone: "UTC",
                              })}{" UTC"}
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
