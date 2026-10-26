import type { ReactNode } from "react";

/**
 * Figma node 486:88.
 *
 * The greeting text is hard-coded. Making it reflect the real user and time
 * of day needs auth, which PB-18 brings. `action` is the Customise button
 * (PB-14, components/dashboard/CustomiseDashboard.tsx).
 */
export default function GreetingRow({
  name,
  subline,
  action,
}: {
  name: string;
  subline: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-[5px]">
        <h1 className="text-[34px] font-semibold text-[#1a1d29]">
          Good Evening, {name}
        </h1>
        <p className="text-[15px] text-[#676e7c]">{subline}</p>
      </div>

      {action}
    </div>
  );
}
