"use client";

import Image from "next/image";
import Link from "next/link";
import { startTransition, useActionState, useState, type ReactNode } from "react";
import type { CreatePollResult } from "@/app/(app)/availability/polls/new/actions";
import SuccessModal from "@/components/app/SuccessModal";
import InviteLinks from "@/components/polls/InviteLinks";
import { formatMinute } from "@/lib/availability/weekly";
import type { TeamMember } from "@/lib/polls/poll-data";

type Action = (previous: CreatePollResult, formData: FormData) => Promise<CreatePollResult>;

type Option = { value: string; label: string };

const SECTION =
  "flex flex-col gap-[16px] rounded-[12px] bg-[#f4f8f5] px-[26px] py-[24px] shadow-[0px_1px_3px_1px_rgba(20,32,26,0.04),0px_1px_2px_0px_rgba(20,32,26,0.06)]";
const FIELD = "flex min-w-0 flex-1 flex-col gap-[7px]";
const LABEL = "text-[13px] font-medium text-[#1a1d29]";
const CONTROL =
  "w-full appearance-none rounded-[8px] border border-[#dce5df] bg-white px-[14px] py-[12px] text-[14px] text-[#1a1d29] disabled:text-[#1a1d29]";

/** Whole hours, as 009's create_poll takes them. */
const HOURS = Array.from({ length: 25 }, (_, hour) => ({
  value: String(hour),
  label: hour === 24 ? "Midnight" : formatMinute(hour * 60),
}));

/** PB-12: the slot sizes a poll can use, as create_poll (020) takes them. */
const SLOT_SIZES = [
  { value: "60", label: "1 hour" },
  { value: "30", label: "30 minutes" },
  { value: "15", label: "15 minutes" },
];

/** Deadline times, every half hour. */
const TIMES = Array.from({ length: 48 }, (_, index) => {
  const minute = index * 30;
  return {
    value: `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`,
    label: formatMinute(minute),
  };
});

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/** A select drawn like the Figma's: value on the left, chevron on the right. */
function Select({ children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { children: ReactNode }) {
  return (
    <div className="relative">
      <select {...props} className={`${CONTROL} pr-[36px]`}>
        {children}
      </select>
      <Image
        src="/figma/icon-chevron-down.svg"
        alt=""
        width={14}
        height={14}
        className="pointer-events-none absolute top-1/2 right-[14px] -translate-y-1/2"
      />
    </div>
  );
}

/**
 * PB-04 AC 1 (Figma "Create Poll" 438:2, "Poll Sent" 578:3). Asks teammates
 * when they are free during one week. Required people count double towards
 * the best time on Results. Reminder emails need email, which isn't set up,
 * so that switch is shown off.
 */
export default function CreatePollForm({
  teamName,
  inviteHref,
  defaultTitle,
  members,
  weeks,
  days,
  action,
}: {
  teamName: string;
  /** PB-21: where Invite Teammates goes when nobody else is on the team. */
  inviteHref: string;
  /** e.g. "Week of October 19, Scrum 1", for the first week offered. */
  defaultTitle: string;
  members: TeamMember[];
  /** Mondays a poll can ask about, in the team's zone. */
  weeks: Option[];
  /** Days a poll can close on, from today, in the team's zone. */
  days: Option[];
  action: Action;
}) {
  const [week, setWeek] = useState(weeks[0]?.value ?? "");
  const [earliest, setEarliest] = useState("8");
  const [latest, setLatest] = useState("18");
  // PB-12: how finely people mark their times on this poll.
  const [slotMinutes, setSlotMinutes] = useState("30");
  const [asked, setAsked] = useState<Set<string>>(() => new Set(members.map((member) => member.id)));
  const [required, setRequired] = useState<Set<string>>(new Set());

  // Close by the Friday before the polled week, or today if that has passed.
  const weekIndex = days.findIndex((day) => day.value === week);
  const closeOptions = weekIndex >= 0 ? days.slice(0, weekIndex + 7) : days;
  const fridayBefore = days[weekIndex - 3]?.value ?? days[0]?.value ?? "";
  const [closesOn, setClosesOn] = useState(fridayBefore);
  const [closesAt, setClosesAt] = useState("17:00");

  const [result, submit, saving] = useActionState(action, null);

  // PB-21: a poll needs someone else to ask.
  const noTeammates = members.length === 0;
  const problem =
    noTeammates
      ? "Add at least one teammate to send a poll"
      : Number(latest) <= Number(earliest)
      ? "The latest time has to be after the earliest time."
      : asked.size === 0
        ? "Choose at least one person to ask."
        : null;

  function toggle(set: Set<string>, id: string): Set<string> {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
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
          for (const id of required) if (asked.has(id)) formData.append("required", id);
          startTransition(() => submit(formData));
        }}
        className="flex flex-col gap-[22px]"
      >
        <section aria-labelledby="poll-basics" className={SECTION}>
          <h2 id="poll-basics" className="text-[18px] font-semibold text-[#1a1d29]">
            Poll Basics
          </h2>
          <div className="flex flex-col gap-[16px] md:flex-row">
            <label className={FIELD}>
              <span className={LABEL}>Poll name</span>
              <input name="title" required maxLength={100} defaultValue={defaultTitle} className={CONTROL} />
            </label>
            <label className={FIELD}>
              <span className={LABEL}>Team</span>
              <Select disabled value={teamName}>
                <option value={teamName}>{teamName}</option>
              </Select>
            </label>
          </div>
          <div className="flex flex-col gap-[16px] md:flex-row">
            <label className={FIELD}>
              <span className={LABEL}>Week to poll</span>
              <Select
                name="week"
                value={week}
                onChange={(event) => {
                  setWeek(event.target.value);
                  const index = days.findIndex((day) => day.value === event.target.value);
                  setClosesOn(days[index - 3]?.value ?? days[0]?.value ?? "");
                }}
              >
                {weeks.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </label>
            <label className={FIELD}>
              <span className={LABEL}>Earliest time</span>
              <Select name="earliest" value={earliest} onChange={(e) => setEarliest(e.target.value)}>
                {HOURS.slice(0, 24).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </label>
            <label className={FIELD}>
              <span className={LABEL}>Latest time</span>
              <Select name="latest" value={latest} onChange={(e) => setLatest(e.target.value)}>
                {HOURS.slice(1).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </label>
            <label className={FIELD}>
              <span className={LABEL}>Slot size</span>
              <Select name="slotMinutes" value={slotMinutes} onChange={(e) => setSlotMinutes(e.target.value)}>
                {SLOT_SIZES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </label>
          </div>
        </section>

        <section aria-labelledby="who-to-ask" className={SECTION}>
          <div className="flex flex-col gap-[3px]">
            <h2 id="who-to-ask" className="text-[18px] font-semibold text-[#1a1d29]">
              Who to Ask
            </h2>
            <p className="text-[13px] text-[#5e6471]">
              {noTeammates
                ? `Nobody has joined ${teamName} yet.`
                : "Mark someone Required and their availability is weighted more heavily in the result."}
            </p>
          </div>
          {noTeammates ? (
            // PB-21 AC 1 (Figma "Create Poll - No Teammates"): say why a poll can't
            // go out yet, and route to the step that fixes it (AC 2).
            <div className="flex flex-col items-center gap-[10px] rounded-[12px] border-[1.5px] border-dashed border-[#b9d3c3] bg-white px-[24px] py-[32px] text-center">
              <span className="flex size-[48px] items-center justify-center rounded-full bg-[#e7f1eb]">
                <Image src="/figma/glyph-teams.svg" alt="" width={22} height={22} />
              </span>
              <h3 className="text-[16px] font-semibold text-[#1a1d29]">No teammates yet</h3>
              <p className="max-w-[440px] text-[13px] text-[#5e6471]">
                A poll needs at least one other person - right now it would only tell you your own schedule. Invite
                your team, then send the poll.
              </p>
              <Link
                href={inviteHref}
                className="mt-[4px] rounded-[8px] bg-[#2f7d4f] px-[20px] py-[11px] text-[14px] font-medium text-white hover:bg-[#24603c]"
              >
                Invite Teammates
              </Link>
            </div>
          ) : (
            <ul className="flex flex-col gap-[12px]">
              {members.map((member) => {
                const isAsked = asked.has(member.id);
                const isRequired = required.has(member.id);
                return (
                  <li key={member.id} className="flex items-center gap-[12px] border-t border-[#dce5df] pt-[12px]">
                    <input
                      type="checkbox"
                      name="invitee"
                      value={member.id}
                      checked={isAsked}
                      onChange={() => setAsked((current) => toggle(current, member.id))}
                      aria-label={`Ask ${member.displayName}`}
                      className="size-[18px] shrink-0 cursor-pointer appearance-none rounded-[5px] border-[1.4px] border-[#dce5df] bg-white checked:border-[#2f7d4f] checked:bg-[#2f7d4f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2f7d4f]"
                    />
                    <span
                      aria-hidden="true"
                      className="flex size-[30px] shrink-0 items-center justify-center rounded-full bg-[#2f7d4f] text-[11px] font-semibold text-white"
                    >
                      {initials(member.displayName)}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-px">
                      <span className="text-[15px] font-medium text-[#1a1d29]">{member.displayName}</span>
                      {member.title && <span className="text-[12px] text-[#5e6471]">{member.title}</span>}
                    </span>
                    <button
                      type="button"
                      aria-pressed={isRequired}
                      disabled={!isAsked}
                      onClick={() => setRequired((current) => toggle(current, member.id))}
                      aria-label={`${member.displayName}: ${isRequired ? "required" : "optional"}. Change.`}
                      className={`shrink-0 rounded-full px-[11px] py-[5px] text-[12px] font-medium disabled:opacity-50 ${
                        isRequired ? "bg-[#dcefe3] text-[#1f5637]" : "bg-[#edf2ef] text-[#55635a]"
                      }`}
                    >
                      {isRequired ? "Required" : "Optional"}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="response-deadline" className={SECTION}>
          <div className="flex flex-col gap-[3px]">
            <h2 id="response-deadline" className="text-[18px] font-semibold text-[#1a1d29]">
              Response Deadline
            </h2>
            <p className="text-[13px] text-[#5e6471]">
              The poll closes automatically and we surface the best time from whoever replied.
            </p>
          </div>
          <div className="flex flex-col gap-[16px] md:flex-row md:items-end">
            <label className={FIELD}>
              <span className={LABEL}>Closes on</span>
              <Select name="closesOn" value={closesOn} onChange={(e) => setClosesOn(e.target.value)}>
                {closeOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </label>
            <label className={FIELD}>
              <span className={LABEL}>At</span>
              <Select name="closesAt" value={closesAt} onChange={(e) => setClosesAt(e.target.value)}>
                {TIMES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </label>
            <div className="flex min-w-0 flex-1 items-center gap-[12px] pb-[6px]">
              <button
                type="button"
                role="switch"
                aria-checked={false}
                aria-labelledby="remind-label"
                disabled
                title="Reminder emails aren't set up yet"
                className="flex h-[24px] w-[42px] shrink-0 cursor-not-allowed items-center justify-start rounded-[12px] bg-[#dce5df] px-[3px]"
              >
                <span className="size-[18px] rounded-full bg-white" />
              </button>
              <span id="remind-label" className="text-[13px] text-[#5e6471]">
                Remind non-responders a day before
              </span>
            </div>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-end gap-[12px] pt-[4px]">
          <div aria-live="polite" className="mr-auto min-h-[20px] text-[14px]">
            {problem ? (
              <p className={noTeammates ? "text-[13px] text-[#5e6471]" : "text-[#8a1c1c]"}>{problem}</p>
            ) : result && !result.ok ? (
              <p role="alert" className="text-[#8a1c1c]">
                {result.message}
              </p>
            ) : null}
          </div>
          <Link
            href="/availability"
            className="rounded-[8px] border border-[#dce5df] bg-white px-[22px] py-[13px] text-[14px] font-medium text-[#1a1d29] hover:bg-[#f8faf8]"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={saving || Boolean(problem)}
            className="rounded-[8px] bg-[#2f7d4f] px-[22px] py-[13px] text-[14px] font-medium text-white hover:bg-[#24603c] disabled:opacity-50"
          >
            {saving ? "Sending..." : "Create & Send Poll"}
          </button>
        </div>
      </form>

      {result?.ok && (
        <SuccessModal
          title={`Poll sent to ${result.teamName}`}
          body={`${result.asked} ${result.asked === 1 ? "teammate was" : "teammates were"} asked. The poll closes ${result.closesLabel}, and the best time surfaces as soon as everyone replies. They'll also find it on their Availability page.`}
          recap={result.weekLabel}
          secondary={{ label: "Back to Availability", href: "/availability" }}
          primary={{ label: "View Poll", href: `/availability/polls/${result.eventId}/${result.organizerToken}` }}
        >
          <InviteLinks links={result.links} />
        </SuccessModal>
      )}
    </>
  );
}
