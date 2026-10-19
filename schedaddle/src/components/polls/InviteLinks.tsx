"use client";

import { useState } from "react";

export type InviteLink = { name: string; path: string };

/**
 * PB-04 AC 1: each invitee's private poll link, to send them. Email isn't
 * set up, so the organizer copies these into the team chat. If the
 * clipboard is blocked, the link is shown to copy by hand.
 */
export default function InviteLinks({ links }: { links: InviteLink[] }) {
  const [status, setStatus] = useState("");

  async function copy(text: string, done: string) {
    try {
      await navigator.clipboard.writeText(text);
      setStatus(done);
    } catch {
      setStatus(`Copy this: ${text}`);
    }
  }

  if (links.length === 0) return null;
  const url = (path: string) => `${window.location.origin}${path}`;

  return (
    <div className="flex w-full flex-col gap-[8px] text-left">
      <div className="flex items-center justify-between gap-[8px]">
        <h3 className="text-[13px] font-semibold text-[#1a1d29]">Send each person their link</h3>
        <button
          type="button"
          onClick={() =>
            copy(links.map((link) => `${link.name}: ${url(link.path)}`).join("\n"), "Copied everyone's links.")
          }
          className="text-[12px] font-medium text-[#2f7d4f] hover:underline"
        >
          Copy all
        </button>
      </div>
      <ul className="flex max-h-[180px] flex-col overflow-y-auto rounded-[8px] border border-[#dce5df]">
        {links.map((link) => (
          <li
            key={link.path}
            className="flex items-center justify-between gap-[8px] border-t border-[#dce5df] px-[12px] py-[8px] first:border-t-0"
          >
            <span className="min-w-0 truncate text-[13px] text-[#1a1d29]">{link.name}</span>
            <button
              type="button"
              onClick={() => copy(url(link.path), `Copied ${link.name}'s link.`)}
              aria-label={`Copy ${link.name}'s link`}
              className="shrink-0 rounded-[6px] border border-[#dce5df] bg-white px-[10px] py-[4px] text-[12px] font-medium text-[#1a1d29] hover:bg-[#f8faf8]"
            >
              Copy link
            </button>
          </li>
        ))}
      </ul>
      <p role="status" aria-live="polite" className="min-h-[16px] text-[12px] break-all text-[#2f7d4f]">
        {status}
      </p>
    </div>
  );
}
