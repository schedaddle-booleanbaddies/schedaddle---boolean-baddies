"use client";

import { useMemo, useState, useTransition, type MouseEvent } from "react";
import HeatMap, { SHADES } from "@/components/event/HeatMap";
import {
  buildGrid,
  clockLabel,
  countAvailability,
  findBestTime,
  REQUIRED_WEIGHT,
  scoreAvailability,
  shortTimeLabel,
  type EventGrid,
  type GridEvent,
} from "@/lib/scheduling/event-grid";

export type ResultsPerson = {
  key: string;
  name: string;
  isRequired: boolean;
  responded: boolean;
  ranges: { start: string; end: string }[];
  /** Their personal poll link, for the organizer to copy. */
  invitePath?: string | null;
};

type ResultsViewProps = {
  event: GridEvent;
  people: ResultsPerson[];
  /** Organizer only: mark someone Required or Optional. */
  onSetRequired?: (key: string, isRequired: boolean) => Promise<{ ok: boolean; message: string }>;
};

/** Figma 57:2's responder avatars, in turn. */
const AVATAR_COLOURS = ["#fce8d9", "#f1dceb", "#ddebe0", "#d9e7ff", "#fdecc8", "#e2def5"];

const CARD =
  "rounded-[16px] border border-[#e5e7eb] bg-[#f4f8f5] shadow-[0px_1px_3px_1px_rgba(20,32,26,0.04),0px_1px_2px_0px_rgba(20,32,26,0.06)]";

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join("");
}

function bestTimeDetail(grid: EventGrid, best: NonNullable<ReturnType<typeof findBestTime>>, total: number) {
  const who =
    best.count >= total
      ? total === 1
        ? "The 1 responder is free."
        : `All ${total} responders are free.`
      : `${best.count} of ${total} responders are free.`;
  if (!best.alternative) return who;
  const { day, slot } = best.alternative;
  return `${who} ${grid.days[day].label} ${shortTimeLabel(grid.slots[slot])} works for ${best.count} as well.`;
}

/**
 * PB-03 Results (Figma 57:2): everyone's availability as a heat map, the
 * best time, and who has responded. Required people count double towards
 * the best time. Right-click a responder (or use their ⋯ button) to set
 * priority or leave them out of the results for now.
 */
export default function ResultsView({ event, people, onSetRequired }: ResultsViewProps) {
  const grid = useMemo(() => buildGrid({ ...event, dayLabel: "ccc" }), [event]);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();

  const counted = useMemo(
    () =>
      people
        .filter((person) => person.responded && !excluded.has(person.key))
        .map((person) => ({
          ranges: person.ranges.map((range) => ({ start: new Date(range.start), end: new Date(range.end) })),
          weight: person.isRequired ? REQUIRED_WEIGHT : 1,
        })),
    [people, excluded]
  );
  const counts = useMemo(() => countAvailability(grid, counted.map((person) => person.ranges)), [grid, counted]);
  const scores = useMemo(() => scoreAvailability(grid, counted), [grid, counted]);
  const best = findBestTime(counts, scores);
  const responded = people.filter((person) => person.responded).length;

  function openMenu(event: MouseEvent, key: string) {
    event.preventDefault();
    setMenuFor((current) => (current === key ? null : key));
  }

  async function copy(path: string, name: string) {
    const link = `${window.location.origin}${path}`;
    try {
      await navigator.clipboard.writeText(link);
      setMessage(`Copied ${name}'s link.`);
    } catch {
      setMessage(`Copy ${name}'s link: ${link}`);
    }
    setMenuFor(null);
  }

  return (
    <div className="flex w-full flex-col items-start gap-[24px] lg:flex-row">
      <section className={`${CARD} flex w-full min-w-0 flex-1 flex-col gap-[12px] p-[20px]`}>
        <div className="flex flex-wrap items-center justify-between gap-[8px]">
          <p className="text-[12px] leading-[16px] text-[#676e7c]">Darker green = more people available</p>
          <div className="flex items-center gap-[4px]" aria-hidden="true">
            <span className="text-[12px] leading-[16px] text-[#676e7c]">0</span>
            {SHADES.slice(1).map((shade) => (
              <span key={shade} className="h-[12px] w-[20px] rounded-[3px]" style={{ backgroundColor: shade }} />
            ))}
            <span className="text-[12px] leading-[16px] text-[#676e7c]">{counted.length}</span>
          </div>
        </div>
        <HeatMap grid={grid} counts={counts} total={counted.length} size="results" legend={false} />
      </section>

      <section
        aria-live="polite"
        className="flex w-full shrink-0 flex-col gap-[7px] rounded-[12px] border-[1.5px] border-[#2f7d4f] bg-[#e9f3ec] p-[18px] lg:w-[280px]"
      >
        <h2 className="text-[10px] font-semibold tracking-[0.9px] text-[#2f7d4f]">BEST TIME</h2>
        {best ? (
          <>
            <p className="text-[19px] font-semibold text-[#1a1d29]">
              {grid.days[best.day].label} {clockLabel(grid.slots[best.slot])}
            </p>
            <p className="text-[12px] text-[#676e7c]">{bestTimeDetail(grid, best, counted.length)}</p>
          </>
        ) : (
          <>
            <p className="text-[19px] font-semibold text-[#1a1d29]">No times yet</p>
            <p className="text-[12px] text-[#676e7c]">
              Once people answer, the time that works for the most of them shows here.
            </p>
          </>
        )}
      </section>

      <section className={`${CARD} flex w-full shrink-0 flex-col gap-[8px] p-[20px] lg:w-[280px]`}>
        <div className="flex items-center justify-between">
          <h2 className="text-[14px] leading-[20px] font-medium text-[#1a1d29]">Responders</h2>
          <p className="text-[12px] leading-[16px] text-[#676e7c]">
            {responded} / {people.length}
          </p>
        </div>

        <ul className="flex flex-col gap-[8px]">
          {people.map((person, index) => {
            const out = excluded.has(person.key);
            const faded = !person.responded || out;
            return (
              <li
                key={person.key}
                onContextMenu={(event) => openMenu(event, person.key)}
                className="relative flex items-center gap-[10px]"
              >
                <span
                  aria-hidden="true"
                  className={`flex size-[28px] shrink-0 items-center justify-center rounded-full text-[12px] leading-[16px] text-[#1a1d29] ${
                    faded ? "opacity-50" : ""
                  }`}
                  style={{ backgroundColor: AVATAR_COLOURS[index % AVATAR_COLOURS.length] }}
                >
                  {initials(person.name)}
                </span>
                <span
                  className={`min-w-0 flex-1 truncate text-[14px] leading-[20px] ${
                    faded ? "text-[#676e7c]" : "text-[#1a1d29]"
                  } ${out ? "line-through" : ""}`}
                >
                  {person.name}
                  <span className="sr-only">
                    {person.responded ? ", responded" : ", hasn't responded"}
                    {out ? ", left out of the results" : ""}
                  </span>
                </span>
                {person.isRequired && (
                  <span className="rounded-full bg-[#dcefe3] px-[8px] py-[2px] text-[11px] font-medium text-[#1f5637]">
                    Required
                  </span>
                )}
                <button
                  type="button"
                  onClick={(event) => openMenu(event, person.key)}
                  aria-label={`Options for ${person.name}`}
                  aria-expanded={menuFor === person.key}
                  className="flex size-[28px] items-center justify-center rounded-[6px] text-[#676e7c] hover:bg-white"
                >
                  ⋯
                </button>

                {menuFor === person.key && (
                  <div
                    role="menu"
                    className="absolute top-[32px] right-0 z-10 flex w-[200px] flex-col rounded-[10px] border border-[#dce5df] bg-white py-[4px] shadow-[0px_4px_8px_3px_rgba(20,32,26,0.06)]"
                  >
                    {onSetRequired && (
                      <button
                        type="button"
                        role="menuitem"
                        disabled={pending}
                        onClick={() =>
                          startTransition(async () => {
                            const result = await onSetRequired(person.key, !person.isRequired);
                            setMessage(result.message);
                            setMenuFor(null);
                          })
                        }
                        className="px-[12px] py-[8px] text-left text-[13px] text-[#1a1d29] hover:bg-[#f4f8f5]"
                      >
                        {person.isRequired ? "Mark optional" : "Mark required"}
                      </button>
                    )}
                    {person.responded && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setExcluded((current) => {
                            const next = new Set(current);
                            if (next.has(person.key)) next.delete(person.key);
                            else next.add(person.key);
                            return next;
                          });
                          setMenuFor(null);
                        }}
                        className="px-[12px] py-[8px] text-left text-[13px] text-[#1a1d29] hover:bg-[#f4f8f5]"
                      >
                        {out ? "Add back to results" : "Remove from results"}
                      </button>
                    )}
                    {person.invitePath && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => copy(person.invitePath!, person.name)}
                        className="px-[12px] py-[8px] text-left text-[13px] text-[#1a1d29] hover:bg-[#f4f8f5]"
                      >
                        Copy their link
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        <p className="text-[12px] leading-[16px] text-[#676e7c]">
          {onSetRequired
            ? "Right-click a responder to set priority or remove from results."
            : "Right-click a responder to leave them out of the results."}
        </p>
        {message && (
          <p role="status" className="text-[12px] leading-[16px] text-[#2f7d4f]">
            {message}
          </p>
        )}
      </section>
    </div>
  );
}
