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

type PublicEvent = {
  id: string;
  title: string;
  start_date: string;
  end_date: string;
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
    return (
      <section className="mt-8 rounded-xl border border-line bg-surface-card p-6">
        <h2 className="text-xl font-semibold text-ink">
          No availability submitted yet
        </h2>
        <p className="mt-2 text-sm text-ink-muted">
          Guests have responded, but no one has added available times.
        </p>
      </section>
    );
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
    "bg-brand-subtle text-ink",
    "bg-slot-marked text-ink",
    "bg-slot-marked-border text-white",
    "bg-brand-strong text-white",
  ];

  return (
    <div className="mt-8 space-y-6">
      <section className="rounded-xl border border-brand bg-brand-subtle p-5">
        <p className="text-sm font-medium uppercase tracking-wide text-brand-strong">
          Suggested best time
        </p>
        <h2 className="mt-2 text-2xl font-semibold text-ink">
          {suggestedSlot
            ? `${formatDateKeyUTC(suggestedSlot.dateKey)} at ${formatHourUTC(
                suggestedSlot.hour
              )} UTC`
            : "No shared one-hour slot found"}
        </h2>
        <p className="mt-2 text-sm text-ink-muted">
          {suggestedSlot && maximumCoverage === 1
            ? "1 guest is available for the complete one-hour slot."
            : suggestedSlot
              ? `${maximumCoverage} guests are available for the complete one-hour slot.`
              : "Ask guests to add more availability or choose a shorter meeting duration."}
        </p>
      </section>

      <section>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold">
              Availability heat map
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Darker cells indicate more guests available for the complete UTC hour.
            </p>
          </div>

          <div className="flex items-center gap-1 text-xs text-ink-muted">
            <span>Fewer</span>
            {heatMapCellClasses.map((className) => (
              <span
                key={className}
                aria-hidden="true"
                className={`h-4 w-4 rounded border border-background ${className}`}
              />
            ))}
            <span>More</span>
          </div>
        </div>

        <div className="mt-4 max-h-[30rem] overflow-auto rounded-xl border border-line">
          <div
            className="grid min-w-[520px]"
            style={{
              gridTemplateColumns: `5rem repeat(${dateKeys.length}, minmax(6rem, 1fr))`,
            }}
          >
            <div className="sticky left-0 top-0 z-20 border-b border-r border-line bg-surface-card p-2" />
            {dateKeys.map((currentDateKey) => (
              <div
                key={currentDateKey}
                className="sticky top-0 z-10 border-b border-line bg-surface-card p-2 text-center text-xs font-semibold text-ink-muted"
              >
                {formatDateKeyUTC(currentDateKey)}
              </div>
            ))}

            {hours.map((hour) => (
              <Fragment key={hour}>
                <div className="sticky left-0 z-10 border-r border-line bg-surface-card p-1.5 text-xs text-ink-muted">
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
                      className={`border-b border-r border-background p-1.5 text-center text-sm font-medium ${heatMapCellClasses[intensity]}`}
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

  const [resultsLookup, eventLookup] = await Promise.all([
    getSupabase().rpc("get_event_responses", {
      p_event_id: eventId,
      p_organizer_token: organizerToken,
    }),
    getSupabase()
      .rpc("get_public_event", { p_event_id: eventId })
      .single<PublicEvent>(),
  ]);

  const { data, error } = resultsLookup;
  const { data: event, error: eventError } = eventLookup;

  if (error || eventError || !event) {
    console.error(
      "Failed to load organizer results:",
      error ?? eventError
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

  const responseCount = Object.keys(groupedResponses).length;
  const availabilityResponseCount = Object.values(
    groupedResponses
  ).filter((availability) =>
    availability.some(
      (range) => range.start_time && range.end_time
    )
  ).length;

  return (
    <main className="min-h-screen bg-background px-6 py-10 text-ink">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 border-b border-line pb-6">
          <p className="text-sm font-medium text-ink-muted">
            Schedaddle / Availability / Results
          </p>

          <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">
                Results: Group Availability
              </h1>

              <p className="mt-2 text-ink-muted">
                {event.title} · {formatDateKeyUTC(event.start_date)} through{" "}
                {formatDateKeyUTC(event.end_date)} · Times shown in UTC
              </p>
            </div>

            <div className="rounded-lg border border-line bg-surface-card px-4 py-3 text-sm text-ink-muted">
              <span className="font-semibold text-ink">
                {responseCount}
              </span>{" "}
              {responseCount === 1 ? "guest has" : "guests have"} responded
              <span className="mx-2 text-line">·</span>
              <span className="font-semibold text-ink">
                {availabilityResponseCount}
              </span>{" "}
              submitted availability
            </div>
          </div>
        </header>

        <AvailabilityInsights responses={responses} />

        <section className="mt-8 rounded-xl border border-line bg-surface-card p-6 shadow-sm">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl font-semibold text-ink">
                Responders
              </h2>
              <p className="mt-1 text-sm text-ink-muted">
                {responseCount} {responseCount === 1 ? "guest" : "guests"} responded
              </p>
            </div>
          </div>

          {responseCount === 0 ? (
            <div className="mt-6 rounded-lg border border-dashed border-line bg-surface-subtle p-6">
              <h3 className="font-semibold text-ink">
                No guest responses yet
              </h3>
              <p className="mt-2 text-sm text-ink-muted">
                Share the public event link to start collecting availability.
              </p>
            </div>
          ) : (
            <div className="mt-6 space-y-6">
              {Object.entries(groupedResponses).map(
                ([responseId, availability]) => {
                  const guestName =
                    availability[0].guest_name;

                  return (
                    <div
                      key={responseId}
                      className="rounded-lg border border-line bg-background p-4"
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
                                  className="text-sm text-ink-muted"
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
                              className="text-sm text-ink-muted"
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
