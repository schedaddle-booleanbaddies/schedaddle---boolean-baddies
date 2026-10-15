"use client";

import { useState } from "react";

/** Copies a path on this site as a full link, e.g. someone's poll invite. */
export default function CopyLinkButton({ path, label }: { path: string; label: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    const link = `${window.location.origin}${path}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard can be blocked (no HTTPS, permissions). Show the link to
      // copy by hand rather than opening it, which would answer as them.
      window.prompt("Copy this link:", link);
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={label}
      className="rounded-[8px] border border-line bg-white px-[12px] py-[6px] text-[13px] font-medium text-ink"
    >
      <span aria-live="polite">{copied ? "Copied" : "Copy Link"}</span>
    </button>
  );
}
