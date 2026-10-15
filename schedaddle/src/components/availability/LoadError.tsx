/** Shown when saved availability can't be loaded, instead of a crash or a 404. */
export default function LoadError() {
  return (
    <section role="alert" className="rounded-[16px] border border-line bg-surface-card p-[24px]">
      <h2 className="text-[20px] leading-[28px] font-semibold text-ink">
        We couldn&apos;t load your availability
      </h2>
      <p className="mt-[6px] text-[14px] text-ink-muted">
        Refresh the page to try again. If it keeps happening, the database may be missing migration 006.
      </p>
    </section>
  );
}
