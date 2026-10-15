/**
 * Whether someone has answered a poll (PB-04 AC 2). Colour is never the only
 * signal (README, Accessibility): every badge carries a symbol and a word.
 */
const STYLES = {
  responded: { label: "Responded", symbol: "✓", className: "bg-brand-subtle text-brand-strong" },
  waiting: { label: "Waiting", symbol: "○", className: "bg-[#fbf0da] text-[#6b4500]" },
  open: { label: "Open", symbol: "●", className: "bg-[#fbf0da] text-[#6b4500]" },
  closed: { label: "Done", symbol: "✓", className: "bg-white text-ink-muted" },
} as const;

export default function ResponseBadge({ status }: { status: keyof typeof STYLES }) {
  const style = STYLES[status];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-[4px] rounded-[999px] px-[9px] py-[3px] text-[12px] font-semibold ${style.className}`}
    >
      <span aria-hidden="true">{style.symbol}</span>
      {style.label}
    </span>
  );
}
