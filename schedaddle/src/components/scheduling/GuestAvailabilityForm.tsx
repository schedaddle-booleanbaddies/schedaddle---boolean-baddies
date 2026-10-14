"use client";

import { FormEvent, useState } from "react";
import { getSupabase } from "@/lib/supabase/client";

type GuestAvailabilityFormProps = {
  eventId: string;
  startDate: string;
  endDate: string;
};

type GuestResponseCredentials = {
  response_id: string;
  guest_submission_token: string;
};

export default function GuestAvailabilityForm({
  eventId,
  startDate,
  endDate: eventEndDate,
}: GuestAvailabilityFormProps) {
  const [guestName, setGuestName] = useState("");
  const [submittedName, setSubmittedName] = useState("");
  const [responseId, setResponseId] = useState("");
  const [guestSubmissionToken, setGuestSubmissionToken] =
    useState("");

  const [date, setDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");

  const [errorMessage, setErrorMessage] = useState("");
  const [availabilityErrorMessage, setAvailabilityErrorMessage] =
    useState("");
  const [availabilityMessage, setAvailabilityMessage] =
    useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingAvailability, setIsSavingAvailability] =
    useState(false);

  async function handleGuestSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    const trimmedName = guestName.trim();

    if (!trimmedName) {
      setErrorMessage("Please enter your name.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage("");

    const { data, error } = await getSupabase().rpc(
      "submit_guest_response_secure",
      {
        p_event_id: eventId,
        p_guest_name: trimmedName,
      }
    );

    if (error) {
      console.error("Failed to save guest response:", error);

      setErrorMessage(
        "We couldn't save your response. Please try again."
      );

      setIsSubmitting(false);
      return;
    }

    const credentials = data as GuestResponseCredentials | null;

    if (
      !credentials?.response_id ||
      !credentials.guest_submission_token
    ) {
      console.error(
        "Supabase did not return valid guest credentials:",
        data
      );

      setErrorMessage(
        "Your response was saved, but we couldn't start availability entry."
      );

      setIsSubmitting(false);
      return;
    }

    setResponseId(credentials.response_id);
    setGuestSubmissionToken(credentials.guest_submission_token);
    setSubmittedName(trimmedName);
    setIsSubmitting(false);
  }

  async function handleAvailabilitySubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!date || !endDate || !startTime || !endTime) {
      setAvailabilityErrorMessage(
        "Please choose start and end dates and times."
      );
      return;
    }

    // PB-01 uses UTC explicitly until events have an organizer-selected
    // IANA timezone. The UTC suffix prevents browser-local timezone drift.
    const start = new Date(`${date}T${startTime}:00Z`);
    const end = new Date(`${endDate}T${endTime}:00Z`);

    if (end <= start) {
      setAvailabilityErrorMessage(
        "The end date and time must be after the start date and time."
      );
      return;
    }

    setIsSavingAvailability(true);
    setAvailabilityErrorMessage("");
    setAvailabilityMessage("");

    const { error } = await getSupabase().rpc(
      "submit_availability_range_secure",
      {
        p_response_id: responseId,
        p_guest_submission_token: guestSubmissionToken,
        p_start_time: start.toISOString(),
        p_end_time: end.toISOString(),
      }
    );

    if (error) {
      console.error(
        "Failed to save availability:",
        error
      );

      setAvailabilityErrorMessage(
        "We couldn't save your availability. Please try again."
      );

      setIsSavingAvailability(false);
      return;
    }

    setAvailabilityMessage(
      "Availability saved successfully. You can add another time range."
    );

    setIsSavingAvailability(false);
  }

  return (
    <div className="mt-8">
      {!submittedName && (
        <form
          onSubmit={handleGuestSubmit}
          className="space-y-4"
        >
          <div>
            <label
              htmlFor="guestName"
              className="block text-sm font-medium text-ink"
            >
              Your name
            </label>

            <input
              id="guestName"
              name="guestName"
              type="text"
              value={guestName}
              onChange={(event) =>
                setGuestName(event.target.value)
              }
              placeholder="Enter your name"
              maxLength={100}
              disabled={isSubmitting}
              className="mt-2 w-full rounded-lg border border-line bg-background px-3 py-2 text-ink disabled:bg-surface-subtle"
            />
          </div>

          {errorMessage && (
            <p role="alert" className="text-sm text-red-700">
              {errorMessage}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-lg bg-brand-strong px-4 py-2 font-medium text-white hover:bg-brand disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? "Saving..." : "Continue"}
          </button>
        </form>
      )}

      {submittedName && responseId && (
        <div className="mt-6">
          <p role="status" aria-live="polite" className="text-sm text-brand-strong">
            Thanks, {submittedName}. Next, mark the times
            you are available.
          </p>

          <p className="mt-2 text-sm text-ink-muted">
            Times are entered in UTC for now.
          </p>

          <form
            onSubmit={handleAvailabilitySubmit}
            className="mt-6 space-y-4"
          >
            <div>
              <label
                htmlFor="availabilityDate"
                className="block text-sm font-medium text-ink"
              >
                Start date
              </label>

              <input
                id="availabilityDate"
                aria-label="Availability start date"
                type="date"
                min={startDate}
                max={eventEndDate}
                value={date}
                onChange={(event) => {
                  setDate(event.target.value);
                  setEndDate((currentEndDate) =>
                    currentEndDate || event.target.value
                  );
                }}
                className="mt-2 rounded-lg border border-line bg-background px-3 py-2 text-ink"
              />
            </div>

            <div>
              <label
                htmlFor="availabilityEndDate"
                className="block text-sm font-medium text-ink"
              >
                End date
              </label>

              <input
                id="availabilityEndDate"
                type="date"
                min={startDate}
                max={eventEndDate}
                value={endDate}
                onChange={(event) =>
                  setEndDate(event.target.value)
                }
                className="mt-2 rounded-lg border border-line bg-background px-3 py-2 text-ink"
              />
            </div>

            <div className="flex gap-4">
              <div>
                <label
                  htmlFor="startTime"
                  className="block text-sm font-medium text-ink"
                >
                  Start time
                </label>

                <input
                  id="startTime"
                  type="time"
                  value={startTime}
                  onChange={(event) =>
                    setStartTime(event.target.value)
                  }
                className="mt-2 rounded-lg border border-line bg-background px-3 py-2 text-ink"
                />
              </div>

              <div>
                <label
                  htmlFor="endTime"
                  className="block text-sm font-medium text-ink"
                >
                  End time
                </label>

                <input
                  id="endTime"
                  type="time"
                  value={endTime}
                  onChange={(event) =>
                    setEndTime(event.target.value)
                  }
                className="mt-2 rounded-lg border border-line bg-background px-3 py-2 text-ink"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSavingAvailability}
              className="rounded-lg bg-brand-strong px-4 py-2 font-medium text-white hover:bg-brand disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSavingAvailability
                ? "Saving..."
                : "Submit Availability"}
            </button>

            {availabilityErrorMessage && (
              <p role="alert" className="text-sm text-red-700">
                {availabilityErrorMessage}
              </p>
            )}

            {availabilityMessage && (
              <p
                role="status"
                aria-live="polite"
                className="text-sm text-brand-strong"
              >
                {availabilityMessage}
              </p>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
