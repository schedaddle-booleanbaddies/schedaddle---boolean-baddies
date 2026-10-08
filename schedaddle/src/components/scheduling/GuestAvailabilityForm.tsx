"use client";

import { FormEvent, useState } from "react";
import { getSupabase } from "@/lib/supabase/client";

type GuestAvailabilityFormProps = {
  eventId: string;
  startDate: string;
  endDate: string;
};

export default function GuestAvailabilityForm({
  eventId,
  startDate,
  endDate,
}: GuestAvailabilityFormProps) {
  const [guestName, setGuestName] = useState("");
  const [submittedName, setSubmittedName] = useState("");
  const [responseId, setResponseId] = useState("");

  const [date, setDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");

  const [errorMessage, setErrorMessage] = useState("");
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
      "submit_guest_response",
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

    if (!data || typeof data !== "string") {
      console.error(
        "Supabase did not return a valid response ID:",
        data
      );

      setErrorMessage(
        "Your response was saved, but we couldn't start availability entry."
      );

      setIsSubmitting(false);
      return;
    }

    setResponseId(data);
    setSubmittedName(trimmedName);
    setIsSubmitting(false);
  }

  async function handleAvailabilitySubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!date || !startTime || !endTime) {
      setAvailabilityMessage(
        "Please choose a date, start time, and end time."
      );
      return;
    }

    const start = new Date(`${date}T${startTime}`);
    const end = new Date(`${date}T${endTime}`);

    if (end <= start) {
      setAvailabilityMessage(
        "End time must be after start time."
      );
      return;
    }

    setIsSavingAvailability(true);
    setAvailabilityMessage("");

    const { error } = await getSupabase().rpc(
      "submit_availability_range",
      {
        p_response_id: responseId,
        p_start_time: start.toISOString(),
        p_end_time: end.toISOString(),
      }
    );

    if (error) {
      console.error(
        "Failed to save availability:",
        error
      );

      setAvailabilityMessage(
        "We couldn't save your availability. Please try again."
      );

      setIsSavingAvailability(false);
      return;
    }

    setAvailabilityMessage(
      "Availability saved successfully."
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
              className="block text-sm font-medium text-gray-900"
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
              className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 disabled:bg-gray-100"
            />
          </div>

          {errorMessage && (
            <p className="text-sm text-red-700">
              {errorMessage}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-lg bg-green-800 px-4 py-2 font-medium text-white hover:bg-green-900 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? "Saving..." : "Continue"}
          </button>
        </form>
      )}

      {submittedName && responseId && (
        <div className="mt-6">
          <p className="text-sm text-green-800">
            Thanks, {submittedName}. Next, mark the times
            you are available.
          </p>

          <form
            onSubmit={handleAvailabilitySubmit}
            className="mt-6 space-y-4"
          >
            <div>
              <label
                htmlFor="availabilityDate"
                className="block text-sm font-medium text-gray-900"
              >
                Date
              </label>

              <input
                id="availabilityDate"
                type="date"
                min={startDate}
                max={endDate}
                value={date}
                onChange={(event) =>
                  setDate(event.target.value)
                }
                className="mt-2 rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
              />
            </div>

            <div className="flex gap-4">
              <div>
                <label
                  htmlFor="startTime"
                  className="block text-sm font-medium text-gray-900"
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
                  className="mt-2 rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
                />
              </div>

              <div>
                <label
                  htmlFor="endTime"
                  className="block text-sm font-medium text-gray-900"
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
                  className="mt-2 rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSavingAvailability}
              className="rounded-lg bg-green-800 px-4 py-2 font-medium text-white hover:bg-green-900 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSavingAvailability
                ? "Saving..."
                : "Submit Availability"}
            </button>

            {availabilityMessage && (
              <p className="text-sm text-green-800">
                {availabilityMessage}
              </p>
            )}
          </form>
        </div>
      )}
    </div>
  );
}