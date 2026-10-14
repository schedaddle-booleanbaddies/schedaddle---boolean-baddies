"use client";

import { useActionState } from "react";

type Result = { ok: boolean; message: string } | null;

const TONES = {
  primary: "bg-[#2f7d4f] text-white",
  secondary: "border border-[#dce5df] bg-white text-[#1a1d29]",
} as const;

/**
 * Approve, decline or cancel buttons for one swap request. Each button posts
 * the swap ID and its own `decision`; the server action decides what that
 * means for whoever is answering.
 */
export default function DecisionButtons({
  swapId,
  action,
  buttons,
}: {
  swapId: string;
  action: (previous: Result, formData: FormData) => Promise<Result>;
  buttons: { decision: string; label: string; tone: keyof typeof TONES }[];
}) {
  const [result, submit, pending] = useActionState(action, null);

  return (
    <form action={submit} className="flex flex-wrap items-center gap-[8px]">
      <input type="hidden" name="swapId" value={swapId} />
      {buttons.map((button) => (
        <button
          key={button.decision}
          type="submit"
          name="decision"
          value={button.decision}
          disabled={pending}
          className={`rounded-[8px] px-[14px] py-[7px] text-[13px] font-semibold disabled:opacity-50 ${TONES[button.tone]}`}
        >
          {button.label}
        </button>
      ))}
      {result && (
        <p role={result.ok ? "status" : "alert"} className={`text-[12px] ${result.ok ? "text-[#24603c]" : "text-[#8a1c1c]"}`}>
          {result.message}
        </p>
      )}
    </form>
  );
}
