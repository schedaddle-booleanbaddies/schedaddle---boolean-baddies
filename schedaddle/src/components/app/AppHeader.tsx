import { CURRENT_USER } from "./navigation";

/** Figma node 337:2 — breadcrumb left, team pill + user right, hairline under. */
export default function AppHeader({ page }: { page: string }) {
  return (
    <div className="flex items-center justify-between border-b border-[#dce5df] pb-[16px]">
      <nav aria-label="Breadcrumb" className="flex items-center gap-[7px] text-[13px]">
        <span className="text-[#676e7c]">Schedaddle</span>
        <span className="text-[#676e7c]">/</span>
        <span className="font-medium text-[#1a1d29]">{page}</span>
      </nav>

      <div className="flex items-center gap-[14px]">
        <span className="flex items-center gap-[6px] rounded-[999px] bg-[#f4f8f5] px-[11px] py-[5px] text-[12px]">
          <span className="text-[#676e7c]">Team</span>
          <span className="font-medium text-[#1a1d29]">{CURRENT_USER.team}</span>
        </span>
        <span className="flex items-center gap-[9px]">
          <span className="flex size-[30px] items-center justify-center rounded-[999px] bg-[#2f7d4f] text-[11px] font-semibold text-white">
            {CURRENT_USER.initials}
          </span>
          <span className="text-[13px] font-medium text-[#1a1d29]">{CURRENT_USER.name}</span>
        </span>
      </div>
    </div>
  );
}
