import Image from "next/image";

/**
 * Figma node 382:5 — four tiles, equal width, 16px gaps.
 *
 * Figures are placeholders. Each one needs a real query once the schema
 * supports it; they are not covered by a backlog story of their own.
 */
const STATS = [
  { value: "5",   label: "Shifts this week",   icon: "/figma/stat-shifts.svg",   badge: "#e4f0e8" },
  { value: "23h", label: "Hours scheduled",    icon: "/figma/stat-hours.svg",    badge: "#fbf0da" },
  { value: "3",   label: "Awaiting your reply", icon: "/figma/stat-awaiting.svg", badge: "#dfedf9" },
  { value: "1",   label: "Swap to approve",    icon: "/figma/stat-swap.svg",     badge: "#fae3e3" },
];

export default function StatTiles() {
  return (
    <div className="flex flex-wrap items-start gap-[16px]">
      {STATS.map((s) => (
        <div
          key={s.label}
          className="flex min-w-[220px] flex-1 items-center gap-[14px] rounded-[12px] border border-[#dce5df] bg-white p-[18px] shadow-[0px_1px_3px_1px_rgba(20,32,26,0.04),0px_1px_2px_0px_rgba(20,32,26,0.06)]"
        >
          <span
            className="flex shrink-0 items-center justify-center rounded-[10px] p-[9px]"
            style={{ background: s.badge }}
          >
            <Image src={s.icon} alt="" width={18} height={18} className="size-[18px]" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-px">
            <span className="text-[24px] leading-[28px] font-semibold text-[#1a1d29]">{s.value}</span>
            <span className="text-[12px] leading-[16px] text-[#5e6471]">{s.label}</span>
          </span>
        </div>
      ))}
    </div>
  );
}
