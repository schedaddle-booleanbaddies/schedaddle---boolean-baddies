"use client";

import Image from "next/image";
import { startTransition, useActionState, useState } from "react";
import { changeRole } from "@/app/(app)/teams/actions";
import { isTeamRole, roleLabel, TEAM_ROLES, type TeamRole } from "@/lib/teams/roles";

/**
 * An admin's control for one member's role on the Teams screen. PB-18 AC 3.
 *
 * Save only lights up once a different role is picked. set_member_role
 * (migration 018) has the final say, e.g. a team's last admin can't step
 * down, and its reason shows under the row.
 */
export default function RoleSelect({ memberId, name, role }: { memberId: string; name: string; role: TeamRole }) {
  // Null until a role is picked, so a change saved by someone else still shows.
  const [picked, setPicked] = useState<TeamRole | null>(null);
  const [result, submit, saving] = useActionState(changeRole, null);
  const value = picked ?? role;
  const selectId = `role-${memberId}`;
  // Hidden again once another role is picked, so it never sits beside an unsaved change.
  const saved = result?.ok && value === role ? result.message : null;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (saving || value === role) return;
        const formData = new FormData(event.currentTarget);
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
            disabled={saving}
            onChange={(event) => {
              if (isTeamRole(event.target.value)) setPicked(event.target.value);
            }}
            className="appearance-none rounded-[8px] border border-line bg-white py-[7px] pr-[32px] pl-[12px] text-[13px] text-ink focus:border-brand focus:outline-none disabled:opacity-60"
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
          disabled={saving || value === role}
          className="rounded-[8px] border border-line bg-white px-[14px] py-[7px] text-[13px] font-medium text-ink hover:bg-surface-subtle disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
      {result && !result.ok ? (
        <p role="alert" className="mt-[6px] max-w-[320px] text-right text-[12px] text-[#8a1c1c]">
          {result.message}
        </p>
      ) : (
        // Always there, so screen readers announce "Role updated." when it appears.
        <p role="status" aria-live="polite" className={`text-right text-[12px] text-brand-strong ${saved ? "mt-[6px]" : ""}`}>
          {saved}
        </p>
      )}
    </form>
  );
}
