"use client";

import Image from "next/image";
import { useCallback, useRef, useState } from "react";
import { FEATURES, type FeatureId } from "./data";
import {
  AnnouncementPreview, CalendarPreview, PollPreview,
  RotaPreview, SwapPreview, TeamPreview,
} from "./previews";

/**
 * "Below Fold - Dream Big" (Figma node 5:20) — bg #F8FAF8, 1440×1144.
 * Headline 56/64. Tabs 72px with 12px gaps. Notch 22×14. Cards 1080×520
 * on a 1440 viewport with 24px gaps. Controls 44px buttons, 8px dots.
 */

const PREVIEWS: Record<FeatureId, () => React.JSX.Element> = {
  polls: PollPreview,
  shifts: RotaPreview,
  swaps: SwapPreview,
  announcements: AnnouncementPreview,
  teams: TeamPreview,
  sync: CalendarPreview,
};

export default function FeatureGallery() {
  const rail = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  const goTo = useCallback((i: number) => {
    const el = rail.current;
    if (!el) return;
    const next = Math.max(0, Math.min(FEATURES.length - 1, i));
    const card = el.children[next] as HTMLElement | undefined;
    card?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    setActive(next);
  }, []);

  const onScroll = useCallback(() => {
    const el = rail.current;
    if (!el) return;
    const mid = el.scrollLeft + el.clientWidth / 2;
    let best = 0;
    let bestDist = Infinity;
    Array.from(el.children).forEach((c, i) => {
      const n = c as HTMLElement;
      const d = Math.abs(n.offsetLeft + n.offsetWidth / 2 - mid);
      if (d < bestDist) { bestDist = d; best = i; }
    });
    setActive(best);
  }, []);

  return (
    <section id="features" className="bg-[#f8faf8] py-[80px] lg:py-[120px]">
      <h2 className="px-6 text-center text-[36px] leading-[44px] font-semibold text-[#1a1d29] lg:text-[56px] lg:leading-[64px]">
        Dream big. Plan even bigger.
        <br />
        We got you covered.
      </h2>

      {/* Tabs — node 667:3 */}
      <div
        role="tablist"
        aria-label="Features"
        className="mt-[64px] flex flex-wrap justify-center gap-[12px] px-6"
      >
        {FEATURES.map((f, i) => (
          <button
            key={f.id}
            type="button"
            role="tab"
            aria-selected={i === active}
            aria-controls={`feature-${f.id}`}
            onClick={() => goTo(i)}
            className={`flex size-[72px] items-center justify-center rounded-[999px] focus-visible:ring-2 focus-visible:ring-[#2f7d4f] focus-visible:ring-offset-2 focus-visible:outline-none ${
              i === active
                ? "border-2 border-[#2f7d4f] bg-[#e4f0e8]"
                : "border border-[#dce5df] bg-white"
            }`}
          >
            <Image src={`/figma/tab-${f.id}.svg`} alt="" width={28} height={28} className="size-[28px]" />
            <span className="sr-only">{f.name}</span>
          </button>
        ))}
      </div>

      {/* Notch — node 667:32 */}
      <div className="mt-[12px] hidden h-[14px] justify-center lg:flex" aria-hidden>
        <span
          className="block size-0"
          style={{
            borderLeft: "11px solid transparent",
            borderRight: "11px solid transparent",
            borderBottom: "14px solid #ffffff",
          }}
        />
      </div>

      {/* Viewport — node 669:2 */}
      <div
        ref={rail}
        onScroll={onScroll}
        className="flex snap-x snap-mandatory gap-[24px] overflow-x-auto scroll-smooth px-6 py-[8px] lg:px-[180px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {FEATURES.map((f) => {
          const Preview = PREVIEWS[f.id];
          return (
            <article
              key={f.id}
              id={`feature-${f.id}`}
              role="tabpanel"
              className="flex w-full shrink-0 snap-center flex-col items-center gap-[48px] rounded-[24px] border border-[#dce5df] bg-white p-[28px] shadow-[0px_16px_40px_0px_rgba(20,26,46,0.1)] lg:h-[520px] lg:w-[1080px] lg:flex-row lg:p-[56px]"
            >
              {/* Copy — 480 wide */}
              <div className="flex min-w-px flex-1 flex-col items-start justify-center gap-[20px] lg:h-full lg:max-w-[480px]">
                <div className="flex items-center gap-[10px]">
                  <Image src={`/figma/glyph-${f.id}.svg`} alt="" width={24} height={24} className="size-[24px]" />
                  <span className="text-[18px] leading-[24px] font-semibold text-[#1a1d29]">{f.name}</span>
                  {f.badge && (
                    <span className="rounded-[6px] border border-[#dce5df] bg-[#f4f8f5] px-[10px] py-[3px] text-[12px] leading-[16px] font-medium text-[#5e6471]">
                      {f.badge}
                    </span>
                  )}
                </div>

                <h3 className="w-full text-[30px] leading-[38px] font-semibold text-[#1a1d29] lg:text-[40px] lg:leading-[48px]">
                  {f.headline}
                </h3>

                <p className="w-full text-[16px] leading-[26px] text-[#5e6471] lg:text-[18px] lg:leading-[28px]">
                  {f.body}
                </p>

                <div className="flex flex-col items-start gap-[6px] pt-[8px]">
                  <span className="flex items-center gap-[8px] text-[16px] leading-[24px] font-medium text-[#1a1d29]">
                    Learn more <span>→</span>
                  </span>
                  <span className="h-[2px] w-full bg-[#1a1d29]" />
                </div>
              </div>

              {/* Preview — 440×408, bg #e9f3ec */}
              <div className="flex w-full shrink-0 items-center justify-center overflow-hidden rounded-[16px] bg-[#e9f3ec] p-[20px] lg:h-[408px] lg:w-[440px] lg:p-0">
                <Preview />
              </div>
            </article>
          );
        })}
      </div>

      {/* Controls — node 669:9 */}
      <div className="mt-[32px] flex items-center justify-center gap-[24px]">
        <button
          type="button"
          onClick={() => goTo(active - 1)}
          disabled={active === 0}
          aria-label="Previous feature"
          className="flex size-[44px] items-center justify-center rounded-[999px] border border-[#dce5df] bg-white text-[18px] font-medium text-[#1a1d29] disabled:opacity-40"
        >
          ←
        </button>

        <span className="flex items-center gap-[8px]">
          {FEATURES.map((f, i) => (
            <button
              key={f.id}
              type="button"
              onClick={() => goTo(i)}
              aria-label={`Show ${f.name}`}
              className={`h-[8px] rounded-[999px] transition-all ${
                i === active ? "w-[24px] bg-[#2f7d4f]" : "w-[8px] bg-[#dce5df]"
              }`}
            />
          ))}
        </span>

        <button
          type="button"
          onClick={() => goTo(active + 1)}
          disabled={active === FEATURES.length - 1}
          aria-label="Next feature"
          className="flex size-[44px] items-center justify-center rounded-[999px] border border-[#dce5df] bg-white text-[18px] font-medium text-[#1a1d29] disabled:opacity-40"
        >
          →
        </button>
      </div>
    </section>
  );
}
