import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

type Action = { label: string; href: string } | { label: string; onClick: () => void };

type SuccessModalProps = {
  title: string;
  body: string;
  /** The grey recap line, e.g. "Week of 20 April · Mon 20 to Sun 26". */
  recap: string;
  secondary: Action;
  primary: Action;
  /** Extra content under the recap, e.g. Poll Sent's invite links. */
  children?: ReactNode;
};

function ActionButton({ action, primary }: { action: Action; primary: boolean }) {
  const className = primary
    ? "rounded-[8px] bg-[#2f7d4f] px-[20px] py-[12px] text-[14px] font-medium text-white hover:bg-[#24603c]"
    : "rounded-[8px] border border-[#dce5df] bg-white px-[20px] py-[12px] text-[14px] font-medium text-[#1a1d29] hover:bg-[#f8faf8]";

  return "href" in action ? (
    <Link href={action.href} className={className} autoFocus={primary}>
      {action.label}
    </Link>
  ) : (
    <button type="button" onClick={action.onClick} className={className} autoFocus={primary}>
      {action.label}
    </button>
  );
}

/** "Poll Sent" (Figma 578:3) and "Availability Submitted" (Figma 427:2). */
export default function SuccessModal({ title, body, recap, secondary, primary, children }: SuccessModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(26,29,41,0.45)] px-[16px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="success-modal-title"
        className="flex w-full max-w-[480px] flex-col items-center gap-[16px] rounded-[16px] border border-[#e5e7eb] bg-white px-[32px] pt-[40px] pb-[32px] text-center shadow-[0px_4px_8px_3px_rgba(20,32,26,0.06),0px_1px_3px_0px_rgba(20,32,26,0.08)]"
      >
        <span className="flex items-center justify-center rounded-full bg-[#e4f0e8] p-[16px]">
          <Image src="/figma/icon-check-success.svg" alt="" width={30} height={30} />
        </span>
        <h2 id="success-modal-title" className="text-[24px] font-semibold text-[#1a1d29]">
          {title}
        </h2>
        <p className="max-w-[360px] text-[14px] text-[#676e7c]">{body}</p>
        <p className="rounded-[8px] bg-[#f4f8f5] px-[18px] py-[12px] text-[13px] font-medium text-[#1a1d29]">
          {recap}
        </p>
        {children}
        <div className="flex flex-wrap justify-center gap-[12px] pt-[8px]">
          <ActionButton action={secondary} primary={false} />
          <ActionButton action={primary} primary />
        </div>
      </div>
    </div>
  );
}
