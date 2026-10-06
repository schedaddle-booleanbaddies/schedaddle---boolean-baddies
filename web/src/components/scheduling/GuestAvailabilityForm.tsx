"use client";

import { FormEvent, useState } from "react";
import { supabase } from "@/lib/supabase/client";

type GuestAvailabilityFormProps = {
  eventId: string;
};

export default function GuestAvailabilityForm({
  eventId,
}: GuestAvailabilityFormProps) {
  const [guestName, setGuestName] = useState("");
  const [submittedName, setSubmittedName] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmedName = guestName.trim();

    if (!trimmedName) {
      setErrorMessage("Please enter your name.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage("");

    const { error } = await supabase
      .from("event_responses")
      .insert({
        event_id: eventId,
        guest_name: trimmedName,
      });

    if (error) {
      console.error("Failed to save guest response:", error);
      setErrorMessage(
        "We couldn't save your response. Please try again."
      );
      setIsSubmitting(false);
      return;
    }

    setSubmittedName(trimmedName);
    setIsSubmitting(false);
  }

  return (
    <div className="mt-8">
      <form onSubmit={handleSubmit} className="space-y-4">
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
            onChange={(event) => setGuestName(event.target.value)}
            placeholder="Enter your name"
            disabled={isSubmitting || Boolean(submittedName)}
            className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 disabled:bg-gray-100"
          />
        </div>

        {errorMessage && (
          <p className="text-sm text-red-700">
            {errorMessage}
          </p>
        )}

        {!submittedName && (
          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-lg bg-green-800 px-4 py-2 font-medium text-white hover:bg-green-900 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? "Saving..." : "Continue"}
          </button>
        )}
      </form>

      {submittedName && (
        <p className="mt-6 text-sm text-green-800">
          Thanks, {submittedName}. Next, mark the times you are available.
        </p>
      )}
    </div>
  );
}