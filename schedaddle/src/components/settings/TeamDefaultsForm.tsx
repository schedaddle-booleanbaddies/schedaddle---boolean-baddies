"use client";

import Image from "next/image";
import { startTransition, useActionState, useState, type ComponentProps } from "react";
import type { SaveDefaultsResult } from "@/app/(app)/settings/actions";
import {
  SHIFT_LENGTH_OPTIONS,
  WEEK_START_OPTIONS,
  type TeamDefaults,
} from "@/lib/teams/team-defaults";

type Action = (previous: SaveDefaultsResult, formData: FormData) => Promise<SaveDefaultsResult>;

const FIELD = "flex min-w-0 flex-1 flex-col gap-[7px]";
const LABEL = "text-[13px] font-medium text-[#1a1d29]";

/** A select drawn like the Figma's (374:9): value on the left, chevron on the right. */
function Select({ children, ...props }: ComponentProps<"select">) {
  return (
    <span className="relative flex">
      <select
        {...props}
        className="w-full appearance-none rounded-[8px] border border-[#dce5df] bg-white py-[12px] pr-[36px] pl-[14px] text-[14px] text-[#1a1d29] disabled:cursor-not-allowed disabled:text-[#5e6471]"
      >
        {children}
      </select>
      <Image
        src="/figma/icon-chevron-down.svg"
        alt=""
        width={14}
        height={14}
        className="pointer-events-none absolute top-1/2 right-[14px] -translate-y-1/2"
      />
    </span>
  );
}

/**
 * PB-24 Team Defaults (Figma 374:2). Each change saves straight away, as the
 * Figma has no Save button. Admins and managers can change them; everyone
 * else sees them read-only.
 */
export default function TeamDefaultsForm({
  teamName,
  initial,
  zones,
  canEdit,
  readOnlyNote,
  action,
}: {
  teamName: string;
  initial: TeamDefaults;
  zones: { value: string; label: string }[];
  canEdit: boolean;
  /** Why the form is read-only, when it isn't about the member's role. */
  readOnlyNote?: string;
  action: Action;
}) {
  const [values, setValues] = useState(initial);
  const [result, save, saving] = useActionState(action, null);

  function change(next: TeamDefaults) {
    setValues(next);
    const formData = new FormData();
    formData.set("timeZone", next.timeZone);
    formData.set("weekStart", String(next.weekStart));
    formData.set("defaultShiftMinutes", String(next.defaultShiftMinutes));
    startTransition(() => save(formData));
  }

  return (
    <section
      aria-labelledby="team-defaults-heading"
      className="flex flex-col gap-[18px] rounded-[12px] bg-[#f4f8f5] px-[28px] py-[26px] shadow-[0px_1px_3px_1px_rgba(20,32,26,0.04),0px_1px_2px_0px_rgba(20,32,26,0.06)]"
    >
      <div className="flex flex-col gap-[4px]">
        <h2 id="team-defaults-heading" className="text-[19px] font-semibold text-[#1a1d29]">
          Team Defaults
        </h2>
        <p className="text-[13px] text-[#5e6471]">Applied to every new poll and schedule in {teamName}.</p>
      </div>

      <div className="flex flex-col gap-[16px] md:flex-row">
        <label className={FIELD}>
          <span className={LABEL}>Time Zone</span>
          <Select
            name="timeZone"
            value={values.timeZone}
            disabled={!canEdit || saving}
            onChange={(event) => change({ ...values, timeZone: event.target.value })}
          >
            {zones.map((zone) => (
              <option key={zone.value} value={zone.value}>
                {zone.label}
              </option>
            ))}
          </Select>
        </label>
        <label className={FIELD}>
          <span className={LABEL}>Week Starts On</span>
          <Select
            name="weekStart"
            value={values.weekStart}
            disabled={!canEdit || saving}
            onChange={(event) =>
              change({ ...values, weekStart: Number(event.target.value) as TeamDefaults["weekStart"] })
            }
          >
            {WEEK_START_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </label>
        <label className={FIELD}>
          <span className={LABEL}>Default Shift Length</span>
          <Select
            name="defaultShiftMinutes"
            value={values.defaultShiftMinutes}
            disabled={!canEdit || saving}
            onChange={(event) => change({ ...values, defaultShiftMinutes: Number(event.target.value) })}
          >
            {SHIFT_LENGTH_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </label>
      </div>

      <p aria-live="polite" className="min-h-[16px] text-[13px]">
        {!canEdit ? (
          <span className="text-[#5e6471]">{readOnlyNote ?? `Only an admin or manager of ${teamName} can change these.`}</span>
        ) : saving ? (
          <span className="text-[#5e6471]">Saving...</span>
        ) : result ? (
          <span role={result.ok ? "status" : "alert"} className={result.ok ? "text-[#2a7047]" : "text-[#8a1c1c]"}>
            {result.message}
          </span>
        ) : null}
      </p>
    </section>
  );
}
