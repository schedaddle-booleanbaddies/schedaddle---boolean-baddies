"use client";

import { useTransition } from "react";
import { switchTeam } from "@/lib/auth/switch-team";

/**
 * The header's Team pill (Figma node 337:2), as a menu of the teams the
 * signed-in member belongs to. Choosing one reloads the page in that team.
 * With a single team it's the plain pill.
 */
export default function TeamSwitcher({
  current,
  teams,
}: {
  current: string;
  teams: { id: string; name: string }[];
}) {
  const [switching, startSwitching] = useTransition();
  const currentName = teams.find((team) => team.id === current)?.name ?? "";

  return (
    <label className="flex items-center gap-[6px] rounded-[999px] bg-[#f4f8f5] px-[11px] py-[5px] text-[12px]">
      <span className="text-[#5e6471]">Team</span>
      {teams.length < 2 ? (
        <span className="font-medium text-[#1a1d29]">{currentName}</span>
      ) : (
        <select
          value={current}
          disabled={switching}
          aria-label="Switch team"
          onChange={(event) => {
            const next = event.target.value;
            startSwitching(async () => {
              await switchTeam(next);
            });
          }}
          className="cursor-pointer bg-transparent font-medium text-[#1a1d29] disabled:opacity-60"
        >
          {teams.map((team) => (
            <option key={team.id} value={team.id}>
              {team.name}
            </option>
          ))}
        </select>
      )}
    </label>
  );
}
