"use client";

import Image from "next/image";
import { useState } from "react";

const STYLES = {
  // Figma 474:51 — the Booking Links card.
  outline: "rounded-[8px] border border-[#dce5df] bg-white px-[16px] py-[10px] text-[13px] font-medium text-[#1a1d29] hover:bg-[#f4f8f5]",
  // Figma 525:26 — the "Booking link created" popup.
  solid: "flex items-center gap-[7px] rounded-[8px] bg-[#2f7d4f] px-[16px] py-[10px] text-[13px] font-medium text-white hover:bg-[#24603c]",
};

/** Copies a booking link and says so for a moment. */
export default function CopyLinkButton({ url, variant = "outline" }: { url: string; variant?: keyof typeof STYLES }) {
  const [copied, setCopied] = useState(false);

  return (
    <button
      type="button"
      className={`shrink-0 ${STYLES[variant]}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          // Clipboard blocked (e.g. not https): fall back to letting them copy it.
          window.prompt("Copy this link:", url);
        }
      }}
    >
      {variant === "solid" && (
        <Image src="/figma/booking-created-copy.svg" alt="" width={15} height={15} className="size-[15px]" />
      )}
      <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
    </button>
  );
}
