import { DAYS, HERO_TIMES, HERO_MARKED } from "./data";

/**
 * Static availability week (Figma node 504:11).
 * Rows 26px, gap 4px, cells rounded-5, marked #7fc894 on #5fa97a.
 *
 * Presentational. The interactive grid is PB-10 and belongs on the
 * Availability Input screen — build that separately, do not extend this.
 */
export default function HeroGrid() {
  return (
    <div aria-hidden className="flex w-full flex-col gap-[4px]">
      <div className="flex w-full items-start gap-[4px]">
        <div className="h-[16px] w-[30px] shrink-0" />
        {DAYS.map((d) => (
          <div key={d.date} className="flex min-w-0 flex-1 flex-col items-center">
            <span className="text-[10px] font-medium text-[#676e7c]">{d.label}</span>
            <span className="text-[12px] font-semibold text-[#1a1d29]">{d.date}</span>
          </div>
        ))}
      </div>

      {HERO_TIMES.map((t, ti) => (
        <div key={t} className="flex w-full items-center gap-[4px]">
          <div className="flex h-[26px] w-[30px] shrink-0 items-center">
            <span className="text-[11px] text-[#676e7c]">{t}</span>
          </div>
          {DAYS.map((d, di) => (
            <div
              key={d.date}
              className={`h-[26px] min-w-0 flex-1 rounded-[5px] border ${
                HERO_MARKED[ti].includes(di)
                  ? "border-[#5fa97a] bg-[#7fc894]"
                  : "border-[#dce5df] bg-white"
              }`}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
