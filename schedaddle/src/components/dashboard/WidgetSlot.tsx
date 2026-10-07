/**
 * Placeholder for a dashboard widget nobody has built yet.
 *
 * It renders the real card chrome at the real size, so the page layout is
 * correct while the inside is still empty. Replace the whole component with
 * the real widget — do not build on top of this.
 *
 * Each slot names the Figma node to work from and the backlog story it
 * belongs to, so whoever picks it up does not have to go looking.
 */
export default function WidgetSlot({
  title,
  figmaNode,
  story,
  contains,
  className = "",
}: {
  title: string;
  /** Figma node id in "Schedaddle — Web App Design", e.g. "383:2". */
  figmaNode: string;
  /** Backlog id, or null when no story covers this yet. */
  story: string | null;
  /** One line on what the finished widget shows. */
  contains: string;
  className?: string;
}) {
  return (
    <section
      className={`flex flex-col rounded-[16px] bg-[#f4f8f5] p-[24px] ${className}`}
      data-widget-slot={figmaNode}
    >
      <h2 className="text-[20px] leading-[28px] font-semibold text-[#1a1d29]">
        {title}
      </h2>

      <div className="mt-[16px] flex flex-1 flex-col justify-center rounded-[10px] border border-dashed border-[#c3d8ca] px-[16px] py-[20px]">
        <p className="text-[13px] leading-[20px] text-[#676e7c]">{contains}</p>
        <p className="mt-[10px] font-mono text-[11px] text-[#8a968d]">
          Figma {figmaNode}
          {story ? ` · ${story}` : " · no backlog story yet"}
        </p>
      </div>
    </section>
  );
}
