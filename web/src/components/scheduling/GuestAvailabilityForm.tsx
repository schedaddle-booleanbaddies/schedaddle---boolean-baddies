"use client";

import { useState } from "react";

export default function GuestAvailabilityForm() {
  const [guestName, setGuestName] = useState("");
  const [submittedName, setSubmittedName] = useState("");

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmedName = guestName.trim();

    if (!trimmedName) {
      return;
    }

    setSubmittedName(trimmedName);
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
            className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
          />
        </div>

        <button
          type="submit"
          className="rounded-lg bg-green-800 px-4 py-2 font-medium text-white hover:bg-green-900"
        >
          Continue
        </button>
      </form>

      {submittedName && (
        <p className="mt-6 text-sm text-green-800">
          Thanks, {submittedName}. Next, mark the times you are available.
        </p>
      )}
    </div>
  );
}