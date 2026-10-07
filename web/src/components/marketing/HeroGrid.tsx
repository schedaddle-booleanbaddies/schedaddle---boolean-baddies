import { DAYS, TIMES, MARKED } from "./data";

/**
 * Static picture of a marked-up availability week.
 *
 * Presentational only — this is the landing page showing what the product does.
 * The real interactive grid is PB-10 and lives on the Availability Input screen;
 * do not extend this one into it.
 */
export default function HeroGrid({ compact = false }: { compact?: boolean }) {
  const marked = new Set(MARKED.map(([d, t]) => `${d}-${t}`));

  return (
    <div
      aria-hidden
      className="grid gap-[3px] select-none"
      style={{
        gridTemplateColumns: `${compact ? "1.4rem" : "2rem"} repeat(${DAYS.length}, minmax(0, 1fr))`,
      }}
    >
      <span />
      {DAYS.map((d) => (
        <div key={d.date} className="pb-1 text-center leading-tight">
          <div className={compact ? "text-[6px] text-ink-muted" : "text-[10px] text-ink-muted"}>
            {d.label}
          </div>
          <div className={compact ? "text-[7px] font-semibold" : "text-[11px] font-semibold"}>
            {d.date}
          </div>
        </div>
      ))}

      {TIMES.map((t, ti) => (
        <div key={t} className="contents">
          <div
            className={`flex items-center justify-end pr-1 text-ink-muted ${
              compact ? "text-[6px]" : "text-[10px]"
            }`}
          >
            {t}
          </div>
          {DAYS.map((d, di) => (
            <div
              key={`${d.date}-${t}`}
              className={`rounded-[3px] border ${compact ? "h-[10px]" : "h-[18px]"} ${
                marked.has(`${di}-${ti}`)
                  ? "border-slot-marked-border bg-slot-marked"
                  : "border-line bg-white"
              }`}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
