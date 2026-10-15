"use client";

import Link from "next/link";
import { startTransition, useActionState, useState } from "react";
import type { CreatePollResult } from "@/app/(app)/availability/polls/new/actions";
import { formatMinute } from "@/lib/availability/weekly";
import type { TeamMember } from "@/lib/polls/poll-data";

type Action = (previous: CreatePollResult, formData: FormData) => Promise<CreatePollResult>;

type Option = { value: string; label: string };

const inputClass =
  "w-full rounded-[8px] border border-line bg-white px-[14px] py-[10px] text-[15px] text-ink disabled:bg-surface-subtle";
const labelClass = "text-[14px] font-medium text-ink";
const cardClass = "rounded-[16px] bg-surface-card p-[24px]";

const HOURS = Array.from({ length: 25 }, (_, hour) => ({ value: String(hour * 60), label: formatMinute(hour * 60) }));

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/**
 * PB-04 AC 1 (Figma "Create Poll", "Poll Sent"). Asks teammates when they
 * are free during one week. Required/Optional weighting and reminder emails
 * from the design aren't in Sprint 1's acceptance criteria, so they're left
 * out for now.
 */
export default function CreatePollForm({
  teamName,
  defaultTitle,
  members,
  weeks,
  days,
  action,
}: {
  teamName: string;
  /** e.g. "Week of 19 October, Scrum 1", for the first week offered. */
  defaultTitle: string;
  members: TeamMember[];
  /** Mondays a poll can ask about, in the team's zone. */
  weeks: Option[];
  /** Days a poll can close on, from today, in the team's zone. */
  days: Option[];
  action: Action;
}) {
  const [week, setWeek] = useState(weeks[0]?.value ?? "");
  const [earliest, setEarliest] = useState(String(8 * 60));
  const [latest, setLatest] = useState(String(18 * 60));
  const [asked, setAsked] = useState<Set<string>>(() => new Set(members.map((member) => member.id)));

  // Close by the Friday before the polled week, or today if that has passed.
  const weekIndex = days.findIndex((day) => day.value === week);
  const closeOptions = weekIndex >= 0 ? days.slice(0, weekIndex + 7) : days;
  const fridayBefore = days[weekIndex - 3]?.value ?? days[0]?.value ?? "";
  const [closesOn, setClosesOn] = useState(fridayBefore);
  const [closesAt, setClosesAt] = useState("17:00");

  const [result, submit, saving] = useActionState(action, null);

  const problem =
    Number(latest) <= Number(earliest)
      ? "The latest time has to be after the earliest time."
      : asked.size === 0
        ? "Choose at least one person to ask."
        : null;

  function toggle(id: string) {
    setAsked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <>
      <form
        // Submitted by hand, as in PB-05's AddShiftForm, so React doesn't
        // reset the inputs out from under this component's state.
        onSubmit={(event) => {
          event.preventDefault();
          if (problem) return;
          const formData = new FormData(event.currentTarget);
          startTransition(() => submit(formData));
        }}
        className="flex flex-col gap-[24px]"
      >
        <section aria-labelledby="poll-basics" className={cardClass}>
          <h2 id="poll-basics" className="text-[20px] leading-[28px] font-semibold text-ink">
            Poll Basics
          </h2>
          <div className="mt-[16px] grid gap-[16px] md:grid-cols-2">
            <label className="flex flex-col gap-[8px]">
              <span className={labelClass}>Poll name</span>
              <input
                name="title"
                required
                maxLength={100}
                defaultValue={defaultTitle}
                className={inputClass}
              />
            </label>
            <label className="flex flex-col gap-[8px]">
              <span className={labelClass}>Team</span>
              <select disabled className={inputClass} value={teamName}>
                <option value={teamName}>{teamName}</option>
              </select>
            </label>
          </div>
          <div className="mt-[16px] grid gap-[16px] md:grid-cols-3">
            <label className="flex flex-col gap-[8px]">
              <span className={labelClass}>Week to poll</span>
              <select
                name="week"
                value={week}
                onChange={(event) => {
                  setWeek(event.target.value);
                  const index = days.findIndex((day) => day.value === event.target.value);
                  setClosesOn(days[index - 3]?.value ?? days[0]?.value ?? "");
                }}
                className={inputClass}
              >
                {weeks.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-[8px]">
              <span className={labelClass}>Earliest time</span>
              <select name="earliest" value={earliest} onChange={(e) => setEarliest(e.target.value)} className={inputClass}>
                {HOURS.slice(0, 24).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-[8px]">
              <span className={labelClass}>Latest time</span>
              <select name="latest" value={latest} onChange={(e) => setLatest(e.target.value)} className={inputClass}>
                {HOURS.slice(1).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.value === "1440" ? "Midnight" : option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </section>

        <section aria-labelledby="who-to-ask" className={cardClass}>
          <h2 id="who-to-ask" className="text-[20px] leading-[28px] font-semibold text-ink">
            Who to Ask
          </h2>
          <p className="mt-[2px] text-[14px] text-ink-muted">Everyone checked gets their own link to answer.</p>
          {members.length === 0 ? (
            <p className="mt-[16px] text-[14px] text-ink-muted">Nobody else is on {teamName} yet.</p>
          ) : (
            <ul className="mt-[12px] divide-y divide-line border-t border-line">
              {members.map((member) => (
                <li key={member.id}>
                  <label className="flex cursor-pointer items-center gap-[12px] py-[12px]">
                    <input
                      type="checkbox"
                      name="invitee"
                      value={member.id}
                      checked={asked.has(member.id)}
                      onChange={() => toggle(member.id)}
                      className="size-[18px] accent-[#2f7d4f]"
                    />
                    <span
                      aria-hidden="true"
                      className="flex size-[30px] shrink-0 items-center justify-center rounded-[999px] bg-brand text-[11px] font-semibold text-white"
                    >
                      {initials(member.displayName)}
                    </span>
                    <span className="flex flex-col">
                      <span className="text-[15px] font-medium text-ink">{member.displayName}</span>
                      {member.title && <span className="text-[13px] text-ink-muted">{member.title}</span>}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="response-deadline" className={cardClass}>
          <h2 id="response-deadline" className="text-[20px] leading-[28px] font-semibold text-ink">
            Response Deadline
          </h2>
          <p className="mt-[2px] text-[14px] text-ink-muted">
            The poll closes automatically. You can also close it early from the poll page.
          </p>
          <div className="mt-[16px] grid gap-[16px] md:grid-cols-3">
            <label className="flex flex-col gap-[8px]">
              <span className={labelClass}>Closes on</span>
              <select name="closesOn" value={closesOn} onChange={(e) => setClosesOn(e.target.value)} className={inputClass}>
                {closeOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-[8px]">
              <span className={labelClass}>At</span>
              <input
                type="time"
                name="closesAt"
                required
                value={closesAt}
                onChange={(e) => setClosesAt(e.target.value)}
                className={inputClass}
              />
            </label>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-end gap-[12px]">
          <div aria-live="polite" className="mr-auto min-h-[20px] text-[14px]">
            {problem ? (
              <p className="text-[#8a1c1c]">{problem}</p>
            ) : result && !result.ok ? (
              <p role="alert" className="text-[#8a1c1c]">
                {result.message}
              </p>
            ) : null}
          </div>
          <Link
            href="/availability"
            className="rounded-[10px] border border-line bg-white px-[20px] py-[11px] text-[15px] font-medium text-ink"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={saving || Boolean(problem)}
            className="rounded-[10px] bg-brand px-[22px] py-[11px] text-[15px] font-semibold text-white hover:bg-brand-strong disabled:opacity-50"
          >
            {saving ? "Sending…" : "Create & Send Poll"}
          </button>
        </div>
      </form>

      {result?.ok && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1a1d29]/45 px-[16px]">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="poll-sent-heading"
            className="flex w-full max-w-[480px] flex-col items-center gap-[16px] rounded-[16px] bg-white px-[32px] py-[40px] text-center shadow-lg"
          >
            <span
              aria-hidden="true"
              className="flex size-[62px] items-center justify-center rounded-[999px] bg-brand-subtle text-[26px] text-brand"
            >
              ✓
            </span>
            <h2 id="poll-sent-heading" className="text-[24px] font-semibold text-ink">
              Poll sent to {result.teamName}
            </h2>
            <p className="text-[14px] text-ink-muted">
              {result.asked} {result.asked === 1 ? "teammate was" : "teammates were"} asked. The poll closes{" "}
              {result.closesLabel}. Copy each person&apos;s link from the poll page to send it to them.
            </p>
            <p className="rounded-[10px] bg-surface-card px-[18px] py-[10px] text-[14px] text-ink">{result.weekLabel}</p>
            <div className="flex gap-[12px]">
              <Link
                href="/availability"
                className="rounded-[10px] border border-line bg-white px-[20px] py-[10px] text-[15px] font-medium text-ink"
              >
                Back to Availability
              </Link>
              <Link
                href={`/availability/polls/${result.eventId}/${result.organizerToken}`}
                autoFocus
                className="rounded-[10px] bg-brand px-[20px] py-[10px] text-[15px] font-semibold text-white hover:bg-brand-strong"
              >
                View Poll
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
