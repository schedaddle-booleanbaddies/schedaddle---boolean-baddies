import type { ReactNode } from "react";

/**
 * Figma node 486:88.
 *
 * The page passes the greeting for the time of day and today's date
 * (lib/dashboard/today.ts). `action` is the Customize button (PB-14,
 * components/dashboard/CustomiseDashboard.tsx).
 */
export default function GreetingRow({
  greeting,
  name,
  subline,
  action,
}: {
  greeting: string;
  name: string;
  subline: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-[5px]">
        <h1 className="text-[34px] leading-[41px] font-semibold text-[#1a1d29]">
          {greeting}, {name}
        </h1>
        <p className="text-[15px] text-[#676e7c]">{subline}</p>
      </div>

      {action}
    </div>
  );
}
