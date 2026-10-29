"use client";

import Image from "next/image";
import { startTransition, useActionState, useState } from "react";
import type { ChangeRoleResult } from "@/app/(app)/teams/actions";
import { isTeamRole, roleLabel, TEAM_ROLES, type TeamRole } from "@/lib/teams/roles";

type Action = (previous: ChangeRoleResult, formData: FormData) => Promise<ChangeRoleResult>;

/**
 * An admin's control for one member's role on the Teams screen. PB-18 AC 3.
 *
 * Save only does something once a different role is picked. set_member_role
 * (migration 018) has the final say, e.g. a team's last admin can't step
 * down, and its reason shows under the row. Nothing is disabled while
 * saving, so keyboard focus stays where it was.
 */
export default function RoleSelect({
  action,
  memberId,
  name,
  role,
}: {
  /** changeRole, bound to the team on screen. */
  action: Action;
  memberId: string;
  name: string;
  role: TeamRole;
}) {
  // Null until a role is picked. Cleared whenever the saved role changes,
  // after this save or someone else's, so the select never shows a stale pick.
  const [picked, setPicked] = useState<TeamRole | null>(null);
  const [savedRole, setSavedRole] = useState(role);
  if (role !== savedRole) {
    setSavedRole(role);
    setPicked(null);
  }

  const [result, submit, saving] = useActionState(action, null);
  // A result stays until another role is picked.
  const [resultShown, setResultShown] = useState(false);
  const value = picked ?? role;
  const unchanged = value === role;
  // Emptied while saving, so the same message is announced again if it comes back.
  const message = resultShown && result && !saving ? result : null;
  const selectId = `role-${memberId}`;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (saving || unchanged) return;
        const formData = new FormData(event.currentTarget);
        setResultShown(true);
        startTransition(() => submit(formData));
      }}
      className="flex flex-col items-end"
    >
      <input type="hidden" name="memberId" value={memberId} />
      <div className="flex items-center gap-[8px]">
        <label htmlFor={selectId} className="sr-only">
          Role for {name}
        </label>
        <div className="relative">
          <select
            id={selectId}
            name="role"
            value={value}
            onChange={(event) => {
              if (!isTeamRole(event.target.value)) return;
              setPicked(event.target.value);
              setResultShown(false);
            }}
            className="appearance-none rounded-[8px] border border-line bg-white py-[7px] pr-[32px] pl-[12px] text-[13px] text-ink focus:border-brand focus:outline-none"
          >
            {TEAM_ROLES.map((option) => (
              <option key={option} value={option}>
                {roleLabel(option)}
              </option>
            ))}
          </select>
          <Image
            src="/figma/icon-chevron-down.svg"
            alt=""
            width={12}
            height={12}
            className="pointer-events-none absolute top-1/2 right-[12px] -translate-y-1/2"
          />
        </div>
        <button
          type="submit"
          aria-label={`Save role for ${name}`}
          aria-disabled={saving || unchanged}
          className="rounded-[8px] border border-line bg-white px-[14px] py-[7px] text-[13px] font-medium text-ink hover:bg-surface-subtle aria-disabled:cursor-not-allowed aria-disabled:opacity-60 aria-disabled:hover:bg-white"
        >
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
      {/* Always there, so screen readers announce each result as it appears. */}
      <p
        role="status"
        className={`max-w-[320px] text-right text-[12px] ${message ? "mt-[6px]" : ""} ${
          message?.ok ? "text-brand-strong" : "text-[#8a1c1c]"
        }`}
      >
        {message?.message}
      </p>
    </form>
  );
}
