"use client";

import { useState } from "react";

/**
 * Results' "Copy Link" (Figma 57:2). Copies `path` on this site, or the page
 * itself. If the clipboard is blocked, the link is shown to copy by hand.
 */
export default function CopyLinkButton({ path, label = "Copy Link" }: { path?: string; label?: string }) {
  const [status, setStatus] = useState("");

  async function copy() {
    const link = path ? `${window.location.origin}${path}` : window.location.href;
    try {
      await navigator.clipboard.writeText(link);
      setStatus("Copied");
      setTimeout(() => setStatus(""), 2000);
    } catch {
      setStatus(link);
    }
  }

  return (
    <div className="flex flex-col items-end gap-[4px]">
      <button
        type="button"
        onClick={copy}
        className="rounded-[10px] border-[1.5px] border-[#1a1d29] bg-white px-[18px] py-[10px] text-[14px] leading-[20px] font-medium whitespace-nowrap text-[#1a1d29] hover:bg-[#f8faf8]"
      >
        {status === "Copied" ? "Copied" : label}
      </button>
      {status && status !== "Copied" && (
        <p role="status" className="max-w-[320px] text-right text-[12px] break-all text-[#5e6471]">
          Copy this link: {status}
        </p>
      )}
    </div>
  );
}
