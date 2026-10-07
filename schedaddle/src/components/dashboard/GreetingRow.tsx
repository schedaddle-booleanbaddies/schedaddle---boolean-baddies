import Image from "next/image";

/**
 * Figma node 486:88.
 *
 * The greeting text is hard-coded. Making it reflect the real user and time
 * of day needs auth, which PB-18 brings. The Customise button is PB-14 and
 * does nothing yet.
 */
export default function GreetingRow({
  name,
  subline,
}: {
  name: string;
  subline: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-[5px]">
        <h1 className="text-[34px] font-semibold text-[#1a1d29]">
          Good Evening, {name}
        </h1>
        <p className="text-[15px] text-[#676e7c]">{subline}</p>
      </div>

      <button
        type="button"
        className="flex shrink-0 items-center justify-center gap-[8px] rounded-[8px] border border-[#dce5df] bg-white px-[16px] py-[11px]"
      >
        <Image src="/figma/icon-customise.svg" alt="" width={16} height={16} className="size-[16px]" />
        <span className="text-[14px] font-medium text-[#1a1d29]">Customise</span>
      </button>
    </div>
  );
}
