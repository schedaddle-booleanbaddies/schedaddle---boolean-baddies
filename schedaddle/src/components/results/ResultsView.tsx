"use client";

import { DateTime } from "luxon";
import { useMemo, useState, useTransition, type MouseEvent } from "react";
import AddToCalendar from "@/components/calendar/AddToCalendar";
import HeatMap, { SHADES } from "@/components/event/HeatMap";
import {
  buildGrid,
  cellRange,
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
  /** The poll's name. Given, the best time can be added to a calendar (PB-22). */
  eventTitle?: string;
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

/** "Mon, Apr 20 · 09:00–12:00, 13:00–15:00", one line per day, in the event's zone. */
function describeTimes(ranges: ResultsPerson["ranges"], timeZone: string): string[] {
  const days = new Map<string, string[]>();
  for (const range of [...ranges].sort((a, b) => a.start.localeCompare(b.start))) {
    const start = DateTime.fromISO(range.start, { zone: timeZone });
    const end = DateTime.fromISO(range.end, { zone: timeZone });
    const day = start.toFormat("ccc, LLL d");
    days.set(day, [...(days.get(day) ?? []), `${start.toFormat("HH:mm")}–${end.toFormat("HH:mm")}`]);
  }
  return [...days].map(([day, times]) => `${day} · ${times.join(", ")}`);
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
 * priority or leave them out of the results for now. Select a responder's
 * name to see just their times (PB-01 AC 3). The best time can be added to
 * a calendar (PB-22).
 */
export default function ResultsView({ event, people, onSetRequired, eventTitle }: ResultsViewProps) {
  const grid = useMemo(() => buildGrid({ ...event, dayLabel: "ccc" }), [event]);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [focusKey, setFocusKey] = useState<string | null>(null);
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

  // One person's times on the heat map instead of everyone's. The best time
  // stays the group's.
  const focused = people.find((person) => person.key === focusKey && person.responded) ?? null;
  const focusedCounts = useMemo(
    () =>
      focused
        ? countAvailability(grid, [
            focused.ranges.map((range) => ({ start: new Date(range.start), end: new Date(range.end) })),
          ])
        : null,
    [grid, focused]
  );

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
        {focused ? (
          <div className="flex flex-wrap items-center justify-between gap-[8px]" aria-live="polite">
            <p className="text-[12px] leading-[16px] font-medium text-[#1a1d29]">Showing {focused.name}&apos;s times</p>
            <button
              type="button"
              onClick={() => setFocusKey(null)}
              className="text-[12px] leading-[16px] font-medium text-[#2a7047] hover:underline"
            >
              Show everyone
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-[8px]">
            <p className="text-[12px] leading-[16px] text-[#5e6471]">Darker green = more people available</p>
            <div className="flex items-center gap-[4px]" aria-hidden="true">
              <span className="text-[12px] leading-[16px] text-[#5e6471]">0</span>
              {SHADES.slice(1).map((shade) => (
                <span key={shade} className="h-[12px] w-[20px] rounded-[3px]" style={{ backgroundColor: shade }} />
              ))}
              <span className="text-[12px] leading-[16px] text-[#5e6471]">{counted.length}</span>
            </div>
          </div>
        )}
        <HeatMap
          grid={grid}
          counts={focusedCounts ?? counts}
          total={focused ? 1 : counted.length}
          size="results"
          legend={false}
          noun="responders"
          countText={
            focused
              ? (count) => (count > 0 ? `${focused.name} is free` : `${focused.name} isn't free`)
              : undefined
          }
        />
        {focused && (
          <div className="flex flex-col gap-[4px] border-t border-[#dce5df] pt-[10px]">
            <h3 className="text-[12px] font-semibold text-[#1a1d29]">{focused.name} is free</h3>
            {focused.ranges.length === 0 ? (
              <p className="text-[12px] text-[#5e6471]">No times marked.</p>
            ) : (
              <ul className="flex flex-col gap-[2px] text-[12px] text-[#1a1d29]">
                {describeTimes(focused.ranges, event.timeZone).map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      <section
        aria-live="polite"
        className="flex w-full shrink-0 flex-col gap-[7px] rounded-[12px] border-[1.5px] border-[#2f7d4f] bg-[#e9f3ec] p-[18px] lg:w-[280px]"
      >
        <h2 className="text-[10px] font-semibold tracking-[0.9px] text-[#2a7047]">BEST TIME</h2>
        {best ? (
          <>
            <p className="text-[19px] font-semibold text-[#1a1d29]">
              {grid.days[best.day].label} {clockLabel(grid.slots[best.slot])}
            </p>
            <p className="text-[12px] text-[#5e6471]">{bestTimeDetail(grid, best, counted.length)}</p>
            {eventTitle && (
              <AddToCalendar
                event={{
                  id: `${grid.days[best.day].key}-${grid.slots[best.slot]}`,
                  title: eventTitle,
                  description: `The time that works for the most people, from your Schedaddle poll "${eventTitle}".`,
                  ...cellRange(grid, best.day, best.slot),
                }}
                filename="schedaddle-best-time.ics"
              />
            )}
          </>
        ) : (
          <>
            <p className="text-[19px] font-semibold text-[#1a1d29]">No times yet</p>
            <p className="text-[12px] text-[#5e6471]">
              Once people answer, the time that works for the most of them shows here.
            </p>
          </>
        )}
      </section>

      <section className={`${CARD} flex w-full shrink-0 flex-col gap-[8px] p-[20px] lg:w-[280px]`}>
        <div className="flex items-center justify-between">
          <h2 className="text-[14px] leading-[20px] font-medium text-[#1a1d29]">Responders</h2>
          <p className="text-[12px] leading-[16px] text-[#5e6471]">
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
                {/* PB-25: a dashed ring, not fading, marks someone who isn't counted:
                    opacity dropped the initials to 3:1. */}
                <span
                  aria-hidden="true"
                  className={`flex size-[28px] shrink-0 items-center justify-center rounded-full text-[12px] leading-[16px] text-[#1a1d29] ${
                    faded ? "border border-dashed border-[#5e6471]" : ""
                  }`}
                  style={{ backgroundColor: AVATAR_COLOURS[index % AVATAR_COLOURS.length] }}
                >
                  {initials(person.name)}
                </span>
                <button
                  type="button"
                  onClick={() => setFocusKey((current) => (current === person.key ? null : person.key))}
                  disabled={!person.responded}
                  aria-pressed={focusKey === person.key}
                  title={person.responded ? `Show only ${person.name}'s times` : undefined}
                  className={`min-w-0 flex-1 truncate text-left text-[14px] leading-[20px] enabled:hover:underline ${
                    faded ? "text-[#5e6471]" : "text-[#1a1d29]"
                  } ${out ? "line-through" : ""} ${focusKey === person.key ? "font-semibold" : ""}`}
                >
                  {person.name}
                  {/* PB-25 AC 3: say who hasn't replied in words, not only by greying the name. */}
                  {person.responded ? (
                    <span className="sr-only">, responded</span>
                  ) : (
                    <span className="text-[12px]">
                      <span aria-hidden="true"> · </span>
                      <span className="sr-only">, </span>
                      no reply yet
                    </span>
                  )}
                  {out && <span className="sr-only">, left out of the results</span>}
                </button>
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
                  className="flex size-[28px] items-center justify-center rounded-[6px] text-[#5e6471] hover:bg-white"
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

        <p className="text-[12px] leading-[16px] text-[#5e6471]">
          {onSetRequired
            ? "Select a name to see their times. Right-click a responder to set priority or remove from results."
            : "Select a name to see their times. Right-click a responder to leave them out of the results."}
        </p>
        {message && (
          <p role="status" className="text-[12px] leading-[16px] text-[#2a7047]">
            {message}
          </p>
        )}
      </section>
    </div>
  );
}
