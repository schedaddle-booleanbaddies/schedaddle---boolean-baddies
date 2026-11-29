"use client";

import { startTransition, useActionState, useState } from "react";
import type { RequestTimeResult } from "@/app/book/[handle]/[slug]/actions";
import { NAME_MAX, PREFERRED_MAX, timeRequestProblem } from "@/lib/booking/time-requests";

type Action = (previous: RequestTimeResult, formData: FormData) => Promise<RequestTimeResult>;

const INPUT =
  "w-full rounded-[8px] border border-[#dce5df] bg-white px-[13px] py-[10px] text-[13px] text-[#1a1d29] placeholder:text-[#676e7c] focus:border-[#2f7d4f] focus:outline-none";
const LABEL = "text-[12px] font-medium text-[#1a1d29]";

/**
 * PB-20 "Ask for a time instead" (Figma 509:148), under the fully booked
 * message. The visitor says when suits them, with their name and email, and
 * it reaches the host on Availability. No account needed.
 *
 * The Figma asks only for the time and an email; the name is added so the
 * host knows who asked.
 */
export default function RequestTimeForm({
  handle,
  slug,
  hostFirstName,
  action,
}: {
  handle: string;
  slug: string;
  hostFirstName: string;
  action: Action;
}) {
  const [result, submit, sending] = useActionState(action, null);
  const [preferred, setPreferred] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [shownProblem, setShownProblem] = useState<string | null>(null);

  if (result?.ok) {
    return (
      <section role="status" className="flex w-full flex-col gap-[6px] rounded-[12px] bg-[#f4f8f5] p-[16px] text-left">
        <h3 className="text-[14px] font-semibold text-[#1a1d29]">Request sent</h3>
        <p className="text-[12px] text-[#676e7c]">
          {hostFirstName} will see it and can get back to you at <span className="font-medium text-[#1a1d29]">{email.trim()}</span>.
        </p>
      </section>
    );
  }

  const message = shownProblem ?? (result && !result.ok ? result.message : null);

  return (
    <form
      aria-labelledby="request-time-heading"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (sending) return;
        const problem = timeRequestProblem({ name, email, preferred });
        setShownProblem(problem);
        if (problem) return;
        const formData = new FormData(event.currentTarget);
        startTransition(() => submit(formData));
      }}
      className="flex w-full flex-col gap-[10px] rounded-[12px] bg-[#f4f8f5] p-[16px] text-left"
    >
      <input type="hidden" name="handle" value={handle} />
      <input type="hidden" name="slug" value={slug} />

      <div className="flex flex-col gap-[6px]">
        <h3 id="request-time-heading" className="text-[14px] font-semibold text-[#1a1d29]">
          Ask for a time instead
        </h3>
        <p className="text-[12px] text-[#676e7c]">Tell {hostFirstName} when suits you, so they can open a slot.</p>
      </div>

      <label className="flex flex-col gap-[6px]">
        <span className="sr-only">When suits you</span>
        <textarea
          name="preferred"
          rows={2}
          maxLength={PREFERRED_MAX}
          placeholder="Any morning next week would work"
          value={preferred}
          onChange={(event) => {
            setPreferred(event.target.value);
            setShownProblem(null);
          }}
          className={`${INPUT} resize-none`}
        />
      </label>
      <label className="flex flex-col gap-[6px]">
        <span className={LABEL}>Your name</span>
        <input
          name="name"
          maxLength={NAME_MAX}
          autoComplete="name"
          placeholder="Jordan Kim"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setShownProblem(null);
          }}
          className={INPUT}
        />
      </label>
      <label className="flex flex-col gap-[6px]">
        <span className={LABEL}>Your email</span>
        <input
          name="email"
          type="email"
          maxLength={254}
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setShownProblem(null);
          }}
          className={INPUT}
        />
      </label>

      {message && (
        <p role="alert" className="text-[12px] text-[#9c3a37]">
          {message}
        </p>
      )}

      <button
        type="submit"
        disabled={sending}
        className="w-full rounded-[8px] bg-[#2f7d4f] px-[20px] py-[12px] text-[14px] font-medium text-white hover:bg-[#24603c] disabled:cursor-not-allowed disabled:bg-[#b9c6bd]"
      >
        {sending ? "Sending…" : "Send Request"}
      </button>
      <p className="text-[11px] text-[#676e7c]">Only {hostFirstName} sees these.</p>
    </form>
  );
}
