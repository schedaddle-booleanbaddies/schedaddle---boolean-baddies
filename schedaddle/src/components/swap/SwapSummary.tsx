import type { ReactNode } from "react";
import type { Tone } from "@/lib/scheduling/swap-text";

export type CheckLine = { text: string; tone: Tone };

const TONE_CLASS = { ok: "text-[#24603c]", warn: "text-[#6b4500]", bad: "text-[#8a1c1c]" } as const;
const TONE_SYMBOL = { ok: "✓", warn: "?", bad: "!" } as const;

/**
 * One swap request in words: what changes hands, why, where it's up to, and
 * what it would mean for each person's availability. Rows are labelled from
 * the reader's side, e.g. "You'd take" for the teammate being asked.
 */
export default function SwapSummary({
  title,
  rows,
  status,
  checks = [],
  children,
}: {
  title: string;
  rows: { label: string; value: string }[];
  status: string;
  checks?: CheckLine[];
  children?: ReactNode;
}) {
  return (
    <article className="flex flex-col gap-[10px] rounded-[12px] border border-[#dce5df] bg-white p-[16px]">
      <div className="flex flex-wrap items-start justify-between gap-[8px]">
        <h3 className="text-[15px] font-semibold text-[#1a1d29]">{title}</h3>
        <span className="rounded-[999px] bg-[#f4f8f5] px-[10px] py-[3px] text-[12px] font-medium text-[#1a1d29]">
          {status}
        </span>
      </div>

      <dl className="grid gap-x-[12px] gap-y-[4px] text-[13px] sm:grid-cols-[auto_1fr]">
        {rows.map((row) => (
          <div key={row.label} className="contents">
            <dt className="text-[#676e7c]">{row.label}</dt>
            <dd className="text-[#1a1d29]">{row.value}</dd>
          </div>
        ))}
      </dl>

      {checks.length > 0 && (
        <ul className="flex flex-col gap-[2px] text-[13px]">
          {checks.map((check) => (
            <li key={check.text} className={TONE_CLASS[check.tone]}>
              <span aria-hidden="true">{TONE_SYMBOL[check.tone]} </span>
              {check.text}
            </li>
          ))}
        </ul>
      )}

      {children}
    </article>
  );
}
