import type { ShiftCheckStatus } from "@/lib/scheduling/shift-conflicts";

/**
 * Availability status for an assigned shift. Colour is never the only signal
 * (README, Accessibility): every badge carries a symbol and a word.
 */
const STYLES: Record<ShiftCheckStatus | "open", { label: string; symbol: string; className: string }> = {
  available: { label: "Available", symbol: "✓", className: "bg-[#e7f1eb] text-[#24603c]" },
  conflict: { label: "Conflict", symbol: "!", className: "bg-[#fae3e3] text-[#8a1c1c]" },
  "no-availability": { label: "No availability", symbol: "?", className: "bg-[#fbf0da] text-[#6b4500]" },
  open: { label: "Open", symbol: "○", className: "bg-white text-[#676e7c]" },
};

export default function StatusBadge({ status }: { status: ShiftCheckStatus | "open" }) {
  const style = STYLES[status];
  return (
    <span
      className={`inline-flex items-center gap-[4px] rounded-[999px] px-[7px] py-[2px] text-[11px] font-semibold ${style.className}`}
    >
      <span aria-hidden="true">{style.symbol}</span>
      {style.label}
    </span>
  );
}
