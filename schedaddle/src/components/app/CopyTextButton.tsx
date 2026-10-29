"use client";

import { useRef, useState, type ReactNode } from "react";

/**
 * Copies any text, such as a team's invite code, and says "Copied" for a
 * moment. `text` can be a function, for text that needs the browser, like a
 * link on this site. If the clipboard is blocked (e.g. not https), the text
 * is offered to copy by hand. The booking and Results Copy Link buttons are
 * the same idea, for links only.
 */
export default function CopyTextButton({
  text,
  label = "Copy",
  icon,
  describedBy,
  className = "",
}: {
  text: string | (() => string);
  label?: string;
  icon?: ReactNode;
  /** ID of what's copied, so screen readers say which. */
  describedBy?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  async function copy() {
    const value = typeof text === "function" ? text() : text;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy this:", value);
    }
  }

  return (
    <button type="button" onClick={copy} aria-describedby={describedBy} className={`shrink-0 ${className}`}>
      {icon}
      <span aria-live="polite">{copied ? "Copied" : label}</span>
    </button>
  );
}
