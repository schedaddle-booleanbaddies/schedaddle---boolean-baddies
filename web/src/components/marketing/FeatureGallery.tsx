"use client";

import { useCallback, useRef, useState, type ComponentType } from "react";
import { FEATURES, type FeatureId } from "./data";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CalendarIcon,
  GridIcon,
  MegaphoneIcon,
  SwapIcon,
  SyncIcon,
  UsersIcon,
} from "./icons";
import {
  AnnouncementPreview,
  CalendarPreview,
  PollPreview,
  RotaPreview,
  SwapPreview,
  TeamPreview,
} from "./previews";

type IconType = ComponentType<{ className?: string }>;

const ICONS: Record<FeatureId, IconType> = {
  polls: GridIcon,
  shifts: CalendarIcon,
  swaps: SwapIcon,
  announcements: MegaphoneIcon,
  teams: UsersIcon,
  sync: SyncIcon,
};

const PREVIEWS: Record<FeatureId, IconType> = {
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
    el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
    setActive(next);
  }, []);

  const onScroll = useCallback(() => {
    const el = rail.current;
    if (!el || el.clientWidth === 0) return;
    setActive(Math.round(el.scrollLeft / el.clientWidth));
  }, []);

  return (
    <section id="features" className="bg-surface-subtle py-20">
      <h2 className="mx-auto max-w-3xl px-4 text-center text-3xl font-bold tracking-tight text-ink text-balance sm:px-6 sm:text-4xl">
        Dream big. Plan even bigger.
        <br />
        We got you covered.
      </h2>

      <div
        role="tablist"
        aria-label="Features"
        className="mt-10 flex flex-wrap justify-center gap-2 px-4 sm:gap-3 sm:px-6"
      >
        {FEATURES.map((f, i) => {
          const Icon = ICONS[f.id];
          return (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={i === active}
              aria-controls={`feature-${f.id}`}
              onClick={() => goTo(i)}
              className={`flex size-11 items-center justify-center rounded-full border transition-colors focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:outline-none ${
                i === active
                  ? "border-brand bg-brand-subtle text-brand"
                  : "border-line bg-white text-ink-muted hover:text-brand"
              }`}
            >
              <Icon className="size-5" />
              <span className="sr-only">{f.name}</span>
            </button>
          );
        })}
      </div>

      <div
        ref={rail}
        onScroll={onScroll}
        className="mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth px-4 pb-2 sm:gap-6 sm:px-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {FEATURES.map((f) => {
          const Icon = ICONS[f.id];
          const Preview = PREVIEWS[f.id];
          return (
            <article
              key={f.id}
              id={`feature-${f.id}`}
              role="tabpanel"
              className="grid w-full shrink-0 snap-center items-center gap-8 rounded-2xl border border-line bg-white p-6 shadow-sm sm:p-8 md:grid-cols-2 lg:p-12"
            >
              <div>
                <p className="flex flex-wrap items-center gap-2">
                  <Icon className="size-4 text-brand" />
                  <span className="text-sm font-semibold text-ink">{f.name}</span>
                  {f.badge && (
                    <span className="rounded-full border border-line px-2 py-[2px] text-[10px] text-ink-muted">
                      {f.badge}
                    </span>
                  )}
                </p>
                <h3 className="mt-3 text-2xl font-bold tracking-tight text-ink text-balance sm:text-3xl">
                  {f.headline}
                </h3>
                <p className="mt-4 max-w-sm text-sm text-ink-muted">{f.body}</p>
                <span className="mt-6 inline-flex items-center gap-1.5 border-b border-ink pb-0.5 text-sm font-medium text-ink">
                  Learn more
                  <ArrowRightIcon className="size-3.5" />
                </span>
              </div>
              <div className="rounded-xl bg-surface-card p-4 sm:p-5">
                <Preview />
              </div>
            </article>
          );
        })}
      </div>

      <div className="mt-8 flex items-center justify-center gap-4">
        <button
          type="button"
          onClick={() => goTo(active - 1)}
          disabled={active === 0}
          aria-label="Previous feature"
          className="flex size-8 items-center justify-center rounded-full border border-line bg-white text-ink disabled:opacity-40"
        >
          <ArrowLeftIcon className="size-4" />
        </button>

        <span className="flex items-center gap-1.5">
          {FEATURES.map((f, i) => (
            <button
              key={f.id}
              type="button"
              onClick={() => goTo(i)}
              aria-label={`Show ${f.name}`}
              className={`h-1.5 rounded-full transition-all ${
                i === active ? "w-5 bg-brand" : "w-1.5 bg-line"
              }`}
            />
          ))}
        </span>

        <button
          type="button"
          onClick={() => goTo(active + 1)}
          disabled={active === FEATURES.length - 1}
          aria-label="Next feature"
          className="flex size-8 items-center justify-center rounded-full border border-line bg-white text-ink disabled:opacity-40"
        >
          <ArrowRightIcon className="size-4" />
        </button>
      </div>
    </section>
  );
}
